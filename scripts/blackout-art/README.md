# Haejin Station models

The game loads the exported GLB files from `public/games/seoul-blackout/models`. Playing and building the site require only the exported files. To rebuild the models from the repository root, use Blender 5.3.1 with its bundled glTF exporter.

```sh
# The bench, radio and train print their signs using a Python interpreter with Pillow.
export BENCH_PYTHON="$(command -v python3)" METRO_PYTHON="$(command -v python3)" RADIO_PYTHON="$(command -v python3)"
for model in rifle hands pistol satchel drone wreckage bench metro radio relay turnout surfaces
do
  blender --background --factory-startup --python-exit-code 1 --python "scripts/blackout-art/$model.py" || exit 1
done
npm run test:blackout
```

The pistol imports the material and mesh helpers in `rifle.py`. Each script overwrites only its own output. For signage, set BENCH_FONT, METRO_FONT and RADIO_FONT to the path of a Hangul font if Apple SD Gothic Neo is unavailable. All geometry, surface maps and rig data are generated locally.

| Script | Output | Mounts |
| --- | --- | --- |
| rifle.py | ar08.glb | AR08_Body and AR08_Optic |
| hands.py | hands.glb | 24 joints, including Support and IndexR |
| pistol.py | pistol.glb | Pistol_Frame and Pistol_Slide |
| satchel.py | satchel.glb | Base of the bag at the seat cushion |
| drone.py | patrol.glb | Gimbal, paired motors and rotors, optional armour |
| wreckage.py | wreckage.glb | Centred Motor, Lens, Plate and Core with the resting face up |
| bench.py | bench.glb | Three seats and a separate newspaper |
| metro.py | metro.glb | Instanced DoorBay, ShutLeaf, animated SlidingLeaf and Vestibule |
| radio.py | radio.glb | Field radio, LCD and status lamp |
| relay.py | relay.glb | Two-sided relay cabinet with a sliding handle |
| turnout.py | turnout.glb | Track switch, pivoting lever and signal lamp |
| surfaces.py | surfaces.png | Seamless 512 px linear slope and roughness map |

The weapon and glove rig use millimetres. The bag and the station use metres. Preserve node origins, the active vertex colours, and the `AR08_Coating` material when editing the guns. The browser applies custom finishes after loading the mesh. It also supplies the magazines, moving bolt, muzzle attachments, glass, reticle and pistol hands. Glove articulation is driven by `src/blackout/gloves.ts` during play.

For visual QA, compare hip fire, aim and reload in the firing range with both sights. Test both restored banks on the platform. If a GLB request fails, its matching procedural model stays in the scene.

To keep editable scenes, append `-- /absolute/path/patrol.blend` to the drone command or `-- /absolute/path/turnout.blend` to the turnout command. Set `BENCH_BLEND`, `METRO_BLEND`, `RELAY_BLEND` and `RADIO_BLEND` to absolute .blend filenames for the bench, train, relay and radio. Preserve the origin of each motor, rotor and lens. The drone targets local +Z. Each sliding door inherits its motion from a parent in the game.

For the opening, check the lens focus during the outage, a patrol lock interrupted by a precise shot, and the low detail fallback. Inspect the waiting area from both sides and check reflections after power returns. Check relay A and B from both sides, verify that switch C moves after clearing the platform, then recover the radio. The final train should open only the doors at the boarding point.

For an editable inspection layout, append `-- /absolute/path/wreckage.blend` to the wreckage command. The four compressed parts use metre units, shared vertex-colour material and identity transforms. Their local +Y faces up at rest. The game derives collision size from each mesh. Verify six pieces spawn per kill, follow the direction of the impact, and clear on retry. Test a shot through a live overhead fixture before and after restoring power.
