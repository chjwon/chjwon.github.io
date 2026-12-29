import type { Line } from './story'

// Facial blocking follows the Korean performance even with English subtitles.
// Build once per line, then sample on the film clock. Pausing, seeking or a
// fresh renderer must produce the same mouth shape at the same instant.
type Mouth = { jaw: number; round: number; spread: number; seal: number; emphasis: number }
type Key = Mouth & { t: number }
type Span = { keys: Key[]; duration: number }
const rest: Mouth = { jaw: 0, round: 0, spread: 0, seal: 0, emphasis: 0 }
const cache = new WeakMap<Line, Span>()

// Hangul medial vowels in Unicode order. Wide vowels drop the mandible,
// front vowels pull the corners apart, rounded vowels project the lips.
const aperture = [1, .81, .93, .76, .81, .55, .82, .55, .54, .91, .73, .57, .55, .31, .69, .52, .37, .34, .27, .32, .25]
const labial = new Set([6, 7, 8, 17]) // ㅁ ㅂ ㅃ ㅍ
const finalSeal = new Set([10, 11, 14, 16, 17, 18, 26])
const rounded = new Set([8, 12, 13, 17])
const front = new Set([1, 3, 5, 7, 10, 11, 15, 16, 19, 20])
const glide = new Set([9, 10, 11, 14, 15, 16])

function build(line: Line, duration: number): Span {
  const keys: Key[] = [{ ...rest, t: 0 }]
  const symbols = Array.from(line[2].normalize('NFC'))
  let t = 0.55
  let phrase = true
  for (const [i, letter] of symbols.entries()) {
    const code = letter.charCodeAt(0) - 0xac00
    if (code < 0 || code >= 11172) {
      if (/[,.!?…]/.test(letter)) {
        // Leave a distinct intake between statements, and a longer wait
        // where Jeongho hesitates before calling through the coach window.
        t += 0.16
        keys.push({ ...rest, t })
        t += letter === '…' ? 1.68 : letter === ',' ? 0.44 : 0.82
        keys.push({ ...rest, t })
        phrase = true
      } else if (/\s/.test(letter)) t += 0.11
      else if (/[0-9a-z]/i.test(letter)) {
        keys.push({ ...rest, t: t + 0.4, jaw: 0.55, emphasis: 0.55 })
        t += 1
      }
      continue
    }
    const initial = Math.floor(code / 588)
    const vowel = Math.floor(code / 28) % 21
    const coda = code % 28
    const last = /[,.!?…]/.test(symbols[i + 1] ?? '.')
    const stressed = phrase || last
    const hold = 0.83 + (coda ? 0.11 : 0) + (last ? 0.39 : 0) + (phrase ? 0.14 : 0)
    const seal = labial.has(initial)
    const curve = rounded.has(vowel) ? 1 : glide.has(vowel) ? 0.32 : 0
    const width = front.has(vowel) ? 1 : vowel === 0 ? 0.26 : 0
    keys.push({
      ...rest, t, jaw: seal ? 0 : initial === 11 ? 0.21 : 0.14,
      seal: +seal, round: seal ? 0 : glide.has(vowel) ? 0.97 : curve * 0.64,
    })
    const vowelShape = {
      jaw: aperture[vowel] * (stressed ? 1 : 0.83),
      round: curve, spread: width, seal: 0, emphasis: stressed ? 1 : 0.48,
    }
    keys.push({ ...vowelShape, t: t + 0.39 * hold })
    if (finalSeal.has(coda)) keys.push({ ...rest, t: t + hold * 0.84, seal: 1 })
    else keys.push({ ...vowelShape, t: t + 0.69 * hold, jaw: vowelShape.jaw * (coda ? 0.66 : 0.86) })
    t += hold
    phrase = false
  }
  keys.push({ ...rest, t: t + 0.12 })
  for (const key of keys) key.t *= duration / (t + 0.49)
  return { keys, duration }
}

export function speechAt(line: Line, elapsedSeconds: number, durationSeconds: number): Mouth {
  if (elapsedSeconds <= 0 || elapsedSeconds >= durationSeconds) return rest
  let span = cache.get(line)
  if (!span || span.duration !== durationSeconds) {
    span = build(line, durationSeconds)
    cache.set(line, span)
  }
  const { keys } = span
  let left = 0, right = keys.length - 1
  while (right - left > 1) {
    const mid = (left + right) >> 1
    if (keys[mid].t < elapsedSeconds) left = mid
    else right = mid
  }
  const a = keys[left], b = keys[right]
  if (elapsedSeconds >= b.t && right === keys.length - 1) return rest
  const u = (elapsedSeconds - a.t) / (b.t - a.t)
  const f = u * u * (3 - 2 * u)
  const mix = (k: keyof Mouth) => a[k] + (b[k] - a[k]) * f
  return { jaw: mix('jaw'), round: mix('round'), spread: mix('spread'), seal: mix('seal'), emphasis: mix('emphasis') }
}

// The cheeks already carry the emotional pose. Keep its offsets and
// layer speech over it, closing the lip seam fully on a bilabial.
export function articulate(
  face: {
    jaw: { rotation: { x: number } }
    lips: { scale: { x: number }; position: { y: number; z: number } }
  },
  mouth: Mouth,
) {
  const { lips, jaw } = face
  const { spread, round, seal } = mouth
  jaw.rotation.x = Math.min(0.114, (jaw.rotation.x + 0.094 * mouth.jaw) * (1 - seal))
  lips.scale.x = Math.max(0.83, Math.min(1.16, lips.scale.x * (1 - 0.158 * round + 0.089 * spread - 0.041 * seal)))
  lips.position.y += 0.0011 * mouth.jaw - 0.00073 * seal
  lips.position.z += 0.0037 * round + 0.00038 * mouth.jaw + 0.00057 * seal
}
