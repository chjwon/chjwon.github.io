# Seoul Blackout models

The game loads the exported GLB files from `public/games/seoul-blackout/models`. Playing and building the site require only the exported files. To rebuild the models from the repository root, use Blender 5.3.1 with its bundled glTF exporter.

After a Blender export, run `npm run pack:blackout`. This rewrites eligible normalized 16-bit colour streams in GLBs that already require EXT_meshopt_compression. It compares all decoded buffer views before writing and uses the Three.js decoder that ships with the game. Run `npm run pack:blackout -- --check` to validate the files without writing. This command fails if further packing would reduce a file.

## Haejin Station and shared equipment

```sh
# The bench, radio and train print their signs using a Python interpreter with Pillow.
export BENCH_PYTHON="$(command -v python3)" METRO_PYTHON="$(command -v python3)" RADIO_PYTHON="$(command -v python3)"
for model in rifle rifle-action hands pistol pistol-gloves knife emp satchel drone wreckage bench metro radio relay turnout surfaces
do
  blender --background --factory-startup --python-exit-code 1 --python "scripts/blackout-art/$model.py" || exit 1
done
npm run pack:blackout
npm run test:blackout
```

The pistol and knife import the material and mesh helpers in `rifle.py`. Each script overwrites only its own output. For signage, set BENCH_FONT, METRO_FONT and RADIO_FONT to the path of a Hangul font if Apple SD Gothic Neo is unavailable. All geometry, surface maps and rig data are generated locally.

| Script | Output | Mounts |
| --- | --- | --- |
| rifle.py | ar08.glb | AR08_Body and AR08_Optic |
| rifle-action.py | rifle-action.glb | Magazine, bolt, feed, moving case, AR08_Spent and SP12_Spent |
| hands.py | hands.glb | 24 joints, including Support and IndexR |
| pistol.py | pistol.glb | Pistol_Frame and Pistol_Slide |
| pistol-gloves.py | PistolGloves with 24 articulated joints |
| knife.py | knife.glb | Knife_Tool, Knife_Right, Knife_Left and the separate Knife_Flex finger group |
| emp.py | emp.glb | PulseBody, PulseLED and PulseLever aligned to the throwing hand |
| satchel.py | satchel.glb | Base of the bag at the seat cushion |
| drone.py | patrol.glb | Gimbal, paired motors and rotors, articulated projector shutters, optional armour |
| wreckage.py | wreckage.glb | Motor, Lens, Plate, Core, three chassis pieces, folded Spall and laminated OpticalShard |
| bench.py | bench.glb | Three seats and a separate newspaper |
| metro.py | metro.glb | Instanced DoorBay, ShutLeaf, animated SlidingLeaf and Vestibule |
| radio.py | radio.glb | Field radio, LCD and status lamp |
| relay.py | relay.glb | Two-sided relay cabinet with a sliding handle |
| turnout.py | turnout.glb | Track switch, pivoting lever and signal lamp |
| surfaces.py | surfaces.png | Seamless 512 px linear slope and roughness map |

The weapon and glove rig use millimetres. The bag and the station use metres. Preserve node origins, the active vertex colours, and the `AR08_Coating` material when editing the guns. The browser applies custom finishes after loading the mesh. It also supplies muzzle attachments, glass and reticles. Glove articulation is driven by `gloves.ts` and `pistol-gloves.ts` in the game. Append `-- /tmp/rifle-action.blend` to the rifle-action command or set `PISTOL_GLOVES_BLEND=/tmp/pistol-gloves.blend` for the pistol hands.

For the editable knife scene, append `--python-expr "import bpy; bpy.ops.wm.save_as_mainfile(filepath='/tmp/knife.blend')"` to its Blender command. Set `EMP_BLEND=/tmp/emp.blend` when running the canister generator. In the browser, watch the left fingers fold during a thrust and the lever detach on release. Keep the 42% release point of the 650 ms throw aligned with the projectile in the simulation.

For visual QA, compare hip fire, aim and reload in the firing range with both sights. Test both restored banks on the platform. If a GLB request fails, its matching procedural model stays in the scene.

To keep editable scenes, append `-- /absolute/path/patrol.blend` to the drone command or `-- /absolute/path/turnout.blend` to the turnout command. Set `BENCH_BLEND`, `METRO_BLEND`, `RELAY_BLEND` and `RADIO_BLEND` to absolute .blend filenames for the bench, train, relay and radio. Preserve the origin of each motor, rotor and lens. The drone targets local +Z. Each sliding door inherits its motion from a parent in the game.

For the opening, check the lens focus during the outage, a patrol lock interrupted by a precise shot, and the low detail fallback. Inspect the waiting area from both sides and check reflections after power returns. Check relay A and B from both sides, verify that switch C moves after clearing the platform, then recover the radio. The final train should open only the doors at the boarding point.

The two spent case meshes in rifle-action.glb share one alloy material. Keep the long axis on Z and the pivot at the centre of each case. The editable file separates the parts after exporting. The runtime instances use a scale of 0.001 to convert the gun's millimetres to world metres. Test with a crouched shot, a burst, a 180-degree turn and a restart.

For an editable inspection layout, append `-- /absolute/path/wreckage.blend` to the wreckage command. The nine compressed parts use metres, a shared vertex-colour material and identity transforms. Their local +Y faces up at rest. The game computes ground contact from the transformed vertices of the seven larger parts and from oriented bounds for the small splinters. The Kite skid, Heron aerial and Haetae guard use separate mounts. Verify that six major pieces spawn per kill, follow the direction of impact and clear on retry.

Aim at a drone's armour, then at its lens. Check that the bent metal and glass fragments spin away from the surface on both rendering presets and lose their bright edges as they cool. Check reduced flashes, a missing model and a retry with fragments in flight. Test a shot through a live overhead fixture before and after restoring power.

## Dongho, Gangnam and Hangang Bridge

The following commands generate game assets and optional editable inspection scenes. Choose a Python interpreter with Pillow for the 07 bus lettering. Set `CONVOY_FONT` to a Hangul typeface path when Apple SD Gothic Neo is unavailable.

```sh
mkdir -p /tmp/blackout-art
export CONVOY_PYTHON="$(command -v python3)"
export DONGHO_BLEND_DIR=/tmp/blackout-art CONVOY_BLEND=/tmp/blackout-art
for model in dongho rescue07 jumpkit civilians gangnam morning roadblock receiver ballast shift boarding
do
  blender -b --factory-startup --python-exit-code 1 -P "scripts/blackout-art/$model.py" || exit 1
done
blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/namsan.py \
  --python-expr "import bpy; bpy.ops.wm.save_as_mainfile(filepath='/tmp/blackout-art/namsan.blend')"
for model in responders interlock crew-kit warden salvo rupture bridge-relay bridge-jack bridge-span guide-lamp specialists glass arcade coach-damage dispatch control triage aidroom promise carrier breach signals
do
  blender -b --factory-startup --python-exit-code 1 -P "scripts/blackout-art/$model.py" -- "/tmp/blackout-art/$model.blend" || exit 1
done
npm run pack:blackout
npm run test:blackout
```

After changing the street panels in `src/blackout/boulevard-art.ts`, run `node scripts/blackout-bake-street.mjs` from the project root. The script uses Chrome with Korean fonts and Sharp to generate `public/games/seoul-blackout/gangnam.webp`. Set `CHROME_PATH` for a custom Chrome executable. Keep `streetSamples` in sync with the draw routine so both the decoded texture and the canvas fallback leave the same random sequence for buildings and rain. The script checks the sample count and lossless pixel round trip.

| Chapter | Generator | Game asset | Runtime motion |
| --- | --- | --- | --- |
| 1 | shift.py | shift.glb | NightDesk, RelayCard and ShiftCase. The three indicator lenses follow the A, B and arrival circuits. |
| 2 | aidroom.py | aidroom.glb | AidCart, PulseMonitor, BayCurtain, ServiceRail and ShelterSignal. Keep the panel origin aligned with the five dispatch states in aidroom.ts. |
| 3, 4 | carrier.py | carrier.glb | Inspect frames 1–108. The saddle mounts below the heavy drone. HK_Port and HK_Starboard open before release. |
| 3, 4 | breach.py | breach.glb | Inspect frames 1–96. The game spins BreachRotor beneath BreachShell and instances BreachClaw and BreachTooth four times. |
| 4 | promise.py | promise.glb | The left glove uses 17 joints in millimetres. Inspect frames 1–72. Place the finger pads at local Z = 0 against the right window. window-touch.ts drives each finger separately. |
| 2 | arcade.py | arcade.glb | Hangyeol, Reply, Payphone, Mandu and Needlework. The nearest note moves when its pane breaks. The phone display and keypad respond to a call. |
| 3 | dispatch.py | dispatch.glb | Dispatch board, SafetyDoor leaf and FirePoint. The game draws the bilingual route map and illuminates the path out. |
| 4 | control.py | control.glb | GateBox, Throw and six instances of Hydraulic. Keep the lever axis on X. The LCD and lever move with the gate. |
| 5 | triage.py | triage.glb | ReceivingTent, MastPair and attached medical equipment at the north bank. The game adds the sign, stretcher and two responders. |
| 1 | ballast.py | ballast.glb | Junction and Cutout use a common hinge, both in metres. Keep the cutting edge 2 m from the pivot. The safety chains attach at 1.78 m. |
| 2 | guide-lamp.py | guide-lamp.glb | GuideLight follows the medic’s free arm. The lamp changes with the escort state. |
| 5 | bridge-span.py | bridge-span.glb | Inspect frames 0–270 at 60 fps. Truss_A and Truss_B roll in free fall and fold on impact. Cage_01 through Cage_03 land on the three playable steps. Keep each assembly in its own local coordinates. The engine drives the fall and deformation. |
| 5 | bridge-jack.py | bridge-jack.glb | DeckJack follows each falling beam. GateBlade rises 672 mm along local Y inside GateSleeve. Keep both part origins at the pocket mouth. The game instances pairs on the approach edges and drives the reflectors, number panels and contact shadows from the active step. |
| 1, 5 | receiver.py | receiver.glb | SignalCase mounted on the left glove rig. The live screen is attached in view space. |
| 1–5 | specialists.py | specialists.glb | Inspect frames 0–180 at 60 fps. Mirror Kite_Brake on the wing spars and rotate the lower Heron_Shade by half a turn on the sensor. Markers at 38, 58, 76 and 118 show braking, dive, filter and lock. The game drives the pivots from charge and motor damage. Keep each diffuser in its original arm mesh. The blue vertex channel stores its linear threshold, with four steps for the swept wings and five on the vertical receivers. Preview glow materials belong to the Blender inspection file only. |
| 2 | dongho.py | dongho-clinic.glb | ShelterPortal and two sliding leaves |
| 2, 5 | dongho.py | dongho-rescue.glb | Stretcher and medical supply case |
| 2 | glass.py | glass.glb | Three storefronts behind nine independently breakable panes |
| 2–5 | civilians.py | civilians.glb | The source rig has 40 joints. Father uses the 15 finger joints under WristA. Passenger uses the 25 common joints at runtime. The father has separate cheek and mouth controls on each side, tapered brow strands, combed silver hair with fine temple wisps, a double-fold scarf, and a paired FatherLenses mesh parented to Head. Keep that mesh rigid for both the clinic and the bus. Keep the Stamp UV islands in place for the cheek tint, brushed wool, hand and iris shaders. The eye shader uses the 432-pixel atlas and the runtime order of Head, Eyes and Gaze. Inspect Father from frame 1 and Passenger from frame 91. |
| 2, 3, 5 | responders.py | responders.glb | 27 parts including CrewLids, CrewIris, glove segments and the hinged CrewVoice respirator. Keep Tech, Lead and Medic head and vest modules separate in Blender. At runtime each responder gets one merged mesh on a 26-joint skeleton, with an extra pack joint for the three specialists in the transfer hall. Both treaded boots and instep laces stay in CrewBoot. |
| 3 | crew-kit.py | crew-kit.glb | Key04, RampRails, RouteSwitch and ScanBand |
| 3 | boarding.py | boarding.glb | Dock, BayDoors, FoldingDeck and CareCabin. Position the origin at z = −30 m. The folding deck rises 590 mm over 1,630 mm to meet the interior. Keep the moving rails in crew-kit.glb. Check the walking surface and the hinge against the shoe contacts in hall-steps.ts. Inspect the low angle at 4 s and the reverse shot at 5.25 s in the game. |
| 3 | interlock.py | interlock.glb | Dongho station clock and hands, release switch, twin optical heads, overhead rail, barrier and open boarding doors |
| 4, 5 | roadblock.py | roadblock.glb | Base, two tie bars and four detachable shells, instanced per half |
| 4 | signals.py | signals.glb | LaneSignal, RoadLamp and RouteGantry. Keep the UV offset for each lens and reflector. The inspection scene links four heads and two road lights. The renderer instances them along both lanes and culls by the camera and its wet-road reflection. |
| 4 | coach-damage.py | coach-damage.glb | The repair clamp seats against coach 07. Keep Saddle and CamLock at their shared origin. The cam slides 9 mm and turns 1.31 radians around local +Z in glTF. |
| 4, 5 | rescue07.py | rescue07.glb | RescueShell, axle instancing, working cockpit and a passenger bay. DriverHead pivots below the helmet. RescueWiper is mounted at (−0.936, 1.454, −3.4805) m in glTF. The runtime offsets a second blade by 1.04 m. Check the decoded glass against the rubber after compression. The right passenger window is at local X 1.309 m and Z 1.245 m. |
| 4, 5 | namsan.py | namsan.glb | Namsan_Horizon with facade and lamp selection in the UV channels |
| 4 | gangnam.py | gangnam-wrecks.glb | Sedan body variants, taxi sign, instanced wheels and a distant SedanTraffic mesh |
| 4 | jumpkit.py | jumpkit.glb | Boot pair and case with a separate empty state |
| 5 | warden.py | warden.glb | Thirteen parts. Warden_Iris repeats around a 0.886 m radius. Each pod seats six Warden_Seeker instances at local x = ±0.266 m and y = 0 or ±0.534 m. Release depth is 0.978 m. The Blender preview demonstrates joint travel. The game times the iris and rounds from live combat events. |
| 5 | salvo.py | salvo.glb | W-03 incoming missile, +Y toward the seeker. The red paint masks the three optical intensities. A 96-frame inspection orbit is saved in the Blender project. |
| 5 | rupture.py | rupture.glb | Feed, Cowl and Latch share the nacelle pivot. Frames 1–90 show the disassembly in Blender. The game detaches a different side at each health threshold. |
| 5 | bridge-relay.py | bridge-relay.glb | Bridge_Relay cabinet and moving Relay_Lantern. Append `-- /tmp/Relay.blend` to preview the lift. Keep the 1.552 m rest and 2.846 m raised positions aligned with bridge-relay.ts. |
| 5 | morning.py | morning.glb | Handset and Pass with live overlays, Transfer slip, Crook, Canopy and Tea |

Inspect the patrol shutters and rotor timing at 60 fps over frames 0–144. The game export uses the rest pose.

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/drone.py -- /tmp/Patrol.blend
```

Keep the separate pivots of `Patrol_Shutter_Left` and `Patrol_Shutter_Right`. The runtime turns them in opposite directions around the airframe's positive Z axis, preserving the mirrored bind transform. The motor centers in glTF metres are (±0.55, 0.075, −0.01) on the scout. The heavy variant widens the span to ±0.594 before applying the overall scale. Update the hit volumes in `mission.ts` and the fallback model if these mounts change.

Keep the bind origins when exporting. Shared helpers live in `rifle.py`, `turnout.py`, `drone.py` and `convoy.py`. The generators export before posing or mirroring the inspection layout. Red vertices on the rescue gear select the uniform dye at runtime. The glTF loader keeps the material names and vertex colours. Battery readouts, the Korean gate messages and the Warden core use game state.

Check both quality settings and a cold load with model requests blocked. Open the shelter after powering both fuses, rescue the crew, board 07 and collect the boots. Verify the case empties. Check the Warden at both phase thresholds, then verify that the bus clears the final roadblock. Watch the last two cuts in landscape and portrait. The screen and badge should stay on the handset and employee pass. The two steam plumes line up with the cups whether or not the model arrives. The GLB tests decode each buffer and verify the attachment names.

Check the last radio call at the station and on the bridge. The receiver uses the convoy export scale of metres. Multiply by 1000 when mounting it in the millimetre weapon scene. The display centre in the case frame is (-3, 0, 20.72) mm. Preserve the +Z normal of the screen. Turn off reduced motion to see the arm rise. The caption carries the story with either setting.

In the transfer hall, inspect the wrist bands in the scanner close-up and the key at the exit. Watch the glove on the right rail as the crew boards. For both the escort and ramp, keep the ankle transforms and the contact offsets in sync when adjusting boot soles.

### Exporting the portrait and hands

Keep `jeongho_hands.py`, `civilians.py` and `convoy.py` in the same directory. The umbrella grip uses the cylinder axis of the curved handle. The raised hand uses five animated finger chains. Its bind pose has a flat contact surface. Check both sides when changing the skin or nail UVs. At 120 Hz the inner fingertips should approach the inboard face of the window without crossing it.

For this asset Blender 5.3.1 can encode the shared exponent filter at 16 bits. The export temporarily sets the precision in memory and restores the previous value even on failure. Exporters without that option emit a warning and use their own settings. Recheck the brow, iris seam and fingertip clearance when switching exporters. None of these export options are needed to play the game.

### Previewing the gesture at the bus window

Run these commands from the game repository after generating and packing the models. They use the installed Chrome browser and the game animation code. Pick a fresh output path for each capture. The benchmark refuses to overwrite a clip.

```sh
preview="$(mktemp -d)"
BLACKOUT_WINDOW=1 BLACKOUT_POSE="$preview/Coach07.json" npm run bench:blackout &&
CONVOY_BLEND="$preview" CONVOY_CLIP="$preview/Coach07.json" blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/civilians.py &&
npm run pack:blackout
```

Open `civilians.blend` in the preview directory and use the active camera. Frames 1–90 show Father and 91–180 show Passenger. With the optional clip the file opens at frame 288. The bus shot runs from frame 181 through 353. Jeongho raises his palm at 256, Seojin touches the glass at 288 and he blinks at 305. Watch the nod at 327 and the release at 340. These five cues use timeline markers. The preview records all 173 samples at 30 fps with the gaze following the moving game camera. The Blender camera and lights show the rig in isolation. The coach, Seojin’s glove, glass, tear and in-game lighting are visible in the browser. To reuse a clip, save the embedded `Coach07.json` from Blender’s Text Editor and pass its path as `CONVOY_CLIP`. The clip is applied after GLB export.

### Following the evacuation route

The labels on shift.glb use the same local font and Pillow settings as the convoy. The browser draws the map and signs in the transfer hall and both road scenes.

Open `arcade.blend` in camera view. The bookshop and reply board sit above the dumpling counter, payphone and tailor’s shop. The generator exports all five objects at their local origins before arranging them for this view. Keep the object names and origins intact so `mall-bookshop.ts` can place them throughout Dongho and find the phone display.

In the game, `printRun()` in `mall-bookshop.ts` draws a shared 1024 × 2048 texture for the `Newsprint` material. The lower strip contains the counter menu, telephone labels, LCD states and tailor’s signs. Keep those rectangles aligned with the `Detail` UVs in `arcade.py` when changing the lettering.

To rebuild the editable scene with the same lettering, select the packed `type.png` in Blender’s Image Editor and save a copy to `/tmp/type.png`. Pass it after the output path. The generator packs this preview into the Blender file after exporting the game mesh.

```sh
blender --background --factory-startup --python-exit-code 1 --python scripts/blackout-art/arcade.py -- /tmp/arcade.blend /tmp/type.png
npm run pack:blackout
```

Check the radio reflected light before and after collection, the two notes at Dongho, and the west detour around the control cabinet on the way to Exit 4. Fire across the road at different heights while the gate retracts. Gate collision and motion use the same simulation clock. On the north bank, watch the bus clear the barrier and stop beside the trolley before the cut to the ward. Test the same angles with downloads blocked. The shelter, stretcher, two workers and the manual gate release have procedural backups.

### Coach 07 repairs

Open `coach-damage.blend` to inspect the seated clamp. Both parts use the `PressedSteel` material and a `Color` attribute. The amber grip and striped jaws use vertex colours. Preserve these colours when exporting.

To rebuild only the clamp, run the following from the repository root.

```sh
blender --background --factory-startup --python-exit-code 1 --python scripts/blackout-art/coach-damage.py -- /tmp/coach-damage.blend
npm run pack:blackout
```

The game places the clamp on the side where Seojin repaired the coach. Check both sides on Gangnam Boulevard. In `coach-damage.ts`, the lock turns from 195 to 460 ms after the repair. Watch the small orange handle settle against the scale. From the right passenger window, check that Jeongho can lower his shielding hand to his chest before the farewell.

### Dongho station clock

Open the interlock scene and play frames 1–601 at 30 fps. The clock starts
at 00:49:43. The second hand steps over the first 1/6 s of each second.
Frame 511 marks the start of the step to 00:50:00. The .blend preview
animates both sides. Keep StationClock, HourHand, MinuteHand and SecondHand
on the same pivot at 5.61 m above the floor. The web model exports one set
of hands. The game turns the assembly to face the visible side and drives it
from the cutscene and mission clocks so pausing freezes all three hands.
