"""Seoul Blackout. Fold-over rescue signal cuff on Yunji's free forearm.

The split rubber webbing leaves room for the uniform. Light exits both
ends of the reflective channel, visible ahead or behind the walking party.
"""
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from responders import art, dest, workshop, finish, REAR
from rifle import BACK, TOP, LEFT, begin, panel, spin, stud, stamp

shell = art.material("FieldLamp", 0xffffff, .22, .53, .38)
black, nylon, hi_vis, nickel, steel, resin = [
    (shell, x) for x in (0x10181A, 0x34444A, 0xFFC032, 0xBAC6BB, 0x555C60, 0xA35518)
]
art.print_ink.name = "Diffuser"
lit = art.print_ink, 0xFFD885
begin()
# Reflective band and shock-absorbing lining.
spin(black, (0, 0, 0), TOP, [(-39, 54), (-39, 66), (-35, 69),
                            (38, 72), (40, 69), (40, 56)], 20)
for end in (-1, 1):
    stud(nylon, (0, end * 27, 0), TOP, 72, 11, 24, 1)
    stud(hi_vis, (0, end * 26, 0), TOP, 73, 4, 24)
stud(resin, (0, 0, 0), TOP, 73, 35, 24, 2)
stud(lit, (0, 0, 0), TOP, 74, 26, 24, 1)
# Recessed LED window sits outside the arm, between two raised end caps.
panel(black, (-63, 0, 0), LEFT, 105, 111, 29, 13, 4)
panel(hi_vis, (-78, 0, 0), LEFT, 99, 103, 17, 12, 3)
panel(steel, (-87, 0, 0), LEFT, 91, 96, 9, 9, 2)
panel(black, (-93, 0, 0), LEFT, 84, 71, 12, 11, 2)
panel(lit, (-99, 0, 0), LEFT, 73, 54, 6, 5, 2)
for z in range(-27, 28, 9):
    panel(resin, (-102, 0, z), LEFT, 1.6, 56, 2)
stamp(nickel, (-93, -41, 0), LEFT, "EMS", 9)
for side in (-1, 1):
    for y in (-40, 40):
        stud(nickel, (-92, y, 33 * side), LEFT, 3.8, 2.4, 7)
        panel(black, (-94, y, 33 * side), LEFT, 5, 1, 1)
for side, frame in ((1, BACK), (-1, REAR)):
    panel(black, (-70, 0, 52 * side), frame, 32, 71, 9, 6, 2)
    panel(lit, (-70, 0, 57 * side), frame, 23, 55, 7, 5, 2)
finish("GuideLight")
art.export_model(dest / "guide-lamp.glb")
if "--" in sys.argv:
    workshop(Path(sys.argv[sys.argv.index("--") + 1]).resolve(),
             (-0.02, 0, 0), (-0.34, -0.26, 0.26))
