"""Skin and grip details for Jeongho. Millimetres in each wrist's bind frame."""

from math import cos, exp, pi, sin, tau
from convoy import V, np, point, skin


def palmar_skin(color, relief, roughness, grain, edges, ends):
    # 90 by 200 texels on the existing fabric atlas. x follows the
    # knuckles from little finger to thumb. y decreases towards the tips.
    v, u = np.indices(grain.shape)
    x, y = (u - 39) / 0.75, 15 - v
    fold = np.zeros_like(grain)
    flushed = np.zeros_like(grain)
    pad = np.zeros_like(grain)
    for cy, cx, length, slope, curve, width, depth in (
        (-65, -14, 26, -0.14, -0.006, 1.08, 1.08),
        (-61, -20, 19, -0.09, -0.006, 0.63, 0.39),
        (-51, 8, 30, -0.33, 0.002, 1.02, 1.15),
        (-48, 12, 21, -0.41, 0.003, 0.74, 0.47),
        (-40, -24, 10, -0.55, 0.002, 0.69, 0.56),
        (-12, 3, 26, -0.021, -0.002, 1.15, 0.96),
        (-6, 7, 25, -0.038, -0.003, 1.2, 0.89),
    ):
        d = y - cy - x * slope - x * x * curve - 0.59 * np.sin(0.38 * x + cy)
        fold += depth * np.exp(-((x - cx) / length) ** 4 - (d / width) ** 2)
    for side, opacity in ((0, 1.0), (3.2, 0.44)):
        d = x - side - 2.5 - 0.016 * (y + 35) ** 2 + 0.38 * np.sin(y * 0.35)
        fold += opacity * np.exp(-(d / 1.18) ** 2 - ((y + 39) / 23) ** 4)
    for j, end in enumerate(ends):
        root = (edges[j] + edges[j + 1]) * 0.5
        f = (y - root) / (end - root)
        dz = x - 32 + j * 20 - (1.6 - j) * f * 6
        span = np.exp(-(dz / 7.6) ** 4)
        for joint, width, depth in (
            (0.04, 0.88, 1.0), (0.36, 0.69, 0.38), (0.401, 0.88, 1.15),
            (0.461, 0.91, 0.83), (0.685, 0.95, 1.0), (0.724, 0.62, 0.51),
        ):
            d = y - (root + joint * (end - root)) + 0.025 * dz ** 2 + 0.12 * dz * sin(9 * joint + j)
            fold += depth * np.exp(-(d / width) ** 2) * span
        flushed += np.exp(-((f - 0.928) / 0.16) ** 2 - (dz / 10) ** 4)
        pad += np.exp(-((f - 0.877) / 0.078) ** 2 - (dz / 4.7) ** 2)
        pad += 0.76 * np.exp(-((f + 0.107) / 0.11) ** 2 - (dz / 7) ** 2)
    # Warm edges around the paler areas bearing pressure. Broad lobes
    # read through rain and shallow focus even at the lower mip levels.
    flushed += np.exp(-((x - 24) / 19) ** 2 - ((y + 32) / 22) ** 2)
    flushed += np.exp(-((x + 25) / 13) ** 2 - ((y + 39) / 24) ** 2)
    color[:] = (0.979, 0.912, 0.864)
    color += grain[..., None]
    color -= np.minimum(1.4, fold)[..., None] * (0.117, 0.229, 0.203)
    color -= flushed[..., None] * (0.005, 0.126, 0.125)
    color += pad[..., None] * (0.03, 0.127, 0.131)
    relief[:] = 0.105 * pad - 0.275 * fold + 0.33 * grain
    roughness[:] = 0.62 - 0.084 * flushed + 0.04 * fold


def contour(x, y, z, side, width):
    if side < 0:
        # Extensor tendons converge at the wrist.
        span = min(1.0, max(0.0, -y / 84))
        ridge = sum(exp(-((z - (32 - 20 * j) * (0.55 + 0.45 * span)) / 4.6) ** 2) for j in range(4))
        return x - 2.08 * width * ridge * sin(span * pi)
    thenar = 6.1 * exp(-((z - 24) / 13) ** 2 - ((y + 38) / 19) ** 2)
    outer = 4.3 * exp(-((z + 26) / 11) ** 2 - ((y + 41) / 23) ** 2)
    hollow = 4.5 * exp(-((z + 5) / 13) ** 2 - ((y + 47) / 17) ** 2)
    return x + (thenar + outer - hollow) * width


def pulp(a, j, f, x, z, flesh, blend):
    # Leave the crest of each pad on the calibrated glass plane. The
    # sides recede smoothly at both interphalangeal joints.
    depth = sin(a)
    pad = max(0, depth)
    nail = max(0, -depth)
    distal = exp(-((f - 0.69) / 0.038) ** 2)
    middle = exp(-((f - 0.413) / 0.056) ** 2)
    ball = exp(-((f - 0.87) / 0.118) ** 2)
    tip = exp(-((f - 0.985) / 0.031) ** 2)
    z -= cos(a) * (0.71 * ball + 1.05 * tip + 0.23 * j - 0.26 * middle)
    x += 1.25 * ball * pad - (1.31 * distal + 1.83 * middle) * pad
    x -= nail * (1.08 * middle + 0.8 * distal)
    shade = 1 - 0.12 * pad * (distal + middle) - 0.1 * (f == 0.067)
    tint = blend(flesh, 0xDE886E, 0.37 * ball + 0.28 * (distal + middle))
    if nail > 0.75 and 0.82 <= f <= 0.953:
        x -= 0.41
        tint = 0xF8DEBF if f > 0.94 else 0xF3C6B4
    return x, z, tint, shade


def dorsal_uv(seam_uv, vertex, x, y, z, edges, ends, n):
    # Give the reverse of the waving hand its own UVs. Only polygons
    # whose entire loop lies on this side are split by finish(). Keep
    # contact weights and normals continuous over the fingertips.
    if x > 1.7:
        return
    j = min(3, max(0, round((32 - z) / 20)))
    root = (edges[j] + edges[j + 1]) * 0.5
    f = max(0, min(1, (y - root) / (ends[j] - root)))
    dz = z - (32 - 20 * j + (1.6 - j) * f * 6)
    # Match the two interphalangeal folds and the nail bed in the strip.
    if f < 0.417:
        u = 72 * f / 0.417
    elif f < 0.688:
        u = 72 + 37 * (f - 0.417) / 0.271
    else:
        u = 109 + 52 * (f - 0.688) / 0.312
    v = min(17, max(-17, (1.03 + j * 0.056) * dz))
    if y > root:
        # Compress the much broader metacarpals into the uncreased
        # margin of the strip, avoiding a zero-area UV fan at the wrist.
        u = min(18, (y - root) * 0.17)
        v = 0.38 * z
    seam_uv[vertex] = ((200.5 + u) / n, (408 + v) / n)


def dorsal_skin(pigment, height, finish_map):
    # Bend a single, unbroken strip around each digit. One texel per
    # half millimetre longitudinally lets us resolve cuticles and folds.
    v, u = np.mgrid[:44, :172]
    y = (v - 21.5) / 0.65
    x = u - 4
    crease = np.zeros_like(x, dtype=float)
    waviness = np.cos(0.78 * y + 0.37 * x) + 0.65 * np.sin(0.47 * x - 1.07 * y)
    for joint in (32, 72, 109):
        for width, strength, delta in ((1.35, 0.98, 0), (0.85, 0.59, -4), (1.08, 0.67, 5)):
            dx = x - joint - delta - 0.013 * y ** 2 + 0.51 * waviness
            crease += strength * np.exp(-(dx / width) ** 2 - (y / 14.7) ** 4)
    # The pale free edge follows the curved nail bed and fades to skin
    # before reaching the ball of the finger.
    q = ((x - 136) / 16) ** 4 + (y / 6.7) ** 4
    plate = np.clip(2.0 - q * 1.55, 0, 1)
    margin = np.exp(-((q - 1.7) / 1.31) ** 2)
    tip = np.clip((x - 147 + y * y * 0.085) * 0.8, 0, 1)
    half_moon = np.exp(-((x - 120) / 4.1) ** 2 - (y / 4.15) ** 2)
    flush = np.exp(-((x - 129) / 30) ** 2) + 0.77 * np.exp(-((x - 72) / 16) ** 2)
    grain = np.random.default_rng(5319).normal(0, 0.023, v.shape)
    color = (0.993, 0.95, 0.916) + (grain + 0.016 * waviness)[..., None]
    color -= crease[..., None] * (0.154, 0.17, 0.17)
    color -= flush[..., None] * (0.015, 0.088, 0.078)
    color -= margin[..., None] * (0.24, 0.31, 0.25)
    polish = (1.0, 0.94, 0.94) + (0.16 * tip + 0.11 * half_moon)[..., None]
    pigment[386:430, 196:368] = color * (1 - plate[..., None]) + polish * plate[..., None]
    height[386:430, 196:368] = 0.18 * plate - 0.14 * margin - 0.22 * crease + grain * 0.75
    finish_map[386:430, 196:368, 1] = 0.64 - 0.31 * plate


def umbrella_grip(flesh, loft, blend, custom_uv, seam_uv, n):
    # The canopy shaft runs down -Y, through (x=0, z=3). Each digit
    # wraps the 12.4 mm radius handle in a different transverse plane.
    loft(flesh, [
        (-119, 5, 15, -4, 21), (-112, 8, 20, -3, 23),
        (-98, 11, 22, -5, 23), (-68, 13, 25, -5, 22),
        (-44, 16, 31, 1, 16), (-25, 21, 33, 8, 8),
        (0, 22, 32, 2, 0), (21, 20, 29),
    ], 20, q=0.85)

    def digit(path, size, axis):
        # Use the grip axis and local tangent to keep each nail outside the curl.
        rows = []
        along = (0, 14, 32, 47, 58, 72, 83, 96, 109, 124, 142, 153, 161)
        for k, (x, y, z, radius) in enumerate(path):
            p = V((x, y, z))
            before = V(path[max(0, k - 1)][:3])
            after = V(path[min(k + 1, len(path) - 1)][:3])
            t = (after - before).normalized()
            outward = t.cross(axis).normalized()
            across = outward.cross(t)
            row = []
            for i in range(12):
                angle = tau * i / 12 - 0.5 * pi
                pad, side = sin(angle), cos(angle)
                tint = blend(flesh, 0xCE7661, 0.38 if k in (2, 5, 8) else 0.06)
                shade = 0.77 if k in (3, 6) else 1.0
                r = size * radius
                nail = pad > 0.78 and 9 <= k <= 11
                if nail:
                    r += 0.32
                    tint = 0xF6D8B7 if k == 11 else 0xF0B9A0
                vertex = point(p + across * (side * r) + outward * (pad * r * 1.06), tint, shade=shade)
                u = (200.5 + along[k]) / n
                custom_uv[vertex] = (u, (390 + 3 * i) / n)
                if i in (0, 11):
                    seam_uv[vertex] = (u, (426 if i == 0 else 423) / n)
                row.append(vertex)
            rows.append(row + [row[0]])
        skin(rows, 0)

    for j, radius in enumerate((10.3, 10.6, 9.9, 8.8)):
        y = -51 - 19.7 * j
        path = []
        for a, r in (
            (-0.22, 1.17), (0.13, 1.11), (0.56, 1.08), (0.93, 0.97),
            (1.29, 1.01), (1.67, 1.055), (2.04, 0.96), (2.43, 0.99),
            (2.75, 0.954), (3.03, 0.928), (3.29, 0.78), (3.45, 0.53), (3.5, 0.22),
        ):
            a *= (0.88, 0.95, 0.92, 0.82)[j]
            d = 12.1 + radius + 1.83 * cos(4 * a)
            path.append((d * cos(a), y - 2.7 * sin(a - 0.7), 3 + d * sin(a), r))
        digit(path, radius, V((0, -1, 0)))
    digit([
        (3, -9, 5, 1.68), (-4, -16, 7, 1.59), (-11, -23, 11, 1.54),
        (-15, -28, 17, 1.36), (-18, -34, 22, 1.22), (-19, -39, 28, 1.17),
        (-17, -45, 33, 1.06), (-13, -50, 37, 1.07), (-9, -56, 40, 1.04),
        (-4, -61, 42, 1.01), (2, -66, 42, 0.87), (6, -69, 41, 0.56),
        (7, -70, 41, 0.23),
    ], 12, V((0, 1, 0)))
