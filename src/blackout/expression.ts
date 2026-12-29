import * as T from 'three'

const { clamp, lerp, smoothstep } = T.MathUtils
type Side = { cheek: T.Bone; corner: T.Bone }

// The four controls share the head's bind frame. A cheek moves outward
// and forward while the corner of the mouth slides back towards the ear.
// Each side reaches the same expression at a slightly different time.
export function expression(sides: Side[], relief: number, strain: number, accent = 0) {
  for (let i = 0; i < sides.length; i++) {
    const { cheek, corner } = sides[i]
    const sign = i ? 1 : -1
    const lift = smoothstep(relief, i ? 0.13 : 0, i ? 1 : 0.92) * (i ? 0.83 : 1)
    cheek.position.set(sign * 0.0015 * lift, 0.093 + 0.0036 * lift + 0.0012 * strain, 0.0028 * lift)
    corner.position.set(
      sign * (0.00135 * lift + 0.00063 * accent),
      0.056 + 0.0026 * lift - 0.0018 * strain + 0.00032 * accent,
      -0.0011 * lift,
    )
  }
}

const target = new T.Vector3()
const hand = new T.Vector3()

// A local target gives both eyes the same rotation, with the slight
// inward vergence already painted into the two UV islands. Follow the
// actual wrist (or umbrella grip), not a fixed side of the screen.
export function focusEyes(
  gaze: T.Bone,
  head: T.Bone,
  viewer: T.Vector3,
  watch: number,
  grip?: T.Bone,
  glance = 0,
) {
  if (watch <= 0) return
  target.copy(viewer)
  if (grip && glance > 0) {
    grip.getWorldPosition(hand)
    // Blend directions to keep a nearby hand and a distant face equally
    // important throughout the shift in focus.
    head.getWorldPosition(gazeOrigin)
    const ratio = target.distanceTo(gazeOrigin) / Math.max(0.15, hand.distanceTo(gazeOrigin))
    hand.sub(gazeOrigin).multiplyScalar(ratio).add(gazeOrigin)
    target.lerp(hand, glance)
  }
  head.worldToLocal(target)
  const z = Math.max(0.05, target.z - 0.09)
  const yaw = Math.atan2(target.x, z)
  const pitch = Math.atan2(target.y - 0.122, Math.hypot(target.x, z))
  // A 12 mm globe rotates behind lids that limit the visible cornea.
  const fixation = 0.14 * gaze.position.x
  gaze.position.x = lerp(gaze.position.x, clamp(0.012 * Math.sin(yaw) + fixation, -0.0036, 0.0036), watch)
  gaze.position.y = lerp(gaze.position.y, clamp(0.012 * Math.sin(pitch), -0.0022, 0.0022), watch)
}
const gazeOrigin = new T.Vector3()

// At speaking distance a shift of fixation is much quicker than a turn
// of the head. The lids follow a downward glance. Reopen on the new
// target, leaving the pupil centred behind the upper lash during a blink.
type Eyes = { eyes: T.Bone; brows: T.Bone; browB: T.Bone }
export function shapeLids(face: Eyes, blink: number, down: number, concern: number) {
  const h = face.eyes.scale.y * (1 - 0.26 * down)
  face.eyes.position.y = 0.122 - 0.0012 * down - (0.00154 - 0.00095 * down) * blink
  face.eyes.scale.y = h * (1 - 0.9998 * blink)
  // The brow pivots are on the midline. Counter-translate each arch so
  // the furrow lifts the inner end without pulling the tail into the rim.
  face.brows.rotation.z += 0.089 * concern
  face.browB.rotation.z -= 0.073 * concern
  face.brows.position.y += 0.00345 * concern - 0.0014 * down
  face.browB.position.y += 0.0028 * concern - 0.0011 * down
  face.brows.position.x += 0.0017 * concern
  face.browB.position.x -= 0.0016 * concern
}
