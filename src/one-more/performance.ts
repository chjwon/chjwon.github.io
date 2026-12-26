import { voiceLead, type Frame, type Shot } from './film'

type Mouth = { open: number; round: number }
type Key = Mouth & { at: number }
const rest = { open: 0, round: 0 }
const tracks = new WeakMap<Shot, Key[]>()

// Each recorded vowel has a hand-aligned acoustic centre. The mouth prepares
// for it slightly in advance, keeping the previous shape between close vowels.
// Gaps in the recording have their own release and onset, even in mid-sentence.
function plan(shot: Shot) {
  const keys: Key[] = []
  const syllables = shot.line.match(/[가-힣]/g) ?? []
  const marks = shot.vowels ?? []
  let lipCoda = false
  for (let i = 0; i < marks.length; i++) {
    const h = syllables[i].charCodeAt(0) - 0xac00
    const onset = Math.floor(h / 588)
    const vowel = Math.floor(h / 28) % 21
    const coda = h % 28
    const at = marks[i] - 2
    const previous = keys.at(-1)
    const seal = lipCoda || [6, 7, 8, 17].includes(onset) // ㅁ ㅂ ㅃ ㅍ
    if (!previous || at - previous.at > 31) {
      if (previous) keys.push({ at: previous.at + (lipCoda ? 8 : 15), ...rest })
      keys.push({ at: at - (seal ? 7 : 13), ...rest })
    } else {
      const gap = at - previous.at
      const closure = at - Math.min(8, gap * 0.48)
      if (seal) {
        keys.push({ at: closure, open: 0, round: previous.round * 0.15 })
      } else if (onset !== 11 || gap > 18) {
        // Let the jaw relax a little for an intervening consonant. Don't
        // force it shut between syllables of a connected phrase.
        const dip = gap > 18 ? 0.38 : 0.72
        keys.push({ at: closure, open: previous.open * dip, round: previous.round * 0.72 })
      }
    }

    const wide = [0, 2, 4, 6, 9, 14].includes(vowel)
    const round = [8, 12, 13, 17].includes(vowel) ? 0.88 : vowel >= 9 && vowel <= 16 ? 0.46 : 0
    const open = wide ? 0.93 : vowel >= 18 || round > 0.7 ? 0.34 : 0.59
    keys.push({ at, open, round })
    lipCoda = [16, 17, 18, 26].includes(coda)
  }
  if (keys.length) keys.push({ at: keys.at(-1)!.at + (lipCoda ? 8 : 15), ...rest })
  tracks.set(shot, keys)
  return keys
}

export function articulate({ shot, elapsed }: Frame): Mouth {
  const keys = tracks.get(shot) ?? plan(shot)
  const t = 100 * (elapsed - voiceLead)
  if (!keys.length || t < keys[0].at) return rest
  for (let i = 1; i < keys.length; i++) {
    const to = keys[i]
    if (t > to.at) continue
    const from = keys[i - 1]
    const u = (t - from.at) / (to.at - from.at)
    const ease = u * u * (3 - 2 * u)
    return {
      open: from.open + (to.open - from.open) * ease,
      round: from.round + (to.round - from.round) * ease,
    }
  }
  return rest
}

// The last reply is always a beat late, including in the silent wrist
// animation and the signal lamps. Delay values are in seconds.
export function beatTime(index: number, count: number, late: boolean) {
  return 0.32 * index + (late && index === count - 1 ? 0.54 : 0)
}
export function knockMotion(frame: Frame, first: number) {
  const cue = frame.shot.sound
  if (cue !== 'three' && cue !== 'reply') return 0
  const n = cue === 'three' ? 3 : first + 1
  let retract = 0
  for (let i = 0; i < n; i++) {
    const lead = 0.23 + beatTime(i, n, true) - frame.elapsed
    if (lead > 0 && lead < 0.27) retract = Math.sin((Math.PI * lead) / 0.27) ** 2
  }
  return retract
}
