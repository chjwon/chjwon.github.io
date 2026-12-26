import type { Shot } from './film'

// Undefined while loading, null for missing or undecodable recordings.
type Take = { request: AbortController; buffer?: AudioBuffer | null }

export class Dialogue {
  private takes = new Map<string, Take>()
  private playing?: { source: AudioBufferSourceNode; level: GainNode }

  constructor(
    private context: AudioContext,
    private master: GainNode,
    private effects: GainNode,
  ) {}

  // Only the current and following lines are kept decoded. A late network
  // response can fill its own cache entry but can never start a voice.
  prepare(current?: string, next?: string) {
    for (const [id, take] of this.takes) {
      if (id === current || id === next) continue
      take.request.abort()
      this.takes.delete(id)
    }
    for (const id of [current, next]) {
      if (!id || this.takes.has(id)) continue
      const take = { request: new AbortController() }
      this.takes.set(id, take)
      void this.load(id, take)
    }
  }

  private async load(id: string, take: Take) {
    const { signal } = take.request
    try {
      const response = await fetch('/games/one-more/ko/' + id + '.mp3', { signal })
      if (!response.ok) throw new Error('Missing recording')
      const data = await response.arrayBuffer()
      if (!signal.aborted) take.buffer = await this.context.decodeAudioData(data)
    } catch {
      take.buffer = null
    }
  }

  recording(id?: string) {
    const take = id && this.takes.get(id)
    return take ? take.buffer : null
  }

  play(buffer: AudioBuffer, speaker: Shot['speaker'], at: number) {
    const c = this.context
    const source = c.createBufferSource()
    const level = c.createGain()
    source.buffer = buffer
    // The protagonist stays dry and close. Change the acoustic perspective
    // through the glass or PA without changing the actor's pitch or pace.
    let output: AudioNode = source
    function filter(type: BiquadFilterType, hz: number, gain = 0) {
      const eq = c.createBiquadFilter()
      eq.type = type
      eq.frequency.value = hz
      eq.Q.value = type === 'peaking' ? 0.85 : -3
      eq.gain.value = gain
      output = output.connect(eq)
    }
    if (speaker === '00번') {
      filter('highpass', 105)
      filter('lowpass', 6200)
      filter('peaking', 1750, 1.2)
    } else if (speaker === '구내 방송' || speaker === '시험 기록') {
      filter('highpass', 215)
      filter('lowpass', 4350)
      filter('peaking', 1950, 2.1)
    }
    output.connect(level).connect(this.master)
    const bed = this.effects.gain
    bed.setTargetAtTime(0.5, at - 0.11, 0.032)
    bed.setTargetAtTime(1, at + buffer.duration, 0.12)
    this.playing = { source, level }
    source.start(at)
  }

  stop() {
    if (!this.playing) return
    const { source, level } = this.playing
    this.playing = undefined
    const now = this.context.currentTime
    this.effects.gain.cancelScheduledValues(now)
    this.effects.gain.setTargetAtTime(1, now, 0.08)
    // A tiny release prevents a pop when advancing in the middle of a vowel.
    level.gain.setTargetAtTime(0, now, 0.002)
    source.stop(this.context.state === 'running' ? now + 0.012 : now)
  }
}
