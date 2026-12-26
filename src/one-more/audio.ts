import type { Pose, Simulation, Slot } from './simulation'
import { voiceLead, type Shot, type Sound } from './film'
import { Dialogue } from './dialogue'
import { beatTime } from './performance'

type Cue = 'button' | 'rewind' | 'door' | 'eject' | 'error' | 'click' | 'cough' | 'end'
type Effect = Cue | 'knock' | 'boot' | 'pipe'
type Bed = 'vent' | 'ballast' | 'air' | Slot
type Loop = { pan: StereoPannerNode; level: AudioParam }
type Step = { x: number; z: number; held: string | null; stride: number }

const rate = 24000
const tau = 2 * Math.PI
const random = () => Math.random() * 2 - 1
const clamp = (n: number) => Math.max(0, Math.min(1, n))

// Render the small mechanical transients once. Only a single sample player
// and a stereo panner are needed for each subsequent occurrence.
function effect(c: AudioContext, key: Effect) {
  const lengths: Record<Effect, number> = {
    click: .14, button: .23, rewind: 1.14, door: 1.5, eject: .62, error: .39,
    knock: .34, cough: 1.2, boot: .34, pipe: .85, end: 3.7,
  }
  const buffer = c.createBuffer(1, Math.ceil(rate * lengths[key]), rate)
  const pcm = buffer.getChannelData(0)

  function layer(at: number, length: number, level: number, rise: number, sustain: number, wave: (t: number) => number) {
    const offset = Math.floor(at * rate)
    const size = Math.min(Math.ceil(length * rate), pcm.length - offset)
    const decay = 6 / Math.max(.001, length - rise - sustain)
    for (let i = 0; i < size; i++) {
      const t = i / rate
      const gain = Math.min(1, t / rise) * Math.exp(-decay * Math.max(0, t - rise - sustain))
      pcm[offset + i] += wave(t) * gain * level
    }
  }
  function ring(at: number, length: number, volume: number, hz: number, to = hz, rise = .001, hold = 0) {
    layer(at, length, volume, rise, hold, t => Math.sin(tau * t * (hz + (to - hz) * t / (2 * length))))
  }
  function noise(at: number, length: number, volume: number, low: number, high: number, rise = .001, hold = 0) {
    const a = 1 - Math.exp(-tau * low / rate)
    const b = 1 - Math.exp(-tau * high / rate)
    let l = 0, h = 0
    layer(at, length, volume / Math.sqrt(b - a), rise, hold, () => {
      const value = random()
      l += (value - l) * a
      h += (value - h) * b
      return h - l
    })
  }
  function relay(t: number, strength: number) {
    noise(t, .034, strength, 1360, 8800)
    ring(t, .072, strength * .55, 926, 808)
    ring(t + .003, .044, strength * .27, 2700)
    noise(t + .012, .046, strength * .72, 200, 1350)
  }

  switch (key) {
    case 'button':
      relay(0, .22)
      ring(.005, .13, .19, 230, 154)
      relay(.059, .14)
      break
    case 'click':
      relay(0, .12)
      break
    case 'eject':
      relay(0, .19)
      noise(.023, .43, .12, 130, 2150, .04, .23)
      ring(.032, .37, .054, 440, 230, .043, .21)
      for (let i = 0; i < 10; i++) noise(.04 + .025 * i, .03, .056, 410, 5600)
      relay(.318, .21)
      ring(.322, .25, .17, 126, 75)
      relay(.432, .14)
      break
    case 'door':
      relay(0, .24)
      ring(.01, .5, .23, 85, 48)
      noise(.04, .27, .28, 85, 1490, .014)
      noise(.15, 1.01, .14, 120, 1380, .075, .54)
      ring(.18, .93, .038, 440, 290, .25, .19)
      for (let i = 0; i < 12; i++) ring(.166 + i * .052, .12, .024, 260, 210)
      noise(.88, .47, .33, 26, 790, .007)
      ring(.88, .51, .26, 104, 52)
      relay(.915, .15)
      break
    case 'rewind':
      relay(0, .22)
      // Accelerating capstan, irregular tape flutter, then a hard stop.
      noise(.015, .95, .128, 180, 4600, .23, .39)
      layer(.02, .89, .082, .16, .51, t =>
        Math.sin(tau * (192 * t + 251 * t * t + .13 * Math.sin(180 * t))) *
        (.56 + .44 * Math.cos(tau * (13 * t + 21 * t * t))))
      ring(.58, .31, .052, 472, 105, .035, .125)
      relay(.845, .24)
      ring(.85, .27, .19, 165, 59)
      break
    case 'error':
      for (const t of [0, .17]) {
        layer(t, .146, .092, .004, .074, v => Math.tanh(4 * Math.sin(tau * 138 * v)))
        noise(t, .154, .063, 360, 2250, .006, .079)
      }
      break
    case 'boot':
      noise(0, .19, .24, 39, 665, .006)
      ring(.002, .17, .17, 95, 51, .006)
      noise(.037, .23, .125, 500, 4320, .017)
      noise(.077, .26, .112, 115, 823, .016)
      break
    case 'knock':
      noise(0, .067, .26, 230, 2900)
      ring(0, .21, .27, 172, 153)
      ring(.001, .18, .17, 376, 367)
      ring(.003, .23, .085, 907)
      noise(.008, .19, .175, 80, 930)
      break
    case 'pipe':
      ring(0, .76, .14, 703)
      ring(.001, .4, .06, 1043)
      noise(0, .08, .13, 150, 2600)
      ring(.001, .45, .11, 203)
      break
    case 'cough':
      // Two short catches of breath behind thick glass, then an airy inhale.
      for (const t of [0, .30]) {
        noise(t, .37, .172, 210, 1500, .014, .043)
        noise(t + .02, .29, .089, 780, 2550, .042)
        let throat = 0, prior = 0
        layer(t + .015, .34, .105, .026, t ? .038 : .09, v => {
          const pulse = Math.sin(tau * ((t ? 122 : 153) * v - 108 * v * v) + .16 * random())
          const input = Math.tanh(3 * pulse) + .65 * random()
          const hz = 491 + 173 * Math.sin(22 * v)
          const filtered = 2 * .965 * Math.cos(tau * hz / rate) * throat -
            .965 ** 2 * prior + .011 * input
          prior = throat
          throat = filtered
          return Math.tanh(throat) + .53 * input
        })
      }
      noise(.595, .6, .082, 240, 1520, .156)
      break
    case 'end':
      relay(0, .205)
      noise(.014, .38, .2, 40, 520, .009)
      ring(0, .83, .115, 131, 34, .015, .17)
      for (const t of [1, 2, 3]) relay(t, t === 2 ? .084 : .11)
  }
  return buffer
}

// Broad ventilation noise, fluorescent ballast, two slightly different tape
// transports and a pressurizing line. Overlap the ends to mask loop seams.
function ambience(c: AudioContext, bed: Bed) {
  const length = { vent: 5.6, ballast: 3.7, A: 2.8, B: 3.4, air: 2.6 }[bed]
  const size = Math.round(rate * length)
  const fade = Math.round(rate * .14)
  const buffer = c.createBuffer(1, size, rate)
  const pcm = buffer.getChannelData(0)
  let low = 0, mid = 0, high = 0
  for (let i = 0; i < size + fade; i++) {
    const t = i / rate
    const n = random()
    low += (n - low) * .017
    mid += (n - mid) * .098
    high += (n - high) * .57
    let value: number
    if (bed === 'vent') {
      value = (.72 + .18 * Math.sin(t * 2.2) + .1 * Math.sin(t * 37)) *
        (2.1 * low + .41 * (mid - low) + .093 * Math.sin(tau * 72 * t + .43 * Math.sin(t * 3)))
    } else if (bed === 'ballast') {
      const phase = tau * 120 * t
      value = (.84 + .1 * Math.sin(t * 31) + .05 * n) *
        (.17 * Math.sin(phase / 2) + .12 * Math.sin(phase) + .036 * Math.sin(phase * 8) +
          .17 * (high - mid) * Math.cos(phase))
    } else if (bed === 'air') {
      value = .48 * (high - low) + .28 * mid
    } else {
      const spin = bed === 'A' ? 1.76 : 2.32
      const drive = bed === 'A' ? 184 : 258
      const rub = Math.cos(tau * spin * t)
      value = .14 * Math.sin(tau * drive * t + .28 * rub) + .56 * mid +
        (.09 + .17 * Math.max(0, rub) ** 6) * (high - mid)
    }
    if (i < size) pcm[i] = value
    else {
      const u = (i - size) / fade
      pcm[i - size] = value * (1 - u) + pcm[i - size] * u
    }
  }
  return buffer
}

export class LabAudio {
  private context?: AudioContext
  private master?: GainNode
  private bus?: GainNode
  private beds = new Map<Bed, Loop>()
  private samples = new Map<Effect, AudioBuffer>()
  private shotSounds = new Set<AudioBufferSourceNode>()
  private dialogue?: Dialogue
  // Undefined while preparing, null when falling back to the animation clock.
  private shotStart?: number | null
  private waiting = 0
  private closed = false
  private paused = false
  private level = .8
  private last = -1
  private nextPipe = 0
  private stride = .4
  private side = 1
  private steps = new Map<Slot, Step>()
  private wallPan = 0
  private previousRoom = 0
  private previousClock = 0

  get volume() { return this.level }
  set volume(value: number) {
    this.level = Number.isFinite(value) ? clamp(value) : 0
    if (this.master && this.context)
      this.master.gain.setTargetAtTime(this.level, this.context.currentTime, .012)
  }

  unlock() {
    if (this.closed || typeof AudioContext === 'undefined') return
    try {
      if (!this.context) {
        const c = this.context = new AudioContext()
        const master = this.master = c.createGain()
        const bus = this.bus = c.createGain()
        master.gain.value = this.level
        master.connect(c.destination)
        bus.connect(master)
        this.dialogue = new Dialogue(c, master, bus)
        // Asymmetric reflections off two concrete walls. Feedback is filtered
        // on each round trip and does not require a real-time convolution.
        for (const side of [-1, 1]) {
          const delay = c.createDelay(.1)
          const filter = c.createBiquadFilter()
          const level = c.createGain()
          const pan = c.createStereoPanner()
          delay.delayTime.value = side < 0 ? .039 : .061
          filter.frequency.value = 2600
          level.gain.value = .25
          pan.pan.value = side * .72
          bus.connect(delay).connect(filter).connect(level).connect(pan).connect(master)
          level.connect(delay)
        }
        for (const bed of ['vent', 'ballast', 'A', 'B', 'air'] as const) {
          const src = c.createBufferSource()
          src.buffer = ambience(c, bed)
          src.loop = true
          const gain = c.createGain()
          const pan = c.createStereoPanner()
          gain.gain.value = 0
          src.connect(gain).connect(pan).connect(bus)
          this.beds.set(bed, { pan, level: gain.gain })
          src.start()
        }
      }
      if (!this.paused && this.context.state !== 'running') void this.context.resume().catch(() => {})
    } catch {
      // A blocked or unavailable audio context must never block puzzle progress.
      this.dispose()
    }
  }

  pause(paused: boolean) {
    if (this.closed || this.paused === paused) return
    this.paused = paused
    this.last = -1
    if (!this.context) return
    if (paused) void this.context.suspend().catch(() => {})
    else void this.context.resume().catch(() => {})
  }

  private play(key: Effect, pan = 0, gain = 1, delay = 0, film = false) {
    const c = this.context
    if (!c || !this.bus || this.paused || !this.level || c.state === 'closed') return
    let clip = this.samples.get(key)
    if (!clip) {
      clip = effect(c, key)
      this.samples.set(key, clip)
    }
    const src = c.createBufferSource()
    src.buffer = clip
    src.playbackRate.value = 1 + (key === 'boot' ? .12 : .032) * random()
    const stereo = c.createStereoPanner()
    stereo.pan.value = pan
    const level = c.createGain()
    level.gain.value = gain
    src.connect(level).connect(stereo).connect(this.bus)
    if (film) {
      this.shotSounds.add(src)
      src.onended = () => this.shotSounds.delete(src)
    }
    const base = film && this.shotStart != null ? this.shotStart + .18 : c.currentTime
    src.start(base + delay)
  }

  cue(key: Cue) {
    this.play(key, key === 'cough' ? this.wallPan : 0)
  }

  knock(count: number, late = false, film = false) {
    for (let i = 0; i < Math.min(4, count); i++)
      this.play('knock', film ? (late ? .32 : -.24) : this.wallPan, .9 + .06 * random(),
        .05 + beatTime(i, count, late), film)
  }

  private shot(sound: Sound | undefined, first: number) {
    if (!sound) return
    if (sound === 'two' || sound === 'knock') return this.knock(sound === 'two' ? 2 : first, false, true)
    if (sound === 'three' || sound === 'reply') return this.knock(sound === 'three' ? 3 : first + 1, true, true)
    if (sound === 'tick') {
      for (let i=0;i<4;i++) this.play('click', 0, .94, .1 + i, true)
      return
    }
    this.play(sound === 'relay' ? 'click' : sound, sound === 'cough' ? .46 : 0, .79, 0, true)
  }

  cut(shot?: Shot, next?: Shot) {
    for (const src of this.shotSounds) src.stop()
    this.shotSounds.clear()
    this.dialogue?.stop()
    if (this.level) this.dialogue?.prepare(shot?.voice, next?.voice)
    else this.dialogue?.prepare()
    this.shotStart = undefined
    this.waiting = 0
  }

  // The same clock schedules speech, the first knock at .23 s, and all
  // subsequent animation frames. Suspending the context freezes them together.
  shotElapsed(shot: Shot, first: number, elapsed: number, dt: number) {
    const c = this.context
    if (!c || this.shotStart === null) return elapsed + dt
    if (this.shotStart === undefined) {
      const clip = this.dialogue?.recording(shot.voice)
      if (this.level && (c.state !== 'running' || clip === undefined)) {
        this.waiting += dt
        if (this.waiting < 1.8) return 0
      }
      if (c.state !== 'running') {
        this.shotStart = null
        return elapsed + dt
      }
      this.shotStart = c.currentTime
      this.waiting = 0
      if (clip) this.dialogue?.play(clip, shot.speaker, this.shotStart + voiceLead)
      this.shot(shot.sound, first)
      return 0
    }
    const time = c.currentTime - this.shotStart
    if (time > elapsed) {
      this.waiting = 0
      return time
    }
    // A device interruption or rejected resume must not trap the player.
    this.waiting += dt
    if (this.waiting < 1.8) return elapsed
    this.cut()
    this.shotStart = null
    return elapsed + dt
  }

  update(sim: Simulation, pose: Pose, speed: number) {
    const c = this.context
    if (!c || this.paused || c.state !== 'running') return
    const now = c.currentTime
    if (!sim.ending && this.last >= 0 && now - this.last < .032 && this.previousRoom === sim.room) return
    const dt = this.last < 0 ? 0 : Math.min(.16, now - this.last)
    this.last = now
    const moved = sim.time - this.previousClock
    if (this.previousRoom !== sim.room || moved < 0 || moved > .35) {
      this.steps.clear()
      this.stride = .38
      this.nextPipe = now + 9 + Math.random() * 13
    }
    this.previousRoom = sim.room
    this.previousClock = sim.time

    const sin = Math.sin(pose.yaw), cos = Math.cos(pose.yaw)
    function source(x: number, z: number) {
      const dx = x - pose.x, dz = z - pose.z
      const d = Math.sqrt(dx * dx + dz * dz + .6)
      return {
        pan: .88 * (dx * cos - dz * sin) / d,
        gain: (.92 - .17 * (dx * sin + dz * cos) / d) / (.85 + .17 * d),
      }
    }
    const deck = sim.room < 4 ? source(-2, -2) : source(0, -1.6)
    this.wallPan = deck.pan
    const mix = (id: Bed, level: number, pan: number) => {
      const bed = this.beds.get(id)!
      bed.level.setTargetAtTime(level, now, id === 'vent' ? .24 : .07)
      bed.pan.pan.setTargetAtTime(pan, now, .08)
    }
    const stop = sim.ending ? 1 : sim.held === 'stop' ? sim.progress : 0
    mix('vent', (sim.room === 4 ? .043 : .089) * clamp(1.65 - 2 * stop), -.21 * cos)
    mix('ballast', .061 * clamp(1 - 2 * stop), .23 * cos)
    mix('air', sim.room === 3 && sim.airTime >= 0 && !sim.doorOpen ? (sim.locked ? .044 : .148) : 0, -.38 * cos)
    for (const slot of ['A', 'B'] as const) {
      const echo = sim.ending ? null : sim.echo(slot)
      mix(slot, echo ? .092 * deck.gain : 0, .58 * deck.pan + (slot === 'A' ? -.42 : .42) * cos)
      if (!echo || sim.room === 4) {
        this.steps.delete(slot)
        continue
      }
      const step = this.steps.get(slot)
      if (!step) {
        this.steps.set(slot, { ...echo, stride: .4 })
        continue
      }
      const distance = Math.hypot(echo.x - step.x, echo.z - step.z)
      step.stride += Math.min(distance, .72)
      const remote = source(echo.x, echo.z)
      if (step.stride >= .74) {
        this.play('boot', remote.pan, .66 * remote.gain)
        step.stride -= .74
      }
      if (step.held !== echo.held) this.play('button', remote.pan, .74 * remote.gain)
      step.x = echo.x
      step.z = echo.z
      step.held = echo.held
    }
    if (!sim.held && !sim.ending && speed > .1) {
      this.stride += dt * Math.min(speed, 4)
      if (this.stride >= .74) {
        this.play('boot', .12 * this.side, .89)
        this.side *= -1
        this.stride -= .74
      }
    }
    if (sim.room < 4 && now > this.nextPipe) {
      this.play('pipe', .69 * random(), .38)
      this.nextPipe = now + 10 + Math.random() * 18
    }
  }

  dispose() {
    this.closed = true
    this.cut()
    this.dialogue = undefined
    this.samples.clear()
    this.beds.clear()
    this.steps.clear()
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {})
    this.context = undefined
    this.master = undefined
    this.bus = undefined
  }
}
