import { Color, PointLight, Vector3 } from 'three'
import { clamp, podBeats, type BreachPod, type Point } from './mission'

type Stroke = (a: Point, b: Point, width: number, color: Color) => void

// Render both exhaust trails in the existing spark batch. Sample the curve
// on the projectile clock, so a checkpoint or a slow frame leaves no streak
// across the arena. No additional shadow map, light or full-screen pass.
export function podTrace() {
  const brass = new Color(2.6, 0.54, 0.09)
  const spark = new Color(2.8, 1.88, 0.81)
  const hot = new Color(2.56, 0.08, 0.026)
  const axis = new Vector3(), side = new Vector3(), up = new Vector3()
  const a = new Vector3(), b = new Vector3()
  const end = new Vector3()
  const vertical = new Vector3(0, 1, 0)

  return (pod: BreachPod, draw: Stroke, flash: PointLight, calm: boolean) => {
    const t = pod.age - pod.flight
    const armed = clamp(t / pod.fuse)
    let pulse = 0
    if (t >= 0 && !calm) {
      for (const beat of podBeats) {
        const elapsed = t - beat * pod.fuse
        if (elapsed < 0) break
        pulse = Math.exp(-elapsed * 13)
      }
    }
    const power = calm ? 1.48 : 4.6 + armed * 2.5 + pulse * 4.5
    if (flash.intensity < power) {
      flash.position.copy(pod)
      flash.color.setHex(t < 0 ? 0xff8829 : 0xff3419)
      flash.intensity = power
    }
    if (t < 0) {
      axis.subVectors(pod.to, pod.from).normalize()
      side.crossVectors(axis, vertical).normalize()
      up.crossVectors(side, axis)
      const length = Math.min(1.67, pod.age * 7, -t * 6)
      if (length < 0.18) return
      for (const sign of [-1, 1]) {
        for (let i = 0; i <= 8; i++) {
          const s = i / 8
          const spin = pod.age * 11.6 - length * s * 1.25
          const radius = sign * (0.18 + s * 0.065)
          b.copy(pod).addScaledVector(axis, -0.23 - s * length)
          b.addScaledVector(side, Math.cos(spin) * radius).addScaledVector(up, Math.sin(spin) * radius)
          if (i) draw(a, b, 0.017 * (1 - s * 0.84), i < 4 ? spark : brass)
          a.copy(b)
        }
      }
      return
    }

    // The bus has a metal side panel. The hall pod is held by a field
    // over the tiles beside the crew. Short tendrils crawl toward its seat.
    if (pod.aim === 'bus') end.set(Math.sign(pod.x) * 1.315, pod.y, pod.z)
    else end.set(pod.x, 0.025, pod.z)
    const progress = clamp(t * 4.3)
    for (let j = 0; j < 3; j++) {
      const phase = 2.0944 * j + t * (calm ? 0.51 : 1.4)
      a.copy(pod)
      for (let i = 1; i <= 7; i++) {
        const f = i / 7
        const drift = calm ? 0 : 0.044 * Math.sin(i * 6.81 + j + t * 39) * Math.sin(Math.PI * f)
        const r = 0.19 + 0.23 * f + drift
        b.copy(pod).lerp(end, f * progress)
        b.z += r * Math.sin(phase)
        if (pod.aim === 'bus') b.y += r * Math.cos(phase)
        else b.x += r * Math.cos(phase)
        draw(a, b, (0.007 + 0.007 * pulse) * progress, pulse > 0.41 ? brass : hot)
        a.copy(b)
      }
    }
  }
}
