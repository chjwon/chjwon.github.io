import * as T from 'three'
import { turbineFailures } from './bridge-rupture'
import { warden, type Fit } from './bridge-warden'
import { carrierPose, fieldRadii, launcherPose, type Mission } from './mission'
import { magazine } from './bridge-magazine'
import { Batch, finish, lamps } from './bridge-mesh'

const steel = 0x525d68,
  black = 0x101620,
  graphite = 0x273340,
  silver = 0x92989e,
  bone = 0xd8d2c6
const vermilion = 0xdb3219,
  caution = 0xff9b21,
  plasma = 0xff2c08,
  tau = Math.PI * 2

function armor(hull: Batch, lit: Batch) {
  // Counter-rotating turbines are carried on articulated swept nacelles.
  hull.box(0, 0.036, -0.409, 2.71, 1.787, 2.19, graphite, 0, true)
  hull.box(0, 0.375, -0.71, 2.27, 1.414, 2.256, bone, 0, true)
  hull.box(0, -0.73, -0.28, 1.997, 0.894, 2.57, black, 0, true)
  hull.box(0, -1.094, -0.15, 1.77, 0.46, 1.969, graphite, 0, true)
  hull.box(0, -1.249, 0.02, 1.33, 0.234, 1.387, steel, 0, true)
  hull.box(0, 1.03, -0.76, 1.246, 0.29, 1.423, black, 0, true)
  for (let i = -4; i <= 4; i++) hull.box(i * 0.122, 1.194, -0.748, 0.06, 0.044, 1.029, steel)
  hull.box(0, 0.16, -1.828, 1.826, 1.26, 0.269, black, 0, true)
  for (let k = 0; k < 8; k++) hull.box(0, 0.057 + k * 0.079, -1.989, 1.6, 0.034, 0.086, steel)
  lit.box(0, -0.231, -2, 1.38, 0.071, 0.027, plasma)
  const cylinder = (paint: number, z: number, r: number, back: number, d: number, n = 24) => {
    hull.part(new T.CylinderGeometry(r, back, d, n), paint, 0, 0, z, [Math.PI / 2, 0, 0])
  }
  cylinder(graphite, 0.334, 1.06, 1.333, 1.73, 12)
  cylinder(steel, 1.087, 1.048, 1.135, 0.157)
  cylinder(black, 1.23, 1.001, 1.049, 0.263, 32)
  cylinder(steel, 1.338, 0.938, 0.951, 0.072, 32)
  cylinder(black, 1.354, 0.899, 0.905, 0.076, 40)
  for (let k = 0; k < 32; k++) {
    const a = (k * tau) / 32
    hull.box(1.049 * Math.cos(a), 1.049 * Math.sin(a), 1.166, 0.15, 0.106, 0.324, k % 4 ? graphite : bone, a)
    lit.part(new T.RingGeometry(0.858, 0.887, 5, 1, a, 0.149), plasma, 0, 0, 1.402)
  }
  for (const side of [-1, 1]) {
    const x = side * 1.17
    // Layered ballistic cheeks and bolted jaw.
    hull.box(0.721 * side, 1.054, 0.532, 1.536, 0.413, 1.407, bone, 0.209 * side, true)
    hull.box(0.637 * side, 0.976, 0.772, 1.281, 0.17, 1.139, black, 0.209 * side, true)
    hull.box(0.856 * side, 1.126, 1.248, 0.224, 0.33, 0.034, vermilion, 0.209 * side)
    hull.box(0.55 * side, 1.068, 1.247, 0.078, 0.342, 0.031, vermilion, 0.209 * side)
    hull.box(x, 0.027, 0.649, 0.498, 1.68, 1.118, graphite, -0.213 * side, true)
    hull.box(x, 0.08, 0.961, 0.322, 1.324, 0.567, bone, -0.213 * side, true)
    hull.box(1.178 * side, 0.14, 1.251, 0.194, 0.696, 0.046, black, -0.213 * side)
    for (let k = -2; k <= 2; k++) {
      hull.box((1.174 + k * 0.026) * side, 0.124 + 0.103 * k, 1.296, 0.165, 0.048, 0.039, steel, -0.213 * side)
    }
    lit.box(1.267 * side, 0.544, 1.268, 0.142, 0.057, 0.072, plasma, -0.213 * side)
    hull.box(0.706 * side, -1.026, 0.641, 1.214, 0.378, 0.78, graphite, -0.181 * side, true)
    lit.box(0.681 * side, -0.97, 1.042, 0.777, 0.064, 0.043, plasma, -0.181 * side)
    // Stabiliser fins, external bracing, ram air intakes.
    hull.box(x, 1.081, -1.022, 0.175, 1.34, 1.02, steel, -0.42 * side, true)
    hull.box(side * 1.374, 1.593, -1.014, 0.206, 0.124, 1.041, caution, -0.42 * side)
    hull.box(side * 1.613, 0.09, -0.481, 0.814, 1.303, 2.38, black, 0, true)
    hull.box(side * 1.681, 0.303, -0.16, 0.911, 0.956, 1.681, steel, 0, true)
    hull.box(side * 1.681, 0.292, 0.689, 0.573, 0.603, 0.12, black)
    for (let j = -2; j <= 2; j++) hull.box(side * 1.681, 0.271 + j * 0.109, 0.764, 0.552, 0.044, 0.057, graphite)
    hull.box(side * 2.105, 0.442, -0.344, 1.059, 0.473, 2.183, bone, 0.39 * side, true)
    hull.box(side * 2.25, 0.496, -0.413, 0.165, 0.498, 2.194, vermilion, 0.39 * side)
    hull.beam([side * 1.26, 0.61, -0.91], [side * 2.81, 1.02, -1.187], 0.192, 0.28, graphite)
    hull.beam([side * 1.23, -0.81, -0.19], [side * 2.387, 0.315, 0.253], 0.156, 0.179, silver)
  }
}

// A mirrored pair of articulated pods, each built around one shoulder pivot.
// The launcher clears its hatch before the arm and the lift fan separate.
function hardpoint(frame: T.Group, metal: T.MeshPhongMaterial, hot: T.MeshBasicMaterial, side: number, fit: Fit) {
  const mount = new T.Group()
  mount.scale.x = side
  frame.add(mount)
  const moving = (body: Batch, lights?: Batch, parent = mount) => {
    const pivot = new T.Group()
    pivot.add(body.mesh(metal))
    if (lights) pivot.add(lights.mesh(hot))
    parent.add(pivot)
    return pivot
  }

  const rack = new Batch()
  rack.box(0, 0, 0, 1.05, 1.62, 1.21, graphite, 0, true)
  rack.box(0, 0, 0.51, 1.15, 1.74, 0.29, bone, 0, true)
  rack.box(0, 0, 0.63, 1.065, 1.66, 0.14, black, 0, true)
  for (const s of [-1, 1]) {
    rack.box(s * 0.513, 0, 0.025, 0.094, 1.32, 0.66, steel)
    rack.box(0, s * 0.771, 0.051, 0.95, 0.13, 0.916, vermilion)
    for (let j = -1; j <= 1; j++) {
      const x = 0.266 * s,
        y = j * 0.534
      rack.part(new T.RingGeometry(0.197, 0.236, 10), steel, x, y, 0.814)
      rack.part(new T.CircleGeometry(0.162, 10), 0x421d11, x, y, 0.713)
    }
  }
  const launch = moving(rack)

  const piston = new Batch()
  for (const z of [-0.54, 0.41]) {
    piston.box(0.94, 0, z, 1.74, 0.152, 0.147, black)
    piston.box(1.26, 0, z, 1.14, 0.096, 0.164, silver)
  }
  piston.box(0.98, 0, 0, 1.39, 0.32, 0.706, graphite, 0, true)
  piston.box(1.21, 0, 0.31, 0.26, 0.29, 0.15, caution)
  const carriage = moving(piston)
  carriage.position.set(1.76, 0.427, -0.337)

  // This upper link folds behind the chassis for patrol. The weapon is
  // gimballed in chassis space so it can stay on target through the roll.
  const link = new Batch()
  link.box(0.9, 0, 0, 1.65, 0.519, 0.58, black, 0, true)
  link.box(1.04, 0.18, 0.02, 0.916, 0.461, 0.69, bone, 0, true)
  link.box(0.686, 0.18, 0.02, 0.14, 0.476, 0.705, vermilion)
  link.box(0.82, -0.234, 0.202, 1.51, 0.127, 0.131, silver)
  link.part(new T.CylinderGeometry(0.354, 0.354, 0.72, 12), steel, 1.69, 0, 0, [Math.PI / 2, 0, 0])
  const boom = moving(link)
  boom.position.set(1.45, -0.61, 0.02)

  const hull = new Batch(),
    lit = new Batch()
  hull.box(0, 0, -0.008, 0.891, 0.743, 1.726, graphite, 0, true)
  hull.box(0.346, 0, 0.03, 0.327, 0.689, 1.524, bone, 0, true)
  hull.box(0.367, 0, 0.331, 0.334, 0.723, 0.147, vermilion)
  for (const [z, r, d, paint] of [
    [0.764, 0.404, 0.364, black],
    [0.98, 0.362, 0.126, steel],
    [1.081, 0.308, 0.141, graphite],
    [1.48, 0.31, 0.18, black],
    [1.574, 0.28, 0.052, steel],
  ]) {
    hull.part(new T.CylinderGeometry(r, r, d, 12), paint, 0, 0, z, [Math.PI / 2, 0, 0])
  }
  for (let j = 0; j < 6; j++) {
    const angle = (j * tau) / 6
    const bx = 0.168 * Math.sin(angle),
      by = 0.168 * Math.cos(angle)
    hull.part(new T.CylinderGeometry(0.081, 0.081, 0.633, 8), graphite, bx, by, 1.36, [Math.PI / 2, 0, 0])
    lit.part(new T.CircleGeometry(0.049, 8), plasma, bx, by, 1.685)
  }
  // Twin rotary cannons unfold from the nacelles on the outbound stroke.
  hull.part(new T.CylinderGeometry(0.324, 0.324, 0.21, 16), steel, 0.484, 0, -0.208, [0, 0, Math.PI / 2])
  hull.part(new T.CylinderGeometry(0.183, 0.183, 0.237, 12), black, 0.484, 0, -0.208, [0, 0, Math.PI / 2])
  for (let i = -1; i <= 1; i++) hull.box(0.337, i * 0.093, 0.799, 0.143, 0.045, 0.117, black)
  // Forked magnetic rails unfold below each muzzle, tracking the shock pulse.
  hull.box(0.33, -0.46, 0, 0.27, 0.39, 1.19, steel, 0, true)
  hull.box(0.33, -0.44, 0.46, 0.295, 0.33, 0.28, vermilion)
  const gun = moving(hull, lit)
  const blade = new Batch(),
    edge = new Batch()
  blade.box(0, -0.523, 0, 0.261, 1.153, 0.71, graphite, 0, true)
  blade.box(-0.09, -0.51, 0.29, 0.292, 1.039, 0.34, bone, -0.06, true)
  blade.box(-0.101, -0.418, 0.293, 0.333, 0.151, 0.354, vermilion, -0.06)
  blade.beam([0.022, -0.69, 0.08], [-0.35, -1.48, 0.68], 0.198, 0.241, steel)
  edge.beam([-0.102, -0.745, 0.139], [-0.42, -1.46, 0.68], 0.059, 0.257, plasma)
  blade.box(0.082, -0.52, 0.164, 0.126, 1.11, 0.548, steel, -0.035)
  blade.beam([0.11, -0.691, 0.253], [-0.279, -1.57, 0.72], 0.114, 0.229, graphite)
  for (let i = 0; i < 3; i++) blade.box(-0.111, -0.634 - 0.087 * i, 0.469, 0.119, 0.043, 0.048, black)
  const claw = moving(blade, edge, gun)
  claw.position.set(0.33, -0.46, -0.06)
  const visor = new T.Group()
  const barrel = new T.Group()
  mount.add(visor)
  gun.add(barrel)
  fit('Visor', visor)
  fit('Launcher', launch, ...launch.children)
  const feed = magazine(launch, side, fit)
  fit('Carriage', carriage, ...carriage.children)
  fit('Boom', boom, ...boom.children)
  fit('Cannon', gun, gun.children[0], gun.children[1])
  fit('Barrel', barrel)
  fit('Claw', claw, ...claw.children)
  const { joint, fan } = turbine(fit)
  mount.add(joint)
  const tip = new T.Vector3(1.69, 0, 0)
  return (m: Mission, opening: number, spin: number, turn: number, charge: number, reduced: boolean) => {
    const { time: t, collapseAge: age, waveCharge: wave } = m
    const smooth = T.MathUtils.smoothstep
    const unlock = smooth(age, 0.06, 0.53)
    const swing = smooth(age, 0.36, 1.19)
    const down = smooth(age, 0.88, 1.42)
    const brace = smooth(age, 1.06, 1.54)
    const slam = smooth(age, 1.65, 1.87) - smooth(age, 2, 2.8)
    launch.visible = opening > 0
    if (launch.visible) {
      const recoil = feed(m, reduced)
      const rack = launcherPose(opening, unlock, recoil)
      launch.position.set(rack.x, rack.y, rack.z)
      launch.rotation.set(rack.pitch, 0, rack.bank)
    }
    // The port engine fails first. The hinge drops with the blast and
    // rebounds against the limit stop as the rotor coasts to a halt.
    const failed = (m.wreck?.age ?? 0) - (side < 0 ? 0.18 : 0.53)
    const drag = smooth(failed, 0, 0.48)
    const sag = smooth(failed, 0, 0.25) - 0.24 * smooth(failed, 0.25, 0.48)
    const motion = Math.sin(t * 3.23 + side) * 0.048 * brace * (1 - drag)
    const sweep = 0.22 + 0.51 * unlock + motion - 0.42 * sag
    carriage.rotation.z = sweep
    carriage.scale.x = 0.842 + 0.463 * unlock
    joint.position.copy(carriage.position)
    joint.position.x += 1.785 * carriage.scale.x * Math.cos(sweep)
    joint.position.y += 1.785 * carriage.scale.x * Math.sin(sweep)
    joint.rotation.set(
      0.298 + 0.092 * Math.sin(t * 2.4 + side) + 0.123 * charge + turn * 1.27,
      -turn * 0.092,
      0.315 - turn * 0.32,
    )
    // Integrate a cubic fall in angular speed. Frame rate does not
    // change the distance travelled after the motor loses power.
    const u = T.MathUtils.clamp(failed / 0.48, 0, 1)
    const angle = spin - 26 * (Math.max(0, failed) - 0.48 * (u - u ** 3 + u ** 4 * 0.5))
    fan.rotation.y = angle
    barrel.rotation.z = angle * 0.76 + charge * 1.62
    // The brow hinges lift to vent the overheated induction coils.
    const lift = 0.16 * opening + 0.43 * swing + 0.13 * wave
    visor.position.set(lift * 0.54, lift * 0.2, -lift * 0.43)
    visor.rotation.z = lift * 0.3

    // Fold the lowest tips back as the carrier dives to skim the road.
    const tuck = m.boss ? (1 - smooth(m.boss.y, 3.2, 3.95)) * brace : 0
    boom.rotation.set(
      0,
      1.393 * (1 - swing) - motion,
      -0.625 + 0.9 * swing - 0.876 * down - 0.08 * slam + wave * 0.31 + motion + 0.22 * tuck,
      'ZYX',
    )
    gun.position.copy(tip).applyQuaternion(boom.quaternion).add(boom.position)
    gun.position.z += 1.63 - 1.36 * swing
    gun.rotation.set(
      0.12 * down + 0.38 * slam + wave * 0.284 - motion + drag * 0.42,
      -0.137 * down - 0.072 * charge,
      -0.57 * brace - 0.23 * wave,
    )
    claw.rotation.x = 1.57 * (1 - brace) - 0.14 * wave + 0.14 * charge
  }
}

function turbine(fit: Fit) {
  const cowl = new Batch(),
    vents = new Batch(),
    blades = new Batch()
  cowl.part(new T.CylinderGeometry(1.043, 1.135, 0.56, 32, 1, true), graphite, 0, 0, 0)
  cowl.part(new T.CylinderGeometry(1.117, 1.163, 0.244, 32, 1, true), bone, 0, -0.038, 0)
  cowl.part(new T.CylinderGeometry(0.878, 0.854, 0.571, 32, 1, true), black, 0, 0, 0)
  for (const side of [-1, 1]) {
    cowl.part(new T.RingGeometry(0.858, side === 1 ? 1.052 : 1.146, 32), steel, 0, 0.28 * side, 0, [
      (-side * Math.PI) / 2,
      0,
      0,
    ])
    vents.part(new T.RingGeometry(0.892, 0.924, 32), plasma, 0, 0.292 * side, 0, [(-side * Math.PI) / 2, 0, 0])
  }
  for (let j = 0; j < 12; j++) {
    const a = (j * tau) / 12
    cowl.part(new T.BoxGeometry(0.14, 0.481, 0.164), graphite, Math.sin(a) * 1.092, 0.025, Math.cos(a) * 1.092, [
      0,
      a,
      0,
    ])
    vents.part(new T.BoxGeometry(0.099, 0.098, 0.027), plasma, Math.sin(a) * 1.182, 0.007, Math.cos(a) * 1.182, [
      0,
      a,
      0,
    ])
    blades.part(
      new T.BoxGeometry(0.166, 0.071, 0.713),
      j % 2 ? silver : steel,
      Math.sin(a) * 0.477,
      0.002,
      Math.cos(a) * 0.477,
      [0, a, 0.482],
    )
  }
  cowl.part(new T.CylinderGeometry(0.187, 0.264, 0.912, 14), graphite, 0, 0.016, 0)
  cowl.part(new T.CylinderGeometry(0.13, 0.183, 0.107, 14), silver, 0, 0.489, 0)
  vents.part(new T.CylinderGeometry(0.273, 0.21, 0.086, 16), plasma, 0, -0.368, 0)
  cowl.box(0, -0.201, 0, 1.762, 0.133, 0.095, black)
  cowl.box(0, -0.201, 0, 0.095, 0.133, 1.762, black)
  const joint = new T.Group()
  const shell = cowl.mesh(finish())
  shell.material.side = T.DoubleSide
  const fan = new T.Group()
  fan.add(blades.mesh(finish()))
  joint.add(shell, vents.mesh(lamps(2.4)))
  fit('Turbine', joint, ...joint.children)
  fit('Rotor', fan, ...fan.children)
  joint.add(fan)
  return { joint, fan }
}

// The last armour layer deploys after the bridge cuts. Both doors share
// geometry, including the two halves of the illuminated climb markings.
function shutters(frame: T.Group, metal: T.MeshPhongMaterial, fit: Fit) {
  const door = new Batch(),
    marks = new Batch()
  door.box(0.49, 0, 0, 0.978, 1.94, 0.227, graphite, 0, true)
  door.box(0.381, 0, 0.134, 0.745, 1.417, 0.105, black, 0, true)
  door.box(0.842, 0, 0.085, 0.217, 1.777, 0.244, silver, 0, true)
  for (const side of [-1, 1]) {
    door.box(0.379, 0.758 * side, 0.147, 0.723, 0.239, 0.138, bone, -side * 0.201, true)
    door.box(0.84, 0.46 * side, 0.205, 0.194, 0.195, 0.041, vermilion)
    door.part(new T.CircleGeometry(0.049, 6), black, 0.84, 0.68 * side, 0.211)
    marks.box(0.324, 0.206 * side, 0.206, 0.722, 0.128, 0.023, caution, -0.52)
  }
  const right = new T.Group()
  const signal = marks.mesh(lamps())
  right.add(door.mesh(metal), signal)
  const left = right.clone()
  left.scale.x = -1
  frame.add(right, left)
  fit('Shutter', left, left.children[0])
  fit('Shutter', right, right.children[0])
  let slide = 1
  return (m: Mission, dt: number, exposed: boolean) => {
    const t = m.collapseAge
    left.visible = right.visible = t >= 2.99
    if (!right.visible) return
    const deploy = T.MathUtils.smoothstep(t, 2.99, 3.17)
    if (m.transforming) slide = 1 - T.MathUtils.smoothstep(t, 3.14, 3.4)
    else slide = T.MathUtils.clamp(slide + (exposed || m.wreck ? 1 : -1) * dt * 8, 0, 1)
    right.position.set(1.09 * slide, 0, 0.3 + 1.27 * deploy)
    left.position.set(-right.position.x, 0, right.position.z)
    signal.material.color.setScalar(m.boss && m.power >= 2 && !exposed ? 1.5 + 1.4 * Math.sin(m.time * 5) ** 2 : 0)
  }
}

// Twelve leaves protect the optic during the short blackout. Rotate
// about the outer drive pins and withdraw behind the existing bezel.
function diaphragm(frame: T.Group, fit: Fit) {
  const shape = new T.Shape()
  shape.moveTo(-0.84, 0)
  shape.lineTo(0.03, -0.24)
  shape.lineTo(0.03, 0.24)
  shape.closePath()
  const blades = new T.InstancedMesh(
    new T.ShapeGeometry(shape),
    new T.MeshPhongMaterial({ color: 0x455265, specular: 0x9fa6a3 }),
    12,
  )
  blades.instanceMatrix.setUsage(T.DynamicDrawUsage)
  blades.frustumCulled = false
  blades.name = 'Warden diaphragm'
  frame.add(blades)
  fit('Iris', frame, blades)
  const matrix = new T.Matrix4()
  return (age: number, fall: number) => {
    const smooth = T.MathUtils.smoothstep
    // On power loss the leaves jam part way across the cooling core.
    const closure = fall > 0
      ? 0.72 * smooth(fall, 0.08, 0.48)
      : smooth(age, 0.154, 0.514) * (1 - smooth(age, 0.67, 1.025))
    blades.visible = closure > 0
    if (!blades.visible) return
    const rotate = (1 - closure) * 1.39
    const seat = 1.437 - 0.19 * (1 - smooth(closure, 0, 0.29))
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12
      matrix.makeRotationZ(a + rotate)
      matrix.setPosition(0.886 * Math.cos(a), 0.886 * Math.sin(a), seat)
      blades.setMatrixAt(i, matrix)
    }
    blades.instanceMatrix.needsUpdate = true
  }
}

function energy() {
  // Concentric plasma channels accelerate as the emitter charges.
  const shift = { value: 0 }
  const reset = { value: 0 }
  const pulse = { value: 0 }
  const charge = { value: 0 }
  const breach = { value: false }
  const relays = { value: new T.Vector2() }
  const sear = { value: new T.Vector4(0, 0, 0, 0) }
  const contacts = { value: Array.from({ length: 4 }, () => new T.Vector4(0, 0, 0, -1)) }
  const extent = { value: new T.Vector3() }
  const gain = { value: 1 }
  const eye = new T.Mesh(
    new T.CircleGeometry(0.85, 56),
    new T.ShaderMaterial({
      uniforms: { t: { value: 0 }, shift, reset, wave: pulse, charge, breach, relays, sear },
      vertexShader: `varying vec2 v;
    void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
      varying vec2 v;uniform float t,charge,wave,shift,reset;uniform bool breach;
      uniform vec4 sear;
      uniform vec2 relays;
      void main(){
        float r=length(v),a=atan(v.y,v.x);
        float shutter=sin(a*34.+t*3.+r*2.5)*.5+.5;
        float iris=exp(-abs(r-.819)*39.)*shutter+exp(-abs(r-.583)*72.);
        float core=exp(-r*r*(18.-charge*9.));
        float volts=pow(.5+.5*cos(a*11.+t*4.-r*23.),4.);
        // Concentric vanes bracket the hot spot, leaving a dark glass
        // shoulder so the charge reads in silhouette against sunrise.
        float blade=fract(a*1.91+sin(t*.83)*.08+r*.52);
        float aperture=.5+.38*blade-.39*smoothstep(.92,1.,blade);
        float track=step(.52,fract(a*7.64+t*.067)) * exp(-abs(r-.92)*91.);
        vec3 c=vec3(.13,.003,.001)+vec3(1.,.062,.009)*(iris+.73*volts+1.69*core);
        c*=mix(1.,aperture,smoothstep(.21,.51,r));
        c+=vec3(1.,.146,.022)*(track+exp(-abs(r-.347)*71.)*.86);
        c+=vec3(1.,.37,.058)*(2.4*core+charge*volts);
        c+=vec3(1.,.95,.784)*pow(core,2.35)*4.;
        // The hot turbine winds down to a slit, then re-ignites as a segmented aperture.
        float ridges=pow(max(0.,cos(18.*a-r*5.)),9.);
        float ring=exp(-abs(r-.72)*28.)*(.84+.16*shutter);
        float pupil=exp(-length(v*vec2(4.4,1.2))*3.4);
        vec3 mode=vec3(.012,.002,.002)+vec3(1.,.016,.002)*(ring+.27*ridges+.59*iris);
        mode+=vec3(1.,.52,.1)*(5.8*pupil+.12*volts+charge*volts);
        c=mix(c,mode,shift*(1.-.5*charge));
        c=mix(c,c.bgr*vec3(.3,2.,1.)+vec3(.24,.85,1.)*core,wave);
        if(breach){
          float arc=step(.26,abs(sin(a*2.)))*exp(-abs(r-.74)*23.);
          float heat=exp(-r*r*5.)*(3.8+.73*sin(t*9.));
          c=vec3(.23,.022,.003)*volts+vec3(1.,.38,.04)*(heat+2.6*arc+.45*iris);
          c+=vec3(1.,.96,.82)*smoothstep(1.2,3.,heat)*3.2;
        }
        // A ceramic iris closes over the hot optic while either relay
        // powers the shield. Each half-circuit lights independently.
        if(max(relays.x,relays.y)>.5){
          float live=v.x<0.?relays.x:relays.y;
          float width=max(.003,fwidth(r));
          float sector=fract(1.9098593*a+.196*r+.072*r*r);
          float lip=exp(-sector*11.);
          float seam=1.-smoothstep(.018,.057,min(sector,1.-sector));
          float facet=.46+.31*cos(a+1.14)+.23*cos(a*3.-2.);
          vec3 metal=vec3(.028,.054,.079)*(1.08+facet-.82*sector);
          metal*=1.-.87*seam;
          metal+=vec3(.11,.16,.22)*lip*(.1+facet);
          float stop=1.-smoothstep(.13,.16+width,r);
          metal*=1.-.91*stop;
          float border=exp(-abs(r-.18)*82.)+.58*exp(-abs(r-.94)*84.);
          float led=1.-smoothstep(.04,.05+width,abs(r-.754));
          led*=smoothstep(.047,.094,abs(v.x));
          float latch=(1.-smoothstep(.02,.03+width,abs(v.y)))*(1.-smoothstep(.34,.4,abs(v.x)));
          vec3 coolant=vec3(.025,.69,1.23);
          c=metal+vec3(.11,.2,.29)*border;
          c+=coolant*(led*(.013+live*(1.46+charge*.83))+.77*latch);
          c+=coolant*live*exp(-abs(r-.754)*12.)*.18;
          c+=coolant*wave*wave*(.26+1.46*exp(-abs(r-fract(t*1.6))*18.));
        }else if(!breach && shift<.01){
          // Keep a shadowed annulus around the incandescent pupil. The
          // gap stays readable even against the bridge's sodium light.
          float socket=smoothstep(.34,.47,r)*(1.-smoothstep(.69,.72,r));
          c*=1.-socket*.77;
          float ticks=smoothstep(.08,.18,abs(sin(a*4.)));
          c+=mix(vec3(2.12,.42,.043),vec3(.05,.79,1.32),wave)*ticks*
            (1.-smoothstep(.023,.043+fwidth(r),abs(r-.724)));
        }
        float edge=pow(r,9.);
        float gloss=pow(max(0.,dot(normalize(vec3(v,1.1-r)),normalize(vec3(-.52,.69,.55)))),31.);
        c+=vec3(.65,.76,.88)*gloss*.52+vec3(.29,.08,.024)*edge;
        vec2 scar=v-sear.xy;
        float radial=length(scar);
        float shock=exp(-abs(radial-sear.z)*16.)*sear.w;
        c*=1.-.83*sear.w*(1.-smoothstep(.05,.54,radial));
        c+=vec3(1.,.74,.38)*(2.6*shock+.82*sear.w*exp(-radial*11.));
        c *= 1.-.967*reset;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  eye.position.z = 1.405
  const field = new T.Mesh(
    new T.SphereGeometry(1, 64, 40),
    new T.ShaderMaterial({
      uniforms: { t: { value: 0 }, contacts, extent, gain, intensity: { value: 1 } },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `varying vec3 localPos;varying float fresnel;
      void main(){
        localPos=position;
        vec4 p=modelViewMatrix*vec4(position,1.);
        fresnel=1.-max(0.,dot(normalize(normalMatrix*normal),normalize(-p.xyz)));
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `
      varying vec3 localPos;varying float fresnel;uniform float t,intensity,gain;
      uniform vec3 extent;
      uniform vec4 contacts[4];
      void main(){
        vec2 coord=vec2(atan(localPos.x,localPos.z),asin(clamp(localPos.y,-1.,1.))*.77)*8.;
        vec2 cell=vec2(1.,1.73205);
        vec2 a=mod(coord,cell)-cell*.5,b=mod(coord-cell*.5,cell)-cell*.5;
        vec2 id=abs(dot(a,a)<dot(b,b)?a:b);
        float edge=smoothstep(.439,.496,max(id.x,dot(id,vec2(.5,.866))));
        float sweep=pow(max(.0,cos(localPos.y*5.-t*2.1)),14.);
        float rim=pow(fresnel,2.1);
        float factor=.019+rim*.54+(.079+.38*rim+.24*sweep)*edge+.23*sweep*rim;
        vec3 tint=vec3(.094,.704,1.)*intensity*factor;
        // Wavefronts spread in metres, even on the longer post-collapse shell.
        vec3 at=extent*localPos;
        for(int i=0;i<4;++i){
          float age=contacts[i].w;
          if(age<0.) continue;
          float d=distance(at,contacts[i].xyz);
          float wave=age*(8.7-4.7*age);
          float front=exp(-abs(d-wave)*10.);
          float echo=exp(-abs(d-wave*.63)*15.);
          float cells=edge*(1.-smoothstep(.0,1.55,abs(d-wave)));
          float core=exp(-d*d*6.5-14.*age);
          tint+=gain*(1.-smoothstep(.0,.58,age))*
            (vec3(.21,.81,1.32)*(1.16*front+.51*echo+.76*cells)+vec3(2.4,3.,3.2)*core);
        }
        gl_FragColor=vec4(tint,1.);
      }`,
    }),
  )
  const glow = new T.Mesh(
    new T.PlaneGeometry(7, 5.2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { shift, reset, wave: pulse, charge, relays },
      vertexShader: `varying vec2 uvLight;
      void main(){uvLight=uv*2.-1.;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy;gl_Position=projectionMatrix*p;}`,
      fragmentShader: `
      varying vec2 uvLight;uniform float charge,wave,shift,reset;uniform vec2 relays;
      void main(){
        float spike=exp(-abs(uvLight.y)*128.-abs(uvLight.x)*3.);
        float halo=exp(-length(uvLight)*6.9);
        vec3 color = mix(vec3(1.,.097+charge*.31,.014),vec3(.049,.78,1.),wave);
        float locked=max(relays.x,relays.y);
        color=mix(color,vec3(.035,.56,1.),locked);
        float strength=mix(1.09-.47*shift+charge*2.15,.075+charge*.42+wave*.57,locked);
        float glare=(.67*halo+.64*spike)*strength;
        gl_FragColor=vec4(color,glare*(1.-reset));
      }`,
    }),
  )
  glow.position.z = 1.942
  function damage(m: Mission, reduced: boolean) {
    field.scale.copy(fieldRadii(m.bossPhase))
    extent.value.copy(field.scale)
    gain.value = reduced ? 0.29 : 1
    sear.value.w = 0
    let i = 0
    for (let j = m.wardenHits.length - 1; j >= 0; j--) {
      const { time, local, kind } = m.wardenHits[j]
      const age = m.time - time
      if (age > 0.58) break
      if (kind === 'shield' && i < contacts.value.length) {
        contacts.value[i++].set(local.x, local.y, local.z, age)
      } else if (kind === 'core' && age < 0.25 && sear.value.w === 0) {
        sear.value.set(local.x / 0.85, local.y / 0.85, age * 6, (1 - 4 * age) * gain.value)
      }
    }
    while (i < contacts.value.length) contacts.value[i++].w = -1
  }
  return { eye, field, glow, shift, reset, pulse, charge, breach, relays, damage }
}

export function createCarrier(scene: T.Scene, probe: T.Texture | null) {
  const body = new Batch(),
    lights = new Batch()
  armor(body, lights)
  const shell = body.mesh(finish())
  const lampsMesh = lights.mesh(lamps(2.3))
  const rig = new T.Group(),
    frame = new T.Group()
  const { field, eye, glow, shift, reset, pulse, charge, breach, relays, damage } = energy()
  frame.add(shell, lampsMesh, eye, glow)
  const { fit, ready, update: heatArmor } = warden(scene, probe, lampsMesh.material)
  fit('Hull', frame, shell, lampsMesh)
  const iris = diaphragm(frame, fit)
  const doors = shutters(frame, shell.material, fit)
  rig.add(frame, field)
  scene.add(rig)
  const rupture = turbineFailures(scene, probe, fit)
  const arms = [-1, 1].map((side) => hardpoint(frame, shell.material, lampsMesh.material, side, rupture.mount))
  const emitter = new T.PointLight(0xff5228, 1, 8)
  emitter.position.set(0, 0, 2.08)
  frame.add(emitter)
  const cyan = new T.Color(0x34dbff)
  let spin = 0
  function update(m: Mission, dt: number, camera: T.PerspectiveCamera, reducedFlashes = false) {
    const foe = m.boss ?? m.wreck?.body
    rig.visible = !!foe
    if (!foe) {
      rupture.hide()
      return
    }
    rig.position.copy(foe)
    rig.rotation.y = foe.yaw
    const fall = m.wreck?.age ?? 0
    const pose = carrierPose(m.time, m.bossPhase, foe.damage)
    frame.rotation.z = pose.bank - 0.52 * fall
    // Missiles kick only the rail they left. Reserve the full-body
    // recoil for the forward cannons and the short bridge cuts.
    frame.position.z = m.missiles.length ? 0 : -foe.flash * 0.146
    // Damaged engines overspeed, and the cooling fins glow between shots.
    const phase = m.bossPhase / 2
    const unstable = phase * (reducedFlashes ? 0.46 : 0.42 + 0.58 * Math.sin(m.time * 9) ** 2)
    // Wrap at the common period of the fan and 19:25 barrel gear.
    spin = (spin + dt * (19 + phase * 7)) % (tau * 25)
    const age = m.collapseAge
    const wave = m.waveCharge
    const fold = T.MathUtils.smoothstep
    // Gate the light directly from the hit test, even while the doors move.
    breach.value = m.bossPhase === 2 && !!m.boss && m.coreExposed
    // During the transformation the exposed turbine must stay visible
    // for the scripted beam cuts, even as the second relay comes back.
    const locked = !!m.boss && m.power < 2 && (age < 0 || age > 3.4)
    relays.value.set(Number(locked && m.pylonOnline(0)), Number(locked && m.pylonOnline(1)))
    iris(age, fall)
    doors(m, dt, breach.value)
    glow.visible = eye.visible = age < 3.4 || breach.value || !!m.wreck
    shift.value = fold(age, 0.43, 1.15)
    reset.value = fold(age, 0.11, 0.55) - fold(age, 0.71, 1.03) + (breach.value ? 0 : fold(age, 3.14, 3.4))
    const blackout = fold(fall, 0.03, 0.74)
    if (m.wreck) reset.value = blackout
    pulse.value = breach.value ? 0 : fold(wave, 0, 0.48)
    const turn = fold(age, 0.24, 1.08)
    // Deployment is tied to the threshold crossing, even on skipped frames.
    const progress = !m.bossPhase ? 0 : m.bossPhase === 2 ? 1 : fold(m.time - m.breachAt, 0, 0.303)
    for (const arm of arms) arm(m, progress, spin, turn, foe.charge, reducedFlashes)
    // Damage stops ticking when the simulation hands the wreck off to
    // gravity. Decay the hit flash separately so details do not wash out.
    const heat = reducedFlashes
      ? 0.5 * foe.charge ** 2 + 0.18 * unstable
      : m.wreck
        ? 0.74 * (1 - blackout)
        : foe.charge ** 2 + foe.flash * 0.8 + 0.17 * unstable
    const hit = foe.damage ** 2 * (reducedFlashes ? 0.08 : 0.36) * (1 - fold(fall, 0, 0.114))
    heatArmor(phase, (heat + unstable) * (1 - blackout), hit)
    lampsMesh.material.color.setRGB(2.3 + unstable * 5, 2.3 + heat * 8, 2.3).multiplyScalar(1 - 0.97 * blackout)
    frame.rotation.x = pose.pitch + 0.62 * fall
    rupture.update(m, reducedFlashes)
    emitter.intensity = glow.visible ? (1.27 + heat * 6.34 + wave * 8) * (1 - reset.value) : 0
    if (locked) emitter.intensity *= 0.49
    emitter.color.setHex(0xff5228).lerp(cyan, locked ? 1 : wave)
    shell.material.emissive.setRGB(
      0.009 + hit * 0.76 + unstable * 0.082,
      0.012 + hit * 0.173,
      0.019 + 0.04 * hit,
    )
    eye.material.uniforms.t.value = m.time
    charge.value = Math.max(heat, wave * 0.95, (reducedFlashes ? 0.2 : 1.48) * Math.max(0, 1 - Math.abs(age - 1.023) * 6))
    damage(m, reducedFlashes)
    field.visible = locked && camera.position.distanceTo(rig.position) > 2.81
    field.material.uniforms.t.value = m.time
    const strength = m.rebootPylon >= 0 ? 0.69 + Math.sin(m.time * 5) * 0.16 : m.power === 0 ? 0.8 : 0.54
    field.material.uniforms.intensity.value = age < 0 ? strength : strength * fold(age, 3.4, 4.16)
  }
  return { ready: Promise.all([ready, rupture.ready]), update }
}
