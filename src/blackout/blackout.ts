import type { Mission } from './mission'

// Clock in seconds since the arc. A freely hinging two metre tray has
// an initial angular acceleration of 3g/(2L). The slings arrest the fall,
// then return a fraction of the incident velocity on each impact.
export const contactTime = 0.47
export const stopAngle = 0.79
export function hatchAngle(age: number, reduced: boolean) {
  if (age < 0) return 0
  if (reduced || age > 1.14) return stopAngle
  if (age < contactTime) {
    const u = age / contactTime
    return stopAngle * u * u * (1.033 - 0.033 * u * u)
  }
  let t = age - contactTime
  for (const duration of [0.4, 0.18, 0.08]) {
    if (t < duration) return stopAngle - 2.83 * t * (duration - t)
    t -= duration
  }
  return stopAngle
}

// Recessed service markers at the forks of the tiled aisle. Each chain
// belongs to a real cabinet and only its current circuit is backlit.
// The fourth goes to the train after the driver has opened the doors.
export const paths = [
  [
    [-0.58, 29.42],
    [-0.58, 23.67],
    [-1.28, 18.67],
    [-3.8, 15.16],
    [-6.8, 13],
  ],
  [
    [-4.48, 13.37],
    [-0.36, 10.48],
    [2.86, 6.02],
    [3.77, 1.76],
    [6.57, -3.42],
    [6.64, -8.02],
    [6.66, -13.55],
    [6.5, -16],
  ],
  [
    [4.28, -16.31],
    [-0.03, -16.46],
    [-4.74, -16.52],
    [-6.83, -20.55],
    [-7.1, -24],
  ],
  [
    [-5.41, -25.97],
    [-2.12, -29.28],
    [2.23, -32.81],
    [6.28, -33],
    [8.75, -33],
  ],
] as const

export function serviceCircuit(m: Pick<Mission, 'power' | 'canBoard' | 'clear' | 'routed'>) {
  if (m.canBoard) return 3
  if (m.clear || (m.power === 2 && !m.routed)) return m.power
  return -1
}
