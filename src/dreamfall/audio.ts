// The three soundscapes are short beds of filtered noise. Each has a different
// loop length so the rain on glass drifts in and out of sync with the shore.
const rate = 22050
const tau = Math.PI * 2
const random = () => Math.random() * 2 - 1

function weather(context: AudioContext, rain: boolean) {
  const duration = rain ? 9 : 13
  const bed = context.createBuffer(2, duration * rate, rate)
  for (let channel = 0; channel < 2; channel++) {
    const samples = bed.getChannelData(channel)
    let high = 0,
      low = 0,
      breeze = 0
    for (let i = 0; i < samples.length; i++) {
      const t = i / rate
      const raw = random()
      high += (raw - high) * 0.62
      low += (raw - low) * 0.065
      breeze += (raw - breeze) * 0.009
      const swell = 0.71 + 0.19 * Math.sin(t * 1.45 + channel) + 0.1 * Math.cos(t * 3.4)
      samples[i] = (rain ? (high - low) * 0.083 : (low - breeze) * 0.34) * swell
    }
    if (rain) {
      // Uneven, very short resonances in the gutter underneath the window.
      for (let j = 0; j < 98; j++) {
        const start = Math.floor(Math.random() * (samples.length - 1800))
        const pitch = 480 + Math.random() * 1940
        const strength = 0.012 + Math.random() ** 3 * 0.09
        for (let k = 0; k < 1800; k++) {
          const t = k / rate
          samples[start + k] +=
            strength * Math.exp(-94 * t) * (Math.sin(tau * pitch * t * (1 + t * 4)) + 0.38 * random())
        }
      }
    }
    for (let k = 0; k < 128; k++) {
      samples[k] *= k / 128
      samples[samples.length - k - 1] *= k / 128
    }
  }
  return bed
}

// Prepare each one-shot on first use. Rate and left/right placement are varied
// by the source, keeping repeated footsteps inexpensive.
function effect(context: AudioContext, key: string) {
  const clip = context.createBuffer(1, Math.ceil(rate * (key === 'walk' ? 0.32 : 1.2)), rate)
  const samples = clip.getChannelData(0)
  function burst(at: number, length: number, loud: number, high: number, low: number, attack = 0.002) {
    let a = 0,
      b = 0
    const first = Math.floor(rate * at)
    const amp = loud / Math.sqrt(high - low)
    for (let i = 0; i < length * rate && first + i < samples.length; i++) {
      const t = i / rate,
        r = random()
      a += (r - a) * high
      b += (r - b) * low
      const env = Math.min(1, t / attack) * Math.exp((-6 * Math.max(0, t - attack)) / (length - attack))
      samples[first + i] += (a - b) * amp * env
    }
  }
  function thump(at: number, length: number, loud: number, hz: number, drop: number) {
    const first = Math.floor(rate * at)
    for (let i = 0; i < length * rate && first + i < samples.length; i++) {
      const t = i / rate
      samples[first + i] +=
        loud * Math.min(1, t * 530) * Math.exp((-7 * t) / length) * Math.sin(tau * t * (hz - (drop * t) / length))
    }
  }
  function latch(at: number, loud: number) {
    burst(at, 0.092, loud, 0.88, 0.17)
    thump(at, 0.18, loud * 0.59, 784, 14)
    thump(at, 0.11, loud * 0.31, 1852, 24)
    burst(at + 0.022, 0.14, loud * 0.8, 0.13, 0.02)
  }
  function rustle(at: number) {
    for (let j = 0; j < 8; j++) burst(at + j * 0.018, 0.083, 0.075 + 0.045 * random(), 0.87, 0.2, 0.013)
    burst(at + 0.037, 0.26, 0.095, 0.32, 0.075, 0.046)
  }
  switch (key) {
    case 'walk':
      burst(0, 0.19, 0.25, 0.082, 0.009, 0.007)
      thump(0.009, 0.15, 0.105, 119, 76)
      burst(0.048, 0.2, 0.078, 0.44, 0.08, 0.022)
      break
    case 'step':
      burst(0, 0.51, 0.17, 0.16, 0.011, 0.21)
      burst(0.08, 0.39, 0.085, 0.78, 0.19, 0.17)
      thump(0.31, 0.31, 0.22, 108, 61)
      burst(0.31, 0.17, 0.26, 0.17, 0.021)
      break
    case 'turn':
      burst(0, 0.78, 0.31, 0.042, 0.002, 0.12)
      thump(0.03, 0.77, 0.17, 82, 39)
      for (let j = 0; j < 6; j++) burst(0.062 + j * 0.067, 0.098, 0.116, 0.18, 0.036)
      latch(0.43, 0.18)
      break
    case 'connect':
    case 'clear':
      latch(0, 0.28)
      latch(0.13, 0.26)
      thump(0.137, 0.71, 0.23, 104, 49)
      if (key === 'clear') burst(0.15, 1, 0.22, 0.14, 0.006, 0.23)
      break
    case 'enter':
    case 'wake':
      rustle(key === 'enter' ? 0 : 0.25)
      burst(0, 0.77, 0.22, 0.09, 0.003, key === 'enter' ? 0.21 : 0.07)
      burst(0.06, 0.64, 0.091, 0.6, 0.14, 0.18)
      thump(0.013, 0.73, 0.12, key === 'enter' ? 196 : 68, key === 'enter' ? 125 : -88)
      break
    case 'blocked':
      for (const at of [0, 0.092]) {
        burst(at, 0.09, 0.18, 0.24, 0.033)
        thump(at, 0.23, 0.21, 185, 74)
      }
      break
    case 'undo':
    case 'cancel':
      burst(0, 0.37, 0.156, 0.31, 0.039, 0.15)
      latch(0.155, 0.111)
      break
    case 'stamp':
      burst(0, 0.096, 0.53, 0.45, 0.031)
      thump(0, 0.32, 0.4, 138, 94)
      burst(0.013, 0.22, 0.26, 0.137, 0.014)
      latch(0.142, 0.112)
      break
    case 'paper':
      rustle(0)
      break
    default:
      return null
  }
  return clip
}

export class Ambience {
  private context?: AudioContext
  private master?: GainNode
  private beds: GainNode[] = []
  private clips = new Map<string, AudioBuffer>()
  private lines = new Map<string, AudioBuffer>()
  private requests = new Set<string>()
  private speaking?: AudioBufferSourceNode
  private enabled = true
  private paused = false
  private layer = 0
  private side = 1
  private closed = false

  unlock() {
    if (this.closed || typeof AudioContext === 'undefined') return
    try {
      if (!this.context) {
        const context = (this.context = new AudioContext())
        const master = (this.master = context.createGain())
        master.gain.value = 0
        master.connect(context.destination)
        for (const rain of [true, false]) {
          const gain = context.createGain()
          gain.gain.value = 0
          gain.connect(master)
          this.beds.push(gain)
          const source = context.createBufferSource()
          source.loop = true
          source.buffer = weather(context, rain)
          source.connect(gain)
          source.start()
        }
        this.mix()
      }
      if (this.context.state !== 'running') void this.context.resume().catch(() => {})
    } catch {
      this.dispose()
    }
  }

  set(enabled: boolean, layer: number, paused: boolean) {
    if (this.enabled === enabled && this.paused === paused && this.layer === layer) return
    this.enabled = enabled
    this.layer = layer
    this.paused = paused
    this.mix()
  }

  private mix() {
    if (!this.context || !this.master) return
    const now = this.context.currentTime
    const active = this.enabled && !this.paused
    // On paper the rain is behind glass; inside a stamp only wind remains.
    this.master.gain.setTargetAtTime(active ? 0.56 : 0, now, 0.019)
    this.beds[0].gain.setTargetAtTime(this.layer === 0 ? 0.59 : this.layer === 1 ? 0.13 : 0, now, 0.21)
    this.beds[1].gain.setTargetAtTime(this.layer === 0 ? 0.38 : this.layer === 1 ? 0.24 : 0.113, now, 0.23)
  }

  event(key: string) {
    const c = this.context
    if (!c || !this.master || this.paused || !this.enabled || c.state === 'closed') return
    try {
      const buffer = this.clips.get(key) ?? effect(c, key)
      if (!buffer) return
      this.clips.set(key, buffer)
      const src = c.createBufferSource()
      src.buffer = buffer
      src.playbackRate.value = 1 + random() * (key === 'walk' ? 0.13 : 0.035)
      if (c.createStereoPanner) {
        const pan = c.createStereoPanner()
        if (key === 'step') {
          pan.pan.setValueAtTime(-0.81, c.currentTime)
          pan.pan.linearRampToValueAtTime(0.81, c.currentTime + 0.34)
        } else pan.pan.value = key === 'walk' ? (this.side *= -1) * 0.17 : random() * 0.09
        src.connect(pan)
        pan.connect(this.master)
        src.onended = () => pan.disconnect()
      } else src.connect(this.master)
      src.start()
    } catch {
      /* Keep the puzzle playable if an output device disconnects. */
    }
  }

  // Each line is a recorded performance with its own timeline in cinema.ts.
  // Loading a line late cannot start audio from a scene the player skipped.
  prepareDialogue(scene: number, rows: number[]) {
    const context = this.context
    if (!context) return
    for (const row of rows) {
      const key = scene + '-' + row
      if (this.lines.has(key) || this.requests.has(key)) continue
      this.requests.add(key)
      fetch('/games/dreamfall/voice/' + key + '.mp3')
        .then((response) => {
          if (!response.ok) throw new Error('Unavailable dialogue')
          return response.arrayBuffer()
        })
        .then((data) => context.decodeAudioData(data))
        .then((buffer) => {
          if (!this.closed) this.lines.set(key, buffer)
        })
        .catch(() => {
          /* Captions remain available when audio cannot load. */
        })
        .finally(() => this.requests.delete(key))
    }
  }
  playLine(scene: number, row: number, offset: number) {
    const context = this.context
    const buffer = this.lines.get(scene + '-' + row)
    if (!buffer || !context || context.state !== 'running') return false
    this.stopLine()
    if (offset >= buffer.duration) return true
    const voice = context.createBufferSource()
    voice.buffer = buffer
    voice.connect(context.destination)
    voice.onended = () => voice.disconnect()
    this.speaking = voice
    voice.start(0, offset)
    return true
  }
  stopLine() {
    this.speaking?.stop()
    this.speaking = undefined
  }

  dispose() {
    this.closed = true
    this.stopLine()
    this.lines.clear()
    this.master?.disconnect()
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {})
    this.master = undefined
    this.context = undefined
    this.beds.length = 0
    this.clips.clear()
  }
}
