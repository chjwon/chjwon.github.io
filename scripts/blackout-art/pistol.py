"""Build the SP-12 sidearm in Blender, using the AR-08 material toolkit.

    blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/pistol.py

The root and slide have independent origins in the existing game rig.
Iron sight dots, stencil, attachments, animated magazine and hands are
drawn separately by the game. All coordinates are in viewmodel space.
"""

from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from rifle import (
    LEFT, RIGHT, TOP, BACK, amber, begin, black, boss, bronze, carbon,
    export_model, fastener, flank, glass, groove, ink, iron, ivory, offset,
    orange, oxide, panel, plate, rotated, rubber, shell, slate, smoke, spin,
    stamp, stud, tick, titanium,
)

DEST = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/pistol.glb"
SIDES = ((-1, LEFT), (1, RIGHT))


def lower():
    # The frame flows into a high beavertail and the trigger undercut.
    plate(flank, (0, 0, 0), LEFT,
          [(-184, -37), (-183, -51), (-176, -57), (-108, -57),
           (-103, -59), (-91, -59), (-88, -56), (-54, -56), (-48, -64),
           (-41, -64), (-6, -58), (2, -50), (6, -48), (6, -41),
           (-2, -37)], 34, 2.4)
    panel(iron, (0, -38.4, -99), LEFT, 172, 5, 34.6, 1.5, .7)
    plate(carbon, (0, 0, 0), LEFT,
          [(-101, -54), (-89, -54), (-90, -68), (-88, -76), (-84, -80),
           (-78, -81), (-58, -81), (-51, -80), (-43, -76), (-40, -89),
           (-84, -88), (-92, -86), (-97, -81), (-99, -72)], 14, 1.45)
    plate(oxide, (0, 0, 0), LEFT,
          [(-70, -54), (-56, -54), (-54, -60), (-54, -66), (-58, -72),
           (-66, -76), (-73, -77), (-74, -75), (-67, -71), (-64, -66),
           (-64, -61)], 8.2, .85)
    for s, side in SIDES:
        def face(x, y, z):
            return s*x, y, z
        panel(iron, face(17, -52.4, -116), side, 125, 5.4, 2.2, 2, .62)
        panel(boss, face(17.2, -46, -43), side, 48, 11, 3.6, 3.5, .8)
        panel(iron, face(19.6, -45.5, -39), side, 22, 8, 4, 2, .84)
        for i in range(6):
            panel(smoke, face(21.6, -45.5, -32-2.8*i), side, .9, 5.1, .67, .2, .15)
        for z in (-76, -120, -165):
            fastener(face(17.02, -45.6, z), side, 3.4, slate)
        panel(slate, face(17.8, -53.8, -67), side, 16, 5.5, 2, .9, .45)
        tick(orange, face(18.94, -53.8, -67), side, 9, 1.3)
        stamp(ink, face(17.08, -45.6, -140), side, "417-B", 3.9)


def grip():
    frame = rotated(LEFT, .21)

    def at(u, v, h):
        return offset((0, -100, -21), frame, u, v, h)

    plate(rubber, at(0, 0, 0), frame,
          [(-26, -42), (26, -42), (26, 22), (23, 29), (23, 35),
           (28, 40), (40, 46), (43, 53), (38, 58), (-27, 58),
           (-29, 28), (-25, 17)], 35, 5.9)
    panel(iron, at(0, -40, 0), frame, 56, 11, 38, 3, 1.5)
    panel(slate, at(0, -43, 0), frame, 57, 3, 39, .8, .55)
    for s, side in SIDES:
        panel(carbon, at(0, 0, -s*17), frame, 42, 72, 4.6, 6, 1.1)
        panel(rubber, at(0, 0, -s*19.2), frame, 35, 65, 1.5, 6, .55)
        # Alternating chevrons leave a smooth finger pad around the release.
        for i in range(11):
            for k in (-1, 1):
                panel(carbon, at(k*7.6, -22+i*4.4, -s*20), frame, 14.7,
                      2.3, 1.1, .66, .27, -.19*k)
        for y in (-28.5, 28.5):
            fastener(at(0, y, -s*19.95), side, 2.05)
        stud(iron, (s*19.2, -77, -41), side, 5.2, 5, 20, .81)
        fastener((s*21.7, -77, -41), side, 3.1, bronze)
    for i in range(10):
        panel(carbon, at(26, -30+i*5.4, 0), frame, 2.4, 2.6, 22, .8)


def illuminator():
    panel(iron, (0, -58.6, -143), LEFT, 80, 9, 31, 2, 1.3)
    for i in range(7):
        panel(slate, (0, -63, -109-11*i), LEFT, 6.4, 5, 33, .8, .5)
    panel(iron, (0, -70.7, -149), LEFT, 59, 18.8, 37, 4, 2)
    axis = (0, -79, 0)
    spin(slate, axis, BACK,
         [(-197, 0), (-197, 17.7), (-182, 17.7), (-179, 15.7),
          (-127, 15.7), (-124, 14), (-118, 14), (-116, 12), (-116, 0)], 32)
    for z in (-196, -190, -184):
        spin(iron, axis, BACK, [(z-2, 16), (z-2, 18.5), (z-1, 19.1),
                                (z+1, 19.1), (z+2, 18.5), (z+2, 16)], 32)
    spin(black, axis, BACK, [(-200, 14), (-200, 17), (-197, 18), (-196, 14)], 32)
    spin(titanium, axis, BACK, [(-199.8, 14), (-199.8, 14.6),
                                 (-197, 14.6), (-197, 6)], 32)
    stud(glass, (0, -79, -197.5), BACK, 7, 1, 24)
    stud(ivory, (0, -79, -198), BACK, 3.4, 1, 20)
    spin(oxide, axis, BACK, [(-123, 13), (-123, 14.5), (-121, 14.5), (-121, 13)], 28)
    stud(rubber, (0, -79, -116), BACK, 10.3, 2.5, 20, .9)
    stamp(ink, (0, -79, -114.69), BACK, "+", 8)
    for s, side in SIDES:
        panel(black, (s*18.5, -71, -149), side, 51, 12, 2.6, 2, .68)
        for z in (-168, -130):
            fastener((s*19.8, -71, z), side, 2.86)
        for k in (-1, 0, 1):
            tick(amber if k == -1 else orange, (s*19.91, -71, -149+5*k), side, 3, 6, -.45)


def breech():
    axis = (0, -23, 0)
    spin(bronze, axis, BACK, [(-205, 0), (-205, 9.6), (-89, 9.6), (-89, 0)], 32)
    spin(slate, axis, BACK, [(-212, 0), (-212, 10.9), (-211, 12),
                             (-201, 12), (-199, 10.3), (-199, 0)], 32)
    spin(iron, axis, BACK, [(-209, 11), (-209, 12.3), (-203, 12.3), (-203, 11)], 48, False, .54)
    stud(iron, (0, -35, -156), BACK, 4.2, 86, 20)
    stud(smoke, (0, -35, -199), BACK, 4.9, 4, 20, .55)
    panel(bronze, (0, -16.5, -85), LEFT, 44, 17, 24.8, 2, 1.6)
    panel(oxide, (0, -8.1, -85), TOP, 18, 39, 2.45, 2, .6)
    for i in range(5):
        panel(bronze, (0, -6.85, -92.4-2.45*i), TOP, 13, 1.3, .47, .4)
    stamp(black, (0, -6.81, -82.7), TOP, "12", 6.1)
    tick(amber, (0, -6.8, -71), TOP, 11.5, 1.4)


def slide():
    # Separate cheeks and bridges leave a true opening over the chamber
    # and a pair of oblong barrel windows which move as the slide cycles.
    panel(iron, (0, -36.3, -115), LEFT, 167, 5.1, 34.1, 1.2, .73)
    panel(shell, (0, -22.3, -32.1), BACK, 35.8, 29, 64.2, 5.1, 1.25)
    for z, length in ((-32, 63.8), (-118.5, 25.5), (-155, 6.2), (-187.7, 26)):
        panel(boss, (0, -10.4, z), TOP, 27, length, 7, min(1.7, length*.2), .79)
    for s, side in SIDES:
        def face(x, y, z):
            return x*s, y, z

        plate(shell, (0, 0, -102), BACK,
              [(s*x, y) for x, y in [(12.2, -36), (16.4, -36), (18.1, -33),
                                    (18.1, -15.6), (14, -8.1), (12.2, -8.1)]],
              197, .69)
        plate(boss, (0, -10.27, -153), TOP,
              [(s*x, v) for x, v in [(8, -46), (13.9, -46), (13.9, 46),
                                     (8, 46), (8, 22), (10, 19), (10, -18), (8, -22)]],
              6.5, .57)
        for i in range(5):
            panel(iron, face(11.93, -6.91, -137-7.7*i), TOP, 2.4, 4, .6, .68, .18, -.28*s)
        panel(iron, face(18, -34.4, -103), side, 191, 2.4, 1.5, .66, .39)
        panel(smoke, face(18.13, -16.5, -104), side, 190, .86, .67, 0, .18)
        panel(iron, face(18, -23.2, -108), side, 87, 12.1, 2.18, 2.5, .73)
        panel(black, face(19.16, -22.1, -108), side, 83.5, 8.9, .8, 1.72, .28)
        # The left side remains clear for the game's transparent SP-12 decal.
        if s == 1:
            stamp(ivory, face(19.63, -22, -124), side, "HANEUL", 5.26)
        for k in (-1, 0, 1):
            tick(amber if k == -1 else orange, face(19.66, -22, -87+5*k), side, 3, 6.3, -.43)
        for z in (-72, -145):
            fastener(face(19.55, -22, z), side, 1.94, smoke)
        for i in range(14):
            z = -11-6*i if i < 8 else -158-6.5*(i-8)
            panel(iron, face(18.09, -25, z), side, 3.4, 16.1, 1.8, .89, .53, s*.24)
            tick(smoke, face(19.03, -25, z-1), side, .35, 13.8, s*.24)
            if i < 8:
                panel(flank, face(10.7, -6.86, z), TOP, 4.32, 2.9, .95, .64, .29)
        # Serial deep in the long lower chamfer.
        stamp(ink, face(18.22, -31.3, -110), side, "SBL / 0417", 2.35)
    panel(iron, (0, -9.82, -153), TOP, 6.4, 49.2, 6.45, 1.38, .63)
    tick(smoke, (0, -6.56, -153), TOP, 1, 37.5)
    panel(black, (0, -6.91, -118.5), TOP, 5.2, 17.9, .97, 1, .35)
    tick(amber, (0, -6.37, -118.5), TOP, 2.1, 13.5)


def sights():
    # Rear notch height and lateral spacing match the independent
    # phosphorescent dots. The centre remains clear in iron-sight ADS.
    panel(iron, (0, -6.7, -17.4), TOP, 29.6, 14.2, 4.1, 1, .82)
    for s in (-1, 1):
        plate(iron, (0, 0, -17.2), BACK,
              [(s*x, y) for x, y in [(3.55, -5.4), (14.5, -6.3), (14.5, -1.1),
                                     (12, 1.8), (4.25, 1.8), (3.55, 1)]],
              13.46, .54)
        for i in range(3):
            panel(slate, (s*8.1, 1.75, -14.4-i*3.12), TOP, 6.4, 1.7, .51, .45, .12)
        stud(black, (s*7.5, -1.6, -10.11), BACK, 2.5, .92, 24, .23)
        spin(smoke, (s*7.5, -1.6, -10), BACK,
             [(.02, 1.71), (.02, 2.12), (.44, 2.17), (.44, 1.71)], 24)
    panel(slate, (0, -6.18, -44), TOP, 17.8, 32, 2.65, 1.8, .63)
    panel(iron, (0, -4.92, -44), TOP, 15, 27, 1.03, 1.33, .28)
    for x in (-4.3, 4.3):
        fastener((x, -4.38, -48), TOP, 2.45, smoke)
    for i in (-1, 0, 1):
        tick(amber if i == -1 else orange, (i*3.5, -4.31, -37), TOP, 2, 5.4, -.38)
    panel(iron, (0, -3, -195), BACK, 5.9, 10.7, 10.6, .93, .53)
    stud(black, (0, 0, -189.71), BACK, 2.64, .67, 24, .18)


def endplate():
    # This assembly sits directly under the reticle at arm's length.
    panel(iron, (0, -22.1, .91), BACK, 22.6, 26.6, 3.48, 3.1, .87)
    panel(slate, (0, -22.1, 2.85), BACK, 19.7, 23, 2.25, 2, .6)
    for s in (-1, 1):
        panel(iron, (s*13.54, -20.4, .12), BACK, 3.2, 18.6, 1.6, 1.43, .47)
        fastener((s*13.54, -28, .79), BACK, 1.74, smoke)
        for i in range(3):
            tick(ink, (s*13.54, -15.6-i*3.3, 1.03), BACK, 1.62, .61)
    for i in range(3):
        panel(iron, (0, -27.5-1.85*i, 3.95), BACK, 16, 1.21, .81, .47, .24)
    for s in (-1, 1):
        for i in range(3):
            panel(iron, (s*6.89, -19.9-1.87*i, 3.96), BACK, 3.39, 1.22, .77, .41, .2)
    stamp(ivory, (0, -14.2, 4.03), BACK, "SP-12", 3.16)
    stud(groove, (0, -21.56, 4.15), BACK, 5.14, .94, 32, .36)
    stud(oxide, (0, -21.56, 4.67), BACK, 4.18, 1.07, 32, .4)
    stud(iron, (0, -21.56, 5.39), BACK, 3.08, 1.21, 28, .39)
    stud(black, (0, -21.56, 5.82), BACK, 2.28, 1.26, 24, .37)
    stud(amber, (0, -21.56, 6.45), BACK, 1.44, .54, 24, .22)


if __name__ == "__main__":
    frame = begin()
    lower()
    grip()
    illuminator()
    breech()
    frame.finish("Pistol_Frame")
    upper = begin()
    slide()
    endplate()
    sights()
    upper.finish("Pistol_Slide")
    export_model(DEST)
