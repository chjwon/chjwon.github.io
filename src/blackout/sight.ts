// Display coordinates are fractions of the view height on both axes.
// Keep the second frustum, grade shader and 2D targeting pass in sync.
export const zoom = 2.45
export const lensScale = 0.99
export const barrel = 0.025
export type Scope = { radius: number; low: boolean }

// Return the local magnification for a point in the unmagnified image.
// A point can be outside the narrow zoom frustum but still behind the
// barrel. Never draw its brackets on the housing or the weapon below it.
export function sightScale(scope: Scope, dx: number, dy: number) {
  const d = Math.hypot(dx, dy) / scope.radius
  if (d > 1.45) return dy > 0 && Math.abs(dx) < scope.radius * 1.07 ? 0 : 1
  if (d * zoom >= 1) return 0
  let gain = zoom
  if (!scope.low) {
    // Invert the radial texture lookup k * (scale - barrel * k²).
    for (let i = 0; i < 4; i++) gain = zoom / (lensScale - barrel * (d * gain) ** 2)
  }
  return d * gain < 0.94 ? gain : 0
}
