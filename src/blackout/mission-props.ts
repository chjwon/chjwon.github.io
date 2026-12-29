import * as T from 'three'
import { model, stationFinish } from './asset'
import { logbook, shelter, stationLift, turnout, type Chapter, type Mission } from './mission'

// Physical controls stay legible in the emergency lighting, even with the
// player's flashlight off. All materials are owned by the world scene.
export function createMissionProps(scene: T.Scene, chapter: Chapter, probe: T.Texture | null) {
  const root = new T.Group()
  scene.add(root)
  const unit = new T.BoxGeometry()
  const paints = new Map<number, T.MeshBasicMaterial>()
  function box(parent: T.Group, x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    if (!paints.has(color)) paints.set(color, new T.MeshBasicMaterial({ color }))
    const mesh = new T.Mesh(unit, paints.get(color))
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    parent.add(mesh)
    return mesh
  }
  function sign(
    parent: T.Group,
    label: string,
    detail: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    color: string,
  ) {
    const canvas = document.createElement('canvas')
    canvas.width = 768
    canvas.height = 224
    const c = canvas.getContext('2d')!
    c.fillStyle = color
    c.fillRect(0, 0, 768, 224)
    c.strokeStyle = '#d4d6c78c'
    c.lineWidth = 3
    c.strokeRect(10, 10, 748, 204)
    c.fillStyle = '#e1e5da'
    c.textAlign = 'center'
    c.font = 'bold 86px sans-serif'
    c.fillText(label, 384, 115, 700)
    c.font = 'bold 42px monospace'
    c.fillText(detail, 384, 183, 700)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    const plate = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }))
    plate.position.set(x, y, z)
    parent.add(plate)
    return plate
  }
  if (chapter === 2) {
    root.position.set(-9, 0, shelter.z)
    root.rotation.y = Math.PI / 2
    const fallback = new T.Group()
    root.add(fallback)
    box(fallback, 0, 2.76, 0, 3.14, 0.58, 0.12, 0x11171a)
    for (const side of [-1, 1]) {
      box(fallback, side * 1.36, 1.26, 0.13, 0.25, 2.52, 0.2, 0x4b5455)
      box(fallback, side * 1.24, 1.2, 0.25, 0.025, 2.36, 0.02, 0x868979)
      for (let i = 0; i < 6; i++)
        box(fallback, side * 1.36, 0.22 + i * 0.38, 0.24, 0.17, 0.055, 0.02, 0xad833a).rotation.z = -0.4
    }
    const doors: T.Object3D[] = [-1, 1].map((side) => {
      const door = new T.Group()
      fallback.add(door)
      box(door, 0, 1.24, 0.105, 1.19, 2.48, 0.05, 0x324144)
      box(door, side * 0.06, 1.33, 0.14, 0.88, 1.96, 0.01, 0x27383b)
      box(door, -side * 0.48, 1.18, 0.2, 0.05, 0.45, 0.1, 0x869592)
      for (let i = 0; i < 6; i++) box(door, 0, 0.4 + i * 0.05, 0.15, 0.54, 0.022, 0.01, 0x0e1517)
      box(door, 0, 1.77, 0.15, 0.53, 0.48, 0.01, 0x12181a)
      box(door, 0, 1.77, 0.16, 0.46, 0.39, 0.01, 0x172628)
      for (const vertical of [true, false])
        box(door, 0, 1.77, 0.17, vertical ? 0.08 : 0.28, vertical ? 0.28 : 0.08, 0.01, 0x6ac2a2)
      return door
    })
    sign(root, '비상 대피소', 'WEST   /   SHELTER   04', 0, 2.79, 0.283, 2.37, 0.48, '#185242')
    const ready = model(root, 'dongho-clinic', (unit) => {
      const leaves = [unit.getObjectByName('ShelterWest'), unit.getObjectByName('ShelterEast')]
      if (!unit.getObjectByName('ShelterPortal') || !leaves[0] || !leaves[1]) throw Error('Incomplete shelter')
      stationFinish(unit, probe)
      for (const [i, leaf] of leaves.entries()) {
        if (!leaf) continue
        leaf.position.x = doors[i].position.x
        doors[i] = leaf
      }
      root.add(unit)
      fallback.visible = false
    })
    const control = box(root, -1.397, 1.561, 0.329, 0.158, 0.048, 0.022, 0xed5531)
    control.material = control.material.clone()
    return {
      ready,
      update(m: Mission, dt: number) {
        control.material.color.setHex(m.power === 2 ? 0x52ffbb : 0xff6628)
        for (let i = 0; i < doors.length; i++) {
          const side = i ? 1 : -1
          const d = doors[i]
          if (!m.rescued) d.position.x = side * 0.6
          else d.position.x = T.MathUtils.damp(d.position.x, side * 1.84, 4.3, dt)
        }
      },
    }
  }
  const [lx, lz, , , depth] = stationLift
  const notice = new T.Group()
  notice.position.set(lx, 0, lz + depth / 2 + 0.035)
  scene.add(notice)
  sign(notice, '승강기 운행 중지', 'ELEVATOR OUT OF SERVICE', 0, 1.64, 0, 0.96, 0.315, '#672c1c')
  root.position.set(turnout.x, 0, turnout.z)
  const base = new T.Group()
  root.add(base)
  box(base, 0, 0.65, 0, 1.08, 1.23, 0.8, 0x394347)
  box(base, 0, 1.26, 0, 1.13, 0.08, 0.86, 0x75838a)
  box(base, 0, 0.72, 0.403, 0.92, 0.92, 0.02, 0x202b2d)
  box(base, 0, 0.14, 0, 1.14, 0.21, 0.86, 0x1b2427)
  for (let k = 0; k < 5; k++) box(base, 0, 0.38 + 0.054 * k, 0.425, 0.68, 0.027, 0.024, 0x11181b)
  sign(root, '선로 전환기  C', 'DONGHO   /   POINTS  03', 0, 0.951, 0.438, 0.85, 0.285, '#774123')
  sign(root, '선로 전환기  C', 'DONGHO   /   POINTS  03', 0, 0.951, -0.438, 0.85, 0.285, '#774123').rotation.y = Math.PI
  const lever = new T.Group()
  lever.position.y = 1.31
  base.add(lever)
  box(lever, 0, 0.18, 0, 0.055, 0.43, 0.07, 0x735445)
  box(lever, 0, 0.404, 0, 0.3, 0.084, 0.092, 0xca6a23)
  box(base, 0, 1.31, 0, 0.19, 0.12, 0.55, 0x212a31)
  const lamp = box(base, 0.37, 1.36, 0, 0.13, 0.13, 0.13, 0xff8628)
  lamp.material = lamp.material.clone()
  let arm: T.Object3D = lever
  let beacon: T.MeshStandardMaterial | undefined
  const ready = model(root, 'turnout', (unit) => {
    const handle = unit.getObjectByName('TurnoutLever')
    const cap = unit.getObjectByName('TurnoutLamp')
    if (!unit.getObjectByName('TurnoutBody') || !handle || !cap) throw Error('Missing turnout parts')
    stationFinish(unit, probe)
    cap.traverse((o) => {
      if (o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial) beacon = o.material
    })
    arm = handle
    arm.rotation.z = lever.rotation.z
    root.add(unit)
    base.visible = false
  })
  const kit = new T.Group()
  kit.position.set(logbook.x, 1.36, logbook.z)
  scene.add(kit)
  box(kit, 0, 0.139, 0, 0.51, 0.27, 0.33, 0x712c1a)
  box(kit, 0, 0.27, 0, 0.53, 0.06, 0.35, 0xa14627)
  for (const side of [-1, 1]) box(kit, side * 0.2, 0.16, 0, 0.037, 0.29, 0.36, 0x272f2f)
  sign(kit, '운행 기록', '23:58   /   REC', 0, 0.15, 0.168, 0.335, 0.128, '#532b1a')
  box(kit, -0.46, 0.09, 0, 0.33, 0.18, 0.27, 0x929c8c)
  box(kit, -0.46, 0.091, 0.14, 0.096, 0.028, 0.01, 0xac3e28)
  box(kit, -0.46, 0.091, 0.14, 0.028, 0.096, 0.01, 0xac3e28)
  let switched = -1
  return {
    ready,
    update(m: Mission) {
      if (!m.routed) switched = -1
      else if (switched < 0) switched = m.time
      // The contact closes at the far end of the lever travel.
      const t = m.routed ? m.time - switched : 0
      const latch = T.MathUtils.smoothstep(t, 0, 0.28)
      const rebound = Math.max(0, t - 0.28)
      arm.rotation.z = -0.78 + 1.56 * latch - 0.067 * Math.sin(rebound * 38) * Math.exp(-rebound * 17)
      lamp.material.color.setHex(latch > 0.96 ? 0x76d297 : m.power === 2 ? 0xff9933 : 0x78402a)
      if (beacon) {
        beacon.color.copy(lamp.material.color)
        beacon.emissive.copy(lamp.material.color)
        beacon.emissiveIntensity = m.power < 2 ? 0.08 : 1.7 + 1.8 * Math.exp(-rebound * 12) * latch
      }
      kit.visible = !m.logRead
    },
  }
}
