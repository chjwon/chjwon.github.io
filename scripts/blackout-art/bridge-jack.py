"""Hangang bridge. Self-powered inspection platform repeater, +Z toward traffic.

Dimensions in millimetres. The face is a 1120 x 408 laminated lens at z=121.
The game drives the numbered LED inserts and the light on the wet ground.
Each GateBlade travels up 672 mm from its GateSleeve in the local Y axis.
"""
from math import pi
from pathlib import Path
import sys

import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from responders import art, dest, workshop, finish, cable
from rifle import BACK, LEFT, RIGHT, TOP, begin, panel, stamp, stud

coat = art.material("Deck enamel", 0xffffff, 0.47, 0.43, 0.47)
iron, rubber, spring, edge, yellow, wire, enamel, light = [
    (coat, x) for x in (0x39414B, 0x0D1621, 0x939AA6, 0xBEC4B3, 0xECA234, 0xAB5320, 0x284454, 0xFFDC9B)
]

def jack():
    begin()
    # Drop-forged guard and rubber weather seal around the lens.
    panel(iron, (0, 0, 28), BACK, 1410, 579, 102, 52, 12)
    panel(enamel, (0, 0, 78), BACK, 1245, 531, 48, 34, 9)
    panel(edge, (0, 0, 103), BACK, 1186, 469, 19, 22, 4)
    panel(rubber, (0, 0, 111), BACK, 1165, 455, 10, 18, 3)
    panel(iron, (0, 0, 116), BACK, 1122, 411, 7, 5, 2)
    for s in (-1, 1):
        # Alloy jaw, hex bolts and clamped conduit terminals.
        x = s*644
        panel(yellow, (x, 0, 61), BACK, 104, 532, 98, 27, 9)
        for y in (-197, 197):
            stud(iron, (x, y, 112), BACK, 33, 12, 10, 2)
            stud(spring, (x, y, 123), BACK, 21, 19, 6, 2)
            panel(rubber, (x, y, 133), BACK, 24, 6, 4, rotation=.64*s)
        for y in range(-114, 115, 57):
            panel(rubber, (x, y, 112), BACK, 78, 29, 6, 4, 1, s*0.27)
        for dx in (0, 37):
            cable(wire if dx else rubber, [(s*689, -59, 44+dx),
                  (s*801, -62, 19+dx), (s*868, -127, 12+dx), (s*979, -137, -5+dx)],
                  13, 6)
        x = s*725
        stud(spring, (x, -60, 52), RIGHT, 53, 75, 8, 6)
        stud(iron, (x, -60, 52), RIGHT, 58, 24, 8, 4)
    panel(iron, (0, 262, 104), BACK, 1188, 34, 109, 10, 5)
    panel(edge, (0, 279, 114), TOP, 1128, 76, 7, 9, 2)
    stamp(light, (0, -249, 104), BACK, "HANGANG  /  021", 20)
    for i in [-1, 1]:
        for j in range(5):
            panel(iron, (i*(360+38*j), -250, 103), BACK, 24, 18, 6, 4, 1)
    finish("DeckJack")


# South-west post. Two faces mark the same corner from the traffic and
# centre lanes. Rotate the whole carriage 90° to close each end of the gate.
faces = ((BACK, 1), (LEFT, -1))
ochre, tape, reflector = [(coat, code) for code in (0xF4841B, 0xF4ECCA, 0x96FFEF)]


def sleeve():
    begin()
    # A welded saddle clamps beneath the orange corner bearing. The body
    # conceals the entire blade until the jack has finished compressing.
    panel(iron, (188, -184, -188), TOP, 203, 203, 133, 22, 6)
    panel(enamel, (0, -412, 0), TOP, 277, 277, 742, 26)
    panel(iron, (0, -783, 0), TOP, 266, 266, 58, 32)
    panel(wire, (0, -715, 0), TOP, 289, 289, 65, 24)
    panel(yellow, (0, -93, 0), TOP, 302, 302, 87, 29, 8)
    panel(spring, (0, -46, 0), TOP, 312, 312, 24, 33)
    panel(rubber, (0, -25, 0), TOP, 283, 283, 26, 22)
    for frame, side in faces:
        def at(x, y, depth=142):
            return art.offset((0, 0, 0), frame, side*x, y, depth)

        # Recessed service hatch, paired stiffeners and drain slots.
        panel(rubber, at(0, -400), frame, 180, 478, 12, 14)
        panel(iron, at(0, -394, 148), frame, 150, 446, 9, 13)
        for s in (-1, 1):
            panel(spring, at(96*s, -403), frame, 13, 492, 14)
            stud(spring, at(0, -393+173*s, 154), frame, 16, 13, 6)
        for y in range(-502, -275, 52):
            panel(rubber, at(0, y, 154), frame, 114, 24, 9, rotation=side*.29)
        panel(tape, at(0, -97, 153), frame, 187, 38, 6)
    return finish("GateSleeve")


def blade():
    begin()
    # Zero height is the stowed limit. At full throw 92 mm of the slider
    # remains below the rubber wiper. Keep a gap under the flanged cap.
    panel(ochre, (0, -396, 0), TOP, 214, 214, 764, 20)
    panel(spring, (0, -681, 0), TOP, 231, 231, 176, 22)
    panel(iron, (0, -562, 0), TOP, 226, 226, 68, 18)
    panel(tape, (0, -504, 0), TOP, 221, 221, 47, 17)
    panel(tape, (0, -108, 0), TOP, 221, 221, 58, 17)
    panel(rubber, (0, -31, 0), TOP, 228, 228, 45, 27)
    panel(iron, (0, -2, 0), TOP, 253, 253, 24, 33, 6)
    stud(spring, (0, 9, 0), TOP, 81, 9, 10)
    stud(rubber, (0, 14, 0), TOP, 62, 9, 10)
    stud(edge, (0, 20, 0), TOP, 31, 12, 6)
    for frame, side in faces:
        def at(x, y, depth):
            return art.offset((0, 0, 0), frame, x, y, depth)

        # Faceted cat's eye. The turquoise insert identifies the prism
        # material in the game's shared enamel shader. Both arrows point
        # into the clear span, even when viewed from an oblique angle.
        panel(iron, at(0, -306, 108), frame, 177, 298, 10, 17)
        panel(rubber, at(0, -306, 114), frame, 155, 282, 6, 12)
        prism = [(-67, 127), (-2, 127), (71, 0), (-2, -127), (-67, -127), (2, 0)]
        art.plate(reflector, at(0, -306, 119), frame, [(x*side, y) for x, y in prism], 7, 2)
        for x in (-61, 61):
            stud(spring, at(x, -560, 113), frame, 10, 7, 6)
    return finish("GateBlade")


def inspect(sheath, post, path):
    # Space the jack and two free-standing samples for inspection. The
    # inspection animation is deliberately outside the exported game asset.
    for side in (-1, 1):
        body, slider = (sheath, post) if side == -1 else (sheath.copy(), post.copy())
        if side == 1:
            for part in (body, slider):
                bpy.context.collection.objects.link(part)
                part.rotation_euler.z = pi / 2
        slider.animation_data_clear()
        body.location = (side*1.206, 0, .443)
        for frame, lift in ((1, 0), (9, 0), (20, .686), (23, .663), (26, .672), (56, .672), (72, 0)):
            slider.location = (side*1.206, 0, .443 + lift)
            slider.keyframe_insert(data_path="location", frame=frame)
    bpy.context.scene.frame_end = 80
    bpy.context.scene.frame_set(32)
    workshop(path, (0, 0, .345), (1.37, -4.2, 1.56))


if __name__ == "__main__":
    jack()
    sheath, post = sleeve(), blade()
    art.export_model(dest / "bridge-jack.glb")
    if "--" in sys.argv:
        inspect(sheath, post, Path(sys.argv[sys.argv.index("--")+1]).resolve())
