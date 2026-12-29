import type { Chapter } from './mission'

// The exit sign in the hall needs half a line of its own. The other
// chapters spend the last full line in the player's point of view.
// These times are seconds BEFORE control, independent of dialogue length.
export const entrance = (chapter: Chapter) => (chapter === 3 ? 2.22 : 4.4)
export const torchOn = 2.12
export const shoulderSound = 0.78
export const signalOn = 3.73

function smooth(v: number, start: number, end: number) {
  const t = Math.max(0, Math.min(1, (v - start) / (end - start)))
  return t * t * (3 - 2 * t)
}

export function approach(chapter: Chapter, left: number, reduced: boolean) {
  const length = entrance(chapter)
  const reveal = left <= length + 1e-6
  const settle = reduced ? 0 : smooth(left, 0.32, length)
  const check = chapter === 1 || chapter === 5
  const wrist = check && !reduced ? smooth(left, 1.24, 1.94) * (1 - smooth(left, 3.68, 4.4)) : 0
  const ready = !reveal ? 0 : reduced ? 1 : 1 - smooth(left, 0.16, 1.24)
  return { reveal, settle, wrist, ready }
}

// No fade to black before the first playable frame. Fade the bars
// separately from the image and retain a short dip at each actual cut.
export function transition(chapter: Chapter, beat: number, length: number, ending: boolean) {
  if (beat >= length) return 0
  const last = beat >= length - 1
  const f = beat % 1
  const sign = chapter === 3 && last && !ending ? Math.abs((length - beat) * 4.4 - entrance(chapter)) / 0.14 : 2
  return Math.max(0, 1 - Math.min(sign, 15 * f, last && !ending ? 2 : 15 * (1 - f)))
}
