import * as T from 'three'
import { muzzleLength, type Gun, type GunParts } from './mission'
import { model } from './asset'
import { batch, texture } from './weapon-mesh'

const black = 0x101318,
  carbon = 0x25292a,
  alloy = 0x53585a,
  steel = 0x878982,
  amber = 0xff9238

type Surface = GunParts['finish']
type Barrel = GunParts['muzzle']
type Magazine = GunParts['magazine']
type Parts = ReturnType<typeof batch>

// Resolve every mount before touching the rig. If a download fails or an
// asset has the wrong socket names, both halves keep their local geometry.
export function gunShell(owner: T.Group, file: 'ar08' | 'pistol', mounts: [string, T.Group, T.Object3D | undefined][]) {
  let finish: Surface = 'graphite'
  const enamel = new Set<T.MeshStandardMaterial>()
  function apply() {
    for (const layer of enamel)
      layer.color.setHex(finish === 'sand' ? 0xb79673 : finish === 'arctic' ? 0xa6bdc8 : 0x575f61)
  }
  const ready = model(owner, file, (root) => {
    const parts = mounts.map(([name, parent, proxy]) => {
      const shell = root.getObjectByName(name)
      if (!shell) throw Error('Missing gun part ' + name)
      return { shell, parent, proxy }
    })
    root.traverse((o) => {
      if (o instanceof T.Mesh && o.material.name === 'AR08_Coating') enamel.add(o.material)
    })
    apply()
    for (const { shell, parent, proxy } of parts) {
      parent.add(shell)
      if (proxy) proxy.visible = false
    }
  })
  function respray(next: Surface) {
    if (finish === next) return
    finish = next
    apply()
  }
  return { ready, respray }
}

// Respray just the receiver panels and broad machined surfaces. Vertex wear,
// recessed screws, amber indexes and the black rubber grip keep their finish.
export function coating(...meshes: T.Mesh[]) {
  const surfaces = meshes.map(({ geometry }) => {
    const colors = geometry.getAttribute('color') as T.BufferAttribute
    const original = new Float32Array(colors.array)
    return { colors, original }
  })
  let last: Surface = 'graphite'
  return (next: Surface) => {
    if (next === last) return
    last = next
    const paint = new T.Color(next === 'sand' ? 0xd0a16b : 0xc5d9e1)
    for (const { colors, original } of surfaces) {
      colors.array.set(original)
      if (next !== 'graphite') {
        for (let i = 0; i < colors.count; i++) {
          const k = i * 3
          const r = original[k],
            g = original[k + 1],
            b = original[k + 2]
          if (g < 0.015 || g > 0.28 || r > g * 1.48 || g > b * 1.72) continue
          const value = 0.44 + 1.95 * g
          colors.setXYZ(i, value * paint.r, value * paint.g, value * paint.b)
        }
      }
      colors.needsUpdate = true
    }
  }
}

export const reflexHeight = { rifle: -21, pistol: 12.5 }

// The rifle and slide share a reflex sight in two sizes. The illuminated dot
// sits on the optical axis. Its glass remains transparent with no zoom pass.
export function createReflex(parent: T.Group, metal: T.Material, gun: Gun, preview?: GunParts) {
  if (preview?.optic === 'standard') return () => {}
  const pistol = gun === 'pistol'
  const root = new T.Group()
  const b = batch()
  const { box, cylinder } = b
  const w = 30
  box(black, 0, -26, 0, 65, 10, 57, 2)
  box(carbon, 0, -31, 0, 61, 6, 56, 1)
  if (!pistol) {
    box(carbon, 0, -39, -6, 39, 12, 63, 2)
    box(black, 0, -46, -6, 53, 9, 79, 2)
    for (const side of [-1, 1]) {
      box(alloy, side * 22, -51, -6, 7, 7, 72, 0.8)
      for (const z of [-31, 14]) {
        cylinder(steel, side * 27, -47, z, 5, 6, 'x', 6)
        cylinder(black, side * 30.5, -47, z, 2.7, 0.9, 'x', 6)
      }
    }
  }
  box(carbon, 0, -22, 7, 60, 8, 45, 2)
  box(black, 0, -19, 17, 39, 7, 19, 1.5)
  box(alloy, 0, -15.7, 24, 27, 2, 5, 0.5)
  box(amber, 0, -15.3, 24, 6, 2, 5)
  box(carbon, 0, 23, -12, 48, 6, 24, 1.3)
  box(black, 0, 20, -12, 46, 2, 22, 0.4)
  box(alloy, 0, 26, -12, 36, 1, 16, 0.4)
  for (const side of [-1, 1]) {
    const x = side * w
    box(carbon, x, -6, -12, 6, 40, 24, 1.2)
    box(black, x - side * 3, -6, -12, 2, 40, 22, 0.5)
    box(carbon, side * 26, 18, -12, 6, 15, 24, 1, 0, 0, side * 0.679)
    box(black, side * 23, 16, -12, 2, 14, 22, 0.4, 0, 0, side * 0.679)
    box(alloy, side * 32, -4, -12, 2.5, 23, 17, 0.8)
    box(black, side * 33, -4, -12, 2, 18, 12, 0.5)
    for (let i = 0; i < 3; i++) box(amber, side * 34, -9 + i * 5, -12, 1, 2, 9, 0, -0.55)
    cylinder(steel, side * 25, -21, 29, 3.5, 3, 'z', 14)
    cylinder(black, side * 25, -21, 31, 2, 1, 'z', 6)
    for (let i = 0; i < 5; i++) box(i === 4 ? amber : alloy, side * (3 + i * 3), -26, 29, 0.9, 4, 1)
  }
  cylinder(black, -33, -21, 6, 12, 8, 'x')
  cylinder(alloy, -38, -21, 6, 9, 3, 'x')
  cylinder(carbon, -40, -21, 6, 7, 2, 'x')
  box(steel, -41, -21, 6, 1, 2, 10, 0.3, -0.6)
  const paint = coating(b.build(root, metal))
  const map = texture(256, (c) => {
    const g = c.createLinearGradient(54, 0, 183, 256)
    g.addColorStop(0, '#ff9955bf')
    g.addColorStop(0.2, '#e8c8883c')
    g.addColorStop(0.45, '#6ddfff0e')
    g.addColorStop(0.77, '#33aacc30')
    g.addColorStop(1, '#3b95b4bc')
    c.fillStyle = g
    c.fillRect(0, 0, 256, 256)
  })
  const shape = new T.Shape()
  shape.moveTo(-28, -22)
  shape.lineTo(-28, 13)
  shape.lineTo(-21, 21)
  shape.lineTo(21, 21)
  shape.lineTo(28, 13)
  shape.lineTo(28, -22)
  const pane = new T.Mesh(
    new T.ShapeGeometry(shape),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: T.DoubleSide }),
  )
  const uv = pane.geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 56 + 0.5, uv.getY(i) / 43 + 0.5)
  pane.position.z = -9
  pane.rotation.x = -0.115
  root.add(pane)
  if (pistol) root.scale.setScalar(0.55)
  root.position.set(0, reflexHeight[gun], pistol ? -44 : -55)
  parent.add(root)
  const dot = preview ? undefined : reticle(root, pistol)
  return (parts: GunParts, aim: number) => {
    root.visible = parts.optic === 'reflex'
    if (!root.visible) return
    paint(parts.finish)
    if (dot) {
      dot.visible = aim > 0.28
      dot.material.opacity = T.MathUtils.smoothstep(aim, 0.28, 0.9)
    }
  }
}

function reticle(root: T.Group, pistol: boolean) {
  const dotMap = texture(256, (c) => {
    c.translate(128, 128)
    c.lineWidth = 7
    c.strokeStyle = '#ff3627'
    c.shadowColor = '#ff0000'
    c.shadowBlur = 10
    for (let i = 0; i < 4; i++) {
      c.beginPath()
      c.arc(0, 0, 68, 0.3, Math.PI / 2 - 0.3)
      c.stroke()
      c.rotate(Math.PI / 2)
    }
    c.beginPath()
    c.arc(0, 0, 16, 0, 2 * Math.PI)
    c.fillStyle = '#ff3015'
    c.fill()
    c.beginPath()
    c.arc(0, 0, 6, 0, 2 * Math.PI)
    c.fillStyle = '#fff5da'
    c.fill()
  })
  const size = pistol ? 30 : 16
  const dot = new T.Mesh(
    new T.PlaneGeometry(size, size),
    new T.MeshBasicMaterial({ map: dotMap, transparent: true, depthWrite: false }),
  )
  dot.renderOrder = 3
  dot.position.z = -7
  root.add(dot)
  return dot
}

function barrel(p: Parts, gun: Gun, choice: Barrel) {
  const { box, cylinder } = p
  const rifle = gun === 'rifle'
  const y = rifle ? -100 : -23
  const start = rifle ? 499 : 212
  const tip = muzzleLength[gun][choice]
  const radius = rifle ? 24 : 15
  if (choice === 'standard') {
    if (rifle) {
      cylinder(0x333739, 0, y, -563, 24, 128, 'z', 32)
      cylinder(0x907c60, 0, y, -502, 25, 15)
      for (let i = 0; i < 6; i++) cylinder(black, 0, y, -523 - i * 6, 25, 3)
      cylinder(carbon, 0, y, -619, 25, 14)
    }
  } else if (choice === 'brake') {
    const length = tip - start
    const half = radius * 0.92
    cylinder(alloy, 0, y, -start - 4, radius, 10, 'z', 12)
    box(carbon, 0, y, -start - length * 0.5, 2 * half, radius * 1.75, length, 3)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const z = -start - length * (0.29 + i * 0.24)
        box(steel, side * half, y, z, 1.5, radius * 1.36, length * 0.158, 0.5, -0.29)
        box(black, side * (half + 0.6), y, z, 1.5, radius * 1.32, length * 0.139, 0.45, -0.29)
        box(black, side * half * 0.38, y + radius * 0.88, z, half * 0.49, 1.2, length * 0.144, 0.4)
      }
    }
    cylinder(black, 0, y, -tip, radius * 0.7, 4)
  } else {
    const length = tip - start
    const r = rifle ? 29 : 16
    const z = -start - length * 0.5
    cylinder(black, 0, y, z, r - 1, length, 'z', 32)
    cylinder(alloy, 0, y, -start - 6, r, 10, 'z', 12)
    cylinder(0xd38c3d, 0, y, -start - length * 0.125, r, 2)
    cylinder(0x404749, 0, y, z, r, length * 0.67, 'z', 32)
    for (const k of [0.07, 0.093, 0.15, 0.84, 0.92, 0.955]) cylinder(carbon, 0, y, -start - length * k, r + 0.5, 3)
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8
      box(0x282929, -r * Math.sin(a), y + r * Math.cos(a), z, r * 0.2, 1.4, length * 0.56, 0.48, 0, 0, a)
    }
  }
  const r = rifle ? 11 : 6
  cylinder(alloy, 0, y, -tip - 1, r + 2, 2.5)
  cylinder(0x040506, 0, y, -tip - 2.5, r, 1.5)
}

function floorplate(p: Parts, gun: Gun, choice: Exclude<Magazine, 'standard'>) {
  const { box, cylinder } = p
  const rifle = gun === 'rifle'
  const y = rifle ? -300 : -154,
    z = rifle ? -140 : -10
  const depth = rifle ? 84 : 56
  const width = rifle ? 46 : 39
  const angle = rifle ? 0.12 : -0.21
  if (choice === 'extended') {
    const h = rifle ? 61 : 34
    box(carbon, 0, y - h * 0.5, z - h * 0.5 * angle, width, h, depth, 5, angle)
    box(black, 0, y - h, z - h * angle, width + 3, 10, depth + 4, 2.5, angle)
    box(0xe38428, 0, y - h + 6, z - (h - 6) * angle, width + 1, 3, depth + 2, 1, angle)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const v = (i - 2) * depth * 0.155
        box(
          alloy,
          (side * width) / 2,
          y - h * 0.5 - v * angle,
          z - h * 0.5 * angle + v,
          3,
          h * 0.62,
          depth * 0.08,
          1,
          angle,
        )
      }
    }
  } else {
    box(amber, 0, y, z, width + 2, rifle ? 25 : 17, depth + 1, 3, angle)
    for (const side of [-1, 1]) {
      for (let j = -1; j <= 1; j++) box(black, side * (width * 0.5 + 1), y, z + j * 8, 2, rifle ? 15 : 11, 4, 0, -0.46)
    }
    // Flexible pull loop attached to the high-visibility floor plate.
    const path = new T.CatmullRomCurve3([
      new T.Vector3(0, y, z - depth * 0.34),
      new T.Vector3(0, y - 28, z - depth * 0.28),
      new T.Vector3(0, y - 31, z + depth * 0.2),
      new T.Vector3(0, y, z + depth * 0.34),
    ])
    p.piece(new T.TubeGeometry(path, 18, 6, 8, false), carbon, 0, 0, 0)
    cylinder(black, 0, y - 31, z, 7, depth * 0.3)
  }
}

export function accessories(gun: Gun, body: T.Group, mag: T.Group, metal: T.Material, preview?: GunParts) {
  const p = batch()
  const barrels = new Map<Barrel, T.Mesh>()
  const plates = new Map<Magazine, T.Mesh>()
  for (const choice of ['standard', 'brake', 'suppressor'] as const) {
    if (preview && preview.muzzle !== choice) continue
    barrel(p, gun, choice)
    barrels.set(choice, p.build(body, metal))
  }
  for (const choice of ['extended', 'quick'] as const) {
    if (preview && preview.magazine !== choice) continue
    floorplate(p, gun, choice)
    plates.set(choice, p.build(mag, metal))
  }
  let muzzle: Barrel | undefined, magazine: Magazine | undefined
  return (parts: GunParts) => {
    if (parts.muzzle !== muzzle) {
      muzzle = parts.muzzle
      for (const [key, mesh] of barrels) mesh.visible = key === muzzle
    }
    if (parts.magazine !== magazine) {
      magazine = parts.magazine
      for (const [key, mesh] of plates) mesh.visible = key === magazine
    }
  }
}

// Keep the well, the free-falling empty shell and the next magazine separate.
// Both magazines share meshes, including the player's fitted floor plate.
// Only the outgoing magazine is allowed to fall. A partial load is retained
// in the support hand, and the chamber stays closed.
export function magazineMotion(gun: Gun, mag: T.Group, rounds: T.Object3D) {
  const rifle = gun === 'rifle'
  const discarded = mag.clone()
  discarded.children[mag.children.indexOf(rounds)].visible = false
  discarded.visible = false
  mag.parent!.add(discarded)
  const lips = rifle ? new T.Vector3(0, -159, -122) : new T.Vector3(0, -56, -30)
  const guide = rifle ? 0.12 : -0.21
  const smooth = T.MathUtils.smoothstep
  return (r: number, empty: boolean) => {
    const dropping = empty && r > 0 && r < (rifle ? 0.36 : 0.34)
    discarded.visible = dropping
    mag.visible = !dropping
    rounds.visible = (!empty || r >= 0.34) && (!rifle || (r > 0.19 && r < 0.6))
    if (dropping) {
      // A late asset load may add the detailed shell and its floor plates
      // while this copy is already airborne. Only clone the missing pieces.
      for (let i = 0; i < mag.children.length; i++) {
        const part = mag.children[i]
        if (!discarded.children[i]) discarded.add(part.clone())
        if (part === rounds) continue
        const twin = discarded.children[i]
        twin.visible = part.visible
        if (rifle && part.visible && part instanceof T.Group && part !== rounds)
          for (let j = 0; j < part.children.length; j++) twin.children[j].visible = part.children[j].visible
      }
      const t = Math.max(0, (r - 0.115) / 0.225)
      const drop = (rifle ? 770 : 527) * t * t
      const straight = rifle ? 44 : 107
      const free = smooth(drop, straight, straight + 290)
      discarded.rotation.set(-0.32 * free, 0.14 * free, 0.42 * free)
      discarded.position.copy(lips).applyQuaternion(discarded.quaternion).negate().add(lips)
      // The weapon is canted. Gravity pulls toward positive local X.
      discarded.position.x += 0.53 * Math.max(0, drop - straight)
      discarded.position.y -= drop
      discarded.position.z -= guide * drop + free * 14
      if (rifle) {
        const loose = Math.max(0, drop - straight)
        discarded.position.x += 0.27 * loose
        discarded.position.y += 0.37 * loose
        discarded.position.z += 0.23 * loose
      }
    }

    // Withdraw along the well's axis before rotating the magazine. Bring
    // the replacement up on a different arc, index its lips, then drive home.
    if (rifle) {
      // Keep the partial magazine in hand until it clears the lower edge
      // of the frame. The dry hand goes straight to the pouch instead.
      const draw = empty ? smooth(r, 0.064, 0.284) : smooth(r, 0.184, 0.356)
      const reach = smooth(r, 0.326, 0.475)
      const index = smooth(r, 0.448, 0.533)
      const drive = smooth(r, 0.523, 0.604)
      const depth = 423 * draw - 291 * reach - 79 * index - 53 * drive
      const away = smooth(depth, 47, 326)
      const reveal = reach - index
      const side = away * (2 * smooth(r, 0.307, 0.387) - 1)
      mag.rotation.set(0.21 * away + 0.69 * reveal, 0.19 * side - 0.21 * reveal, 0.16 * side - 0.22 * reveal)
      mag.position.copy(lips).applyQuaternion(mag.quaternion).negate().add(lips)
      mag.position.x -= 85 * away + 62 * side + 54 * reveal
      mag.position.y -= depth
      mag.position.z -= depth * guide + 12 * away - 92 * reveal
      return
    }
    const travel = 264,
      straight = 107
    const out = empty ? smooth(r, 0.085, 0.304) : smooth(r, 0.19, 0.354)
    const present = smooth(r, 0.356, 0.515)
    const push = smooth(r, 0.506, 0.602)
    const distance = travel * (out - present) + straight * (present - push)
    const free = smooth(distance, straight, travel * 0.84)
    const side = free * (smooth(r, 0.308, 0.403) * 2 - 1)
    mag.rotation.set(-0.13 * free, 0.22 * side, 0.19 * side)
    mag.position.copy(lips).applyQuaternion(mag.quaternion).negate().add(lips)
    mag.position.x += free * -37 + side * -42
    mag.position.y -= distance
    mag.position.z -= guide * distance + free * 21
  }
}

// View-model motion is measured from each shot, independent of render rate.
// The action cycles ahead of the wrist and the muzzle settles last.
export function firingMotion(gun: Gun) {
  let age = 1,
    direction = 1,
    impulse = 0
  const rifle = gun === 'rifle'
  const motion = { cycle: 0, drive: 0, pitch: 0, bank: 0, trigger: 0 }
  function update(shot: boolean, dt: number, kick: number, muzzle: Barrel) {
    if (shot) {
      age = 0
      direction = -direction
      impulse = muzzle === 'brake' ? 0.78 : 1
    } else age = Math.min(1, age + dt)
    const t = age * (rifle ? 1.16 : 1)
    const recoil = impulse * Math.exp(-t * 20)
    const lift = impulse * Math.exp(-t * 14) * Math.sin(t * 36)
    motion.trigger = 1 - T.MathUtils.smoothstep(t, 0.025, 0.102)
    if (rifle) {
      // Rearward snap, unlock, then the smaller forward contact as the
      // carrier closes. The shoulder continues settling after the action.
      const close = Math.exp(-((t - 0.068) ** 2) / 0.00022) * impulse
      const echo = Math.sin(49 * t) * Math.exp(-19 * t) * impulse
      motion.drive = recoil * Math.cos(36 * t) - 0.24 * close
      motion.pitch = 0.81 * kick + 0.22 * recoil + 0.79 * lift - 0.09 * close
      motion.bank = direction * (0.014 * recoil + 0.019 * echo - 0.006 * close)
      motion.cycle = 1 - T.MathUtils.smootherstep(t, 0.012, 0.07)
    } else {
      motion.cycle = 1 - T.MathUtils.smoothstep(t, 0.014, 0.066)
      motion.drive = recoil * Math.cos(42 * t)
      motion.pitch = kick * (0.78 + 0.18 * kick) + recoil * 0.12 + lift * 0.91
      motion.bank = direction * (0.006 * recoil + 0.021 * lift)
    }
    return motion
  }
  function clear() {
    age = direction = 1
    impulse = 0
  }
  return { update, clear }
}
