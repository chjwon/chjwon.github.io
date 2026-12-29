// The first shot picks up the coach beyond the last obstruction. Both
// camera positions and the coach follow this clock, even after a GPU reset.
export const stopTime = 7
export const brakeTime = 5.4
export const northLane = 1.0
export const intake = { x: 6.26, z: -60.8 }

export function arrival(seconds: number) {
  const t = Math.min(stopTime, Math.max(0, seconds))
  const braking = Math.max(0, t - brakeTime)
  const distance = t - (braking * braking) / (2 * (stopTime - brakeTime))
  return -27.5 - 5 * distance
}

export function northGate(seconds: number) {
  const t = Math.min(1, Math.max(0, (seconds - 0.29) / 1.63))
  return -1.48 * t * t * (3 - 2 * t)
}
