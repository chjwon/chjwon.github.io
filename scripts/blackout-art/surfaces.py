"""Bake Haejin's tileable stone/metal relief with Blender's bundled NumPy.

blender -b -t 2 -P scripts/blackout-art/surfaces.py
Linear RGB: signed slope X and Y about 0.5, then cavity/roughness variation.
The grain wraps exactly, including pitting, abrasions and the normal field.
"""

from pathlib import Path

import bpy
import numpy as np

N = 512
OUTPUT = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/surfaces.png"
rng = np.random.default_rng(7252)
y, x = np.indices((N, N), dtype=float)


def noise(period, stretch=1):
    """Band-limit seeded grain on a periodic domain."""
    freq = np.fft.fftfreq(N)
    blur = np.exp(-((period * freq) ** 2 + (period * stretch * freq[:, None]) ** 2))
    field = np.fft.ifft2(np.fft.fft2(rng.normal(size=(N, N))) * blur).real
    return field / field.std()


def grooves():
    # Fine arcs left by wheeled luggage, dragging shutters and trolley feet.
    buff = np.zeros((N, N))
    for _ in range(315):
        angle = rng.uniform(0, np.pi)
        dx, dy = np.cos(angle), np.sin(angle)
        length = rng.exponential(17) + 4
        t = np.linspace(-1, 1, int(3 * length))
        curve = rng.normal() * t ** 2 * length * .042
        u = rng.uniform(0, N) + dx * length * t - dy * curve
        v = rng.uniform(0, N) + dy * length * t + dx * curve
        tip = (1 - t ** 2) * rng.uniform(.18, 1)
        for i in (0, 1):
            for j in (0, 1):
                a = np.floor(u).astype(int) + i
                b = np.floor(v).astype(int) + j
                weight = (1 - abs(u - a)) * (1 - abs(v - b))
                np.maximum.at(buff, (b % N, a % N), tip * weight)
    return buff


grain, sand = noise(.64), noise(3.8)
veins = .47 * noise(55) + .25 * noise(25) + .21 * noise(10) + .07 * sand
aggregate = .4 * noise(2.7) + .42 * sand + .18 * grain
pits = np.clip((aggregate + .28 * veins - 1.05) * 2.3, 0, 1)
scratches = grooves()
height = .025 * grain + .055 * sand + .17 * veins + .03 * noise(1.5, 9)
height -= .23 * pits + .22 * scratches
slope_x = np.roll(height, 1, 1) - np.roll(height, -1, 1)
slope_y = np.roll(height, 1, 0) - np.roll(height, -1, 0)
rough = .53 + .14 * veins + .049 * grain + .047 * sand - .43 * pits - .48 * scratches
packed = np.stack((.5 + slope_x * 1.63, .5 + slope_y * 1.63, rough, np.ones_like(x)), axis=-1)
image = bpy.data.images.new("Haejin • relief", width=N, height=N, alpha=False, is_data=True)
image.colorspace_settings.name = 'Non-Color'
image.pixels.foreach_set(np.clip(packed, 0, 1).astype(np.float32).ravel())
image.file_format = 'PNG'
image.filepath_raw = str(OUTPUT)
image.save()
print('Baked', OUTPUT, OUTPUT.stat().st_size)
