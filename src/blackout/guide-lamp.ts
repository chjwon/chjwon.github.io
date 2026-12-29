import * as T from 'three'
import { model, stationFinish } from './asset'
import type { walker } from './evacuees'
import type { Mission } from './mission'
import { partySignal } from './story'

// Yunji's other arm is supporting Jeongho. The lamp belongs to the
// free sleeve so it is still visible when she signals from behind him.
export function guideLamp(group: T.Group, medic: ReturnType<typeof walker>, probe: T.Texture | null) {
  const { arm, forearm } = medic.limbs[0]
  const mount = new T.Group()
  forearm.add(mount)
  mount.position.y = -0.197
  const light = new T.MeshBasicMaterial()
  const proxy = new T.Mesh(new T.CylinderGeometry(0.075, 0.074, 0.045, 14), light)
  mount.add(proxy)
  const ready = model(mount, 'guide-lamp', (asset) => {
    stationFinish(asset, probe)
    asset.traverse((o) => {
      if (o instanceof T.Mesh && o.material.name === 'Diffuser') o.material = light
    })
    proxy.visible = false
    mount.add(asset)
  })
  const a = document.createElement('canvas')
  a.width = a.height = 64
  const ctx = a.getContext('2d')!
  const brush = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  brush.addColorStop(0, '#fff')
  brush.addColorStop(0.21, '#ffffff87')
  brush.addColorStop(0.5, '#ffffff24')
  brush.addColorStop(1, '#ffffff00')
  ctx.fillStyle = brush
  ctx.fillRect(0, 0, 64, 64)
  const map = new T.CanvasTexture(a)
  const halo = new T.Sprite(new T.SpriteMaterial({ map, blending: T.AdditiveBlending, depthWrite: false }))
  mount.add(halo)
  halo.position.x = -0.091
  const bounce = new T.Mesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map, transparent: true, blending: T.AdditiveBlending, depthWrite: false }),
  )
  group.add(bounce)
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const { damp, clamp, lerp } = T.MathUtils
  let pose = 0,
    prior = Infinity,
    glance = 0
  function update(m: Mission, dt: number) {
    const state = partySignal(m)
    const waiting = state === 'lost' || state === 'dark'
    if (m.time < prior) pose = glance = 0
    prior = m.time
    pose = damp(pose, waiting ? 1 : 0, waiting ? 7 : 10, dt)
    const beat = motion.matches ? 0 : Math.sin(4.43 * m.time)
    const warning = 0.5 + 0.5 * beat
    const heading =
      Math.atan2(m.player.x - medic.mesh.position.x, m.player.z - medic.mesh.position.z) - medic.mesh.rotation.y
    glance = damp(glance, clamp(Math.atan2(Math.sin(heading), Math.cos(heading)), -1.03, 1.03), 6, dt)
    medic.head.rotation.y = lerp(medic.head.rotation.y, glance, pose)
    medic.head.rotation.x = lerp(medic.head.rotation.x, -0.14, pose)
    // Lift the elbow first, then sweep the forearm inward. Do not
    // disturb the supporting hand's IK or the legs' planted contacts.
    arm.rotation.z -= 1.02 * pose
    arm.rotation.x -= 0.46 * pose
    forearm.rotation.z -= (1.08 + 0.31 * beat) * pose * pose
    forearm.rotation.x -= 0.39 * pose
    const emergency = waiting || state === 'cover'
    const gain = emergency ? 1.55 + 1.05 * warning : 0.37
    if (state === 'cover') light.color.setRGB(1, 0.068, 0.009)
    else if (waiting) light.color.setRGB(1, 0.46, 0.028)
    else light.color.setRGB(0.018, 1, 0.61)
    light.color.multiplyScalar(gain * 2.5)
    halo.material.color.copy(light.color).multiplyScalar(0.21)
    halo.scale.setScalar(emergency ? 0.48 + 0.15 * warning : 0.26)
    bounce.visible = emergency
    if (emergency) {
      halo.getWorldPosition(bounce.position)
      bounce.position.y = 0.017
      bounce.scale.set(0.73, 1, 1.82)
      bounce.material.color.copy(light.color).multiplyScalar(0.043)
    }
  }
  return { ready, update }
}
