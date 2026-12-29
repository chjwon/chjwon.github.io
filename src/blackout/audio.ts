import type { Footfall } from './footing'
import { bridgeSteps, collapseCover, collapseHits, eject, landed, missileAt, payphone, releasePoint, shelter, specialistMotorCenter, type Shell } from './mission'
import type { Sound, Mission, Enemy, Event, Point, Gun, GunParts, BreachPod } from './mission'

type Eye = { position: Point; matrixWorld: { elements: ArrayLike<number> } }
type Rocket = Mission['missiles'][number]
type Contact = Extract<Event, { type: 'sound' }>

// Bake each variant once in memory, so mixing a spatial voice still
// costs one source and one panner regardless of the number of layers.
const rate = 24000
const tau = Math.PI * 2
const volume = 0.66
const coachDuck = 0.31
// Sound should never advance the simulation's random stream. In particular
// a muted gun and an audible gun must produce the same recoil and spread.
function noiseStream(seed: number) {
  let value = seed
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0
    return value / 2147483648 - 1
  }
}
const random = noiseStream(24000)
const unit = () => 0.5 + 0.5 * random()
const filterRate = (hz: number) => 1 - Math.exp((-tau * hz) / rate)

class Clip {
  readonly pcm: Float32Array
  constructor(seconds: number, data?: Float32Array, private readonly seed = 0) {
    this.pcm = data ?? new Float32Array(Math.ceil(seconds * rate))
  }

  // Linear attack, optional plateau, then exponential release.
  private layer(at: number, length: number, gain: number, attack: number, hold: number, sample: () => number) {
    const offset = Math.round(at * rate)
    const end = Math.min(this.pcm.length - offset, Math.round(length * rate))
    const rise = Math.max(1, Math.round(attack * rate))
    const release = rise + Math.round(hold * rate)
    const decay = Math.exp(-6 / Math.max(1, end - release))
    let level = gain
    for (let i = 0; i < end; i++) {
      this.pcm[offset + i] += sample() * level * Math.min(1, i / rise)
      if (i >= release) level *= decay
    }
    return this
  }

  // Difference of two one-pole filters, with compensation for narrow bands.
  noise(at: number, length: number, gain: number, low: number, high: number, attack = 0.0003, hold = 0) {
    let a = 0,
      b = 0
    const random = noiseStream(Math.round(this.seed + 13 * low + 923 * high + at * rate))
    const alpha = filterRate(low),
      beta = filterRate(high)
    return this.layer(at, length, gain / Math.sqrt(beta - alpha), attack, hold, () => {
      const white = random()
      a += alpha * (white - a)
      b += beta * (white - b)
      return b - a
    })
  }

  sweep(at: number, length: number, gain: number, from: number, to = from, attack = 0.0006, hold = 0) {
    let phase = 0,
      speed = (tau * from) / rate
    const ratio = Math.pow(to / from, 1 / (length * rate))
    return this.layer(at, length, gain, attack, hold, () => {
      phase += speed
      speed *= ratio
      return Math.sin(phase)
    })
  }

  // The shock front pushes and then pulls. The two lobes have equal
  // area before saturation, limiting offset during sustained fire.
  pressure(at: number, width: number, gain: number) {
    const start = Math.round(at * rate)
    const span = width * rate
    const end = Math.min(this.pcm.length - start, Math.ceil(12 * span))
    let previous = 0
    for (let i = 0; i < end; i++) {
      const peak = (i + 1) * Math.exp(-(i + 1) / span)
      this.pcm[start + i] += (peak - previous) * gain
      previous = peak
    }
    return this
  }

  metal(at: number, gain: number, hz: number) {
    return this.noise(at, 0.057, gain, 950, 8900)
      .sweep(at, 0.086, 0.42 * gain, hz, hz * 0.95)
      .sweep(at + 0.002, 0.139, 0.21 * gain, hz * 2.48, hz * 2.46)
  }
}

// Match the slide and carrier travel in firingMotion. A separate fourth
// recording ends with the action caught open, without a forward strike.
const lockTake = 3
function report(pistol: boolean, muzzle: GunParts['muzzle'], take: number) {
  const shot = new Clip(muzzle === 'suppressor' ? 0.26 : 0.46, undefined, take * 907)
  const rear = (pistol ? 0.014 : 0.0104) + take * 0.00021
  const close = (pistol ? 0.065 : 0.059) + take * 0.00081
  // The sear and pin reach the ear through the frame a little before the
  // main pressure peak. Keep sample zero live even on a very short tap.
  shot
    .pressure(0, 0.00018, pistol ? 0.42 : 0.34)
    .noise(0, 0.0036, 0.4, 2800, 9890, 0.00006)
    .sweep(0, 0.016, 0.112, pistol ? 2910 : 2150, pistol ? 2720 : 2020, 0.00008)
  const brake = muzzle === 'brake'
  if (muzzle === 'suppressor') {
    shot
      .pressure(0.0015, 0.00085, 0.41)
      .noise(0.0015, 0.039, 0.29, 220, 2180, 0.0005)
      .noise(0.0042, 0.035, 0.12, 1180, 4210)
      .pressure(0.006, pistol ? 0.00038 : 0.00063, 0.14)
      .sweep(0.002, 0.044, 0.095, pistol ? 625 : 420, pistol ? 332 : 174)
      .pressure(0.0022, pistol ? 0.00056 : 0.00096, pistol ? 0.29 : 0.38)
      .noise(0.012, 0.062, pistol ? 0.076 : 0.14, 90, 402, 0.0017)
      .noise(0.003, 0.104, 0.36, 90, 790, 0.002)
      .noise(0.031, 0.22, 0.087, 315, 1630, 0.006)
      .sweep(0.002, 0.106, 0.24, pistol ? 245 : 151, 48)
  } else {
    // A compact slide has a short, hard report. The rifle's receiver
    // couples more of the expanding gas and recoil into the low end.
    const width = (pistol ? 0.00053 : 0.00104) * (1 + take * 0.032)
    shot
      .pressure(0.0012, width, 1.62)
      .pressure(0.0012 + width * 3.7, width * 1.76, 0.79)
      .noise(0.0012, 0.021, pistol ? 1.23 : 0.96, 1010, 9630, 0.00009)
      .noise(0.0018, pistol ? 0.048 : 0.061, 1.2, pistol ? 410 : 142, 2420)
      .noise(0.0061, 0.06, 0.38, 530, 3540, 0.00015)
      .noise(0.02, pistol ? 0.092 : 0.135, 0.17, 135, 1400, 0.0017)
      .noise(0.003, pistol ? 0.094 : 0.181, pistol ? 0.71 : 0.85, 41, pistol ? 655 : 410, 0.0013)
      .sweep(0.001, 0.026, 0.39, pistol ? 511 : 365, 73, 0.0002)
      .sweep(0.002, pistol ? 0.103 : 0.163, pistol ? 0.55 : 0.59, pistol ? 238 : 114, pistol ? 97 : 44, 0.0014)
      .noise(0.009, 0.064, 0.39, 960, 6430)
      .noise(0.016, 0.086, 0.29, 287, 3530, 0.0015)
      .noise(0.022, pistol ? 0.121 : 0.184, pistol ? 0.16 : 0.265, 53, 367, 0.007)
      .pressure(0.005, pistol ? 0.00106 : 0.00164, pistol ? 0.29 : 0.54)
      .sweep(0.014, pistol ? 0.086 : 0.14, pistol ? 0.114 : 0.217, pistol ? 181 : 117, 57, 0.004)
      .noise(0.059, 0.401, 0.091, 122, 1270, 0.009)
    if (brake) {
      shot
        .pressure(0.0024, width * 0.5, 1.22)
        .noise(0.0024, 0.033, 0.88, 670, 9350)
        .pressure(0.0069, width, 0.75)
        .noise(0.0069, 0.054, 0.82, 274, 5300)
        .noise(0.015, 0.123, 0.31, 480, 4750, 0.004)
    } else if (!pistol) {
      shot.sweep(0.028, 0.19, 0.153, 91, 40, 0.004).noise(0.075, 0.38, 0.119, 106, 782, 0.012)
    }
  }
  // The small port snap and the spring live in the direct report. The
  // ejected casing is a separate emitter that lands in world coordinates.
  shot
    .metal(rear, pistol ? 0.28 : 0.22, pistol ? 1850 : 1740)
    .noise(rear + 0.003, 0.062, 0.143, 830, 6350)
  if (take === lockTake) {
    shot
      .pressure(rear + 0.003, 0.00046, 0.66)
      .metal(rear + 0.006, 0.55, pistol ? 2540 : 1470)
      .metal(rear + 0.014, 0.29, pistol ? 1450 : 902)
      .pressure(rear + 0.016, 0.00089, 0.31)
      .noise(rear + 0.014, 0.078, 0.21, 206, 1614)
      .sweep(rear + 0.008, 0.125, 0.117, pistol ? 1830 : 1072, pistol ? 1744 : 1024)
  } else {
    shot
      .noise(rear + 0.008, close - rear, 0.137, 2210, 6710, 0.008)
      .noise(close - 0.014, 0.026, 0.135, 792, 3700, 0.009)
      .pressure(close, 0.00067, 0.45)
      .metal(close, pistol ? 0.32 : 0.271, pistol ? 1235 : 745)
      .noise(close, 0.085, 0.19, 125, 1180)
      .metal(close + 0.004, 0.113, 1490)
    if (pistol) shot.sweep(close, 0.13, 0.105, 2263, 1811).metal(close + 0.019, 0.142, 1010)
  }
  const drive = muzzle === 'suppressor' ? 1 : pistol ? 1.18 : 1.34
  for (let i = 0; i < shot.pcm.length; i++) shot.pcm[i] = Math.tanh(shot.pcm[i] * drive) * 0.94
  return shot
}

type Variant = NonNullable<Enemy['role']> | Enemy['kind']
type Part = NonNullable<Contact['part']>
type ProjectorCue = 'shroud' | 'railStop' | 'detent'
type WingCue = 'brakeFold' | 'focusRing'
const isProjectorCue = (cue: Cue) => cue === 'shroud' || cue === 'railStop' || cue === 'detent'
const isWingCue = (cue: Cue) => cue === 'brakeFold' || cue === 'focusRing'

// Each mechanical contact is its own short one-shot. The next actuator
// is heard only if the animation actually reaches it while still on aim.
function shroud(cue: ProjectorCue, heavy: boolean) {
  const pitch = heavy ? 0.71 : 1
  if (cue === 'shroud') {
    const gear = new Clip(0.245)
      .metal(0, 0.243, 1283 * pitch)
      .noise(0.004, 0.097, 0.275, 163, 1310)
      .sweep(0.004, 0.127, 0.103, 319 * pitch, 115 * pitch)
      .noise(0.019, 0.221, 0.162, 816, 3910, 0.024, 0.055)
      .sweep(0.018, 0.208, 0.039, 311 * pitch, 523 * pitch, 0.042, 0.039)
    // The two jaws run at slightly different speeds under load.
    for (const at of [0.014, 0.033, 0.05, 0.065, 0.078, 0.09, 0.101, 0.112, 0.124]) {
      gear.noise(at / pitch, 0.013, 0.206, 413, 3410).noise(at / pitch + 0.004, 0.017, 0.126, 675, 4410)
    }
    return gear
  }
  if (cue === 'railStop') {
    return new Clip(0.259)
      .pressure(0, 0.00048, 0.208)
      .noise(0, 0.114, 0.239, 167, 1189)
      .sweep(0, 0.155, 0.162, 216 * pitch, 78 * pitch)
      .metal(0.005, 0.177, 909 * pitch)
      .metal(heavy ? 0.039 : 0.021, 0.157, 642 * pitch)
      .noise(0.009, 0.231, 0.104, 430, 3170, 0.013)
  }
  return new Clip(0.172)
    .metal(0, 0.26, 1614 * pitch)
    .noise(0, 0.07, 0.26, 711, 5108)
    .metal(0.017 / pitch, 0.284, 1143 * pitch)
    .sweep(0.017 / pitch, 0.14, 0.169, 480 * pitch, 181 * pitch)
    .noise(0.018, 0.113, 0.26, 154, 937)
}

// A round through a duct is followed by individual vanes clipping the
// housing. Increase the interval as the damaged motor sheds speed.
function rotorStrike(take: number) {
  const hz = 1290 + take * 185
  const clip = new Clip(0.606, undefined, 1303 + 197 * take)
    .pressure(0, 0.00047, 0.78)
    .metal(0.001, 0.63, hz)
    .noise(0.002, 0.178, 0.58, 180, 3150)
    .sweep(0.004, 0.269, 0.41, 322, 83)
    .sweep(0.033, 0.507, 0.105, 918 + take * 37, 119, 0.019, 0.062)
    .noise(0.027, 0.49, 0.151, 620, 4840, 0.014, 0.034)
  // Let the worn bearing catch after the initial rifle report.
  let at = 0.047 + take * 0.004
  for (let i = 0; i < 7; i++) {
    const weight = 0.84 - Math.abs(i - 3) * 0.106
    clip
      .metal(at, 0.374 * weight, hz * (i % 2 ? 0.74 : 1.33))
      .noise(at, 0.042, 0.412 * weight, 226, 1563)
      .sweep(at, 0.099, 0.16 * weight, 3022 - i * 118, 2398 - i * 129)
    at += (0.022 + take * 0.001) * 1.34 ** i
  }
  return clip
}

// Complement the short, broadband outgoing crack with a driver discharge.
// The sniper has a taut carbon snap, the heavy a double capacitor dump
// and the interceptor an overloaded motor striking at very close range.
function discharge(frame?: Variant) {
  const pulse = new Clip(0.64)
    .noise(0, 0.087, 0.52, 510, 5620)
    .noise(0.009, 0.28, 0.39, 102, 815)
    .sweep(0.003, 0.142, 0.23, 1562, 231, 0.0004)
  switch (frame) {
    case 'sniper':
      return pulse
        .noise(0, 0.022, 1.08, 1750, 9860)
        .noise(0.004, 0.25, 0.56, 364, 1689)
        .sweep(0, 0.14, 0.28, 460, 61)
        .sweep(0.02, 0.42, 0.138, 2930, 624, 0.005)
    case 'heavy':
      return pulse
        .pressure(0, 0.00102, 0.97)
        .noise(0, 0.039, 0.72, 1310, 8350)
        .noise(0.014, 0.402, 0.61, 72, 523)
        .sweep(0.002, 0.302, 0.47, 186, 41)
        .pressure(0.049, 0.00075, 0.79)
        .noise(0.049, 0.13, 0.48, 628, 4900)
        .sweep(0.049, 0.19, 0.21, 864, 80)
        .noise(0.047, 0.58, 0.201, 83, 670, 0.008)
        .metal(0.092, 0.264, 575)
        .noise(0.135, 0.175, 0.239, 198, 1990)
        .metal(0.156, 0.187, 987)
    case 'interceptor':
      return pulse
        .noise(0.002, 0.153, 0.51, 290, 3130)
        .metal(0.012, 0.34, 860)
        .noise(0.024, 0.354, 0.22, 1290, 6810, 0.021)
        .sweep(0.002, 0.192, 0.25, 235, 51)
    case undefined:
      return pulse.sweep(0.003, 0.215, 0.23, 1280, 121).noise(0.027, 0.234, 0.25, 292, 3500)
    case 'scout':
      return pulse
        .pressure(0, 0.00058, 0.78)
        .noise(0.001, 0.034, 0.573, 1580, 8170)
        .sweep(0.003, 0.215, 0.23, 1280, 121)
        .noise(0.009, 0.319, 0.416, 111, 840)
        .sweep(0.009, 0.249, 0.302, 245, 62)
        .noise(0.027, 0.234, 0.25, 292, 3500)
        .metal(0.061, 0.243, 1011)
        .metal(0.092, 0.166, 1330)
        .noise(0.093, 0.334, 0.15, 246, 2231, 0.004)
  }
}

// The character of the material should survive the report and even
// the loss of the aircraft. Bake it into the front of each take so a
// fatal impact still uses a single spatial voice and a single room send.
function fracture(clip: Clip, lens: boolean, heavy: boolean, seed: number) {
  const tune = 1 + (seed - 1) * 0.043
  const tap = 0.014 + seed * 0.002
  if (lens) {
    // The cover fractures, then individual chips hit the retaining ring.
    // Vary their pitch and shorten the cascade as chips lose energy.
    clip
      .pressure(0, 0.00039, 0.66)
      .noise(0, 0.047, 0.83, 1200, 8750)
      .noise(tap, 0.071, 0.77, 1590, 6800)
      .sweep(0.011, 0.144, 0.19, 1923 * tune, 1710 * tune)
      .sweep(0.019, 0.137, 0.23, 2891, 2786)
      .noise(0.039, 0.196, 0.39, 1730, 6610, 0.009)
    for (let i = 0; i < 11; i++) {
      const hz = 1550 + ((seed * 751 + i * 1413) % 2947)
      const t = 0.026 + 0.00136 * i * i + (hz % 13) * 0.00071
      const gain = 1 - 0.071 * i
      clip
        .noise(t, 0.035 * gain, 0.46 * gain, 1380, 7530)
        .sweep(t, 0.134 * gain, 0.17 * gain, hz, hz * 0.989)
    }
  } else if (heavy) {
    // The thick armour flexes as one piece. Offset the second bearing
    // against the frame so the plate rings through the shot's decay.
    clip
      .pressure(0, 0.00093, 0.91)
      .metal(0, 0.54, 681 * tune)
      .noise(0.002, 0.169, 0.58, 55, 717)
      .sweep(0.004, 0.207, 0.31, 153, 81)
      .sweep(tap, 0.259, 0.269, 412 * tune, 385 * tune, 0.002)
      .sweep(tap, 0.264, 0.173, 728 * tune, 721 * tune)
      .sweep(0.024, 0.249, 0.141, 1457, 1439)
      .metal(0.039, 0.39, 563 * tune)
      .noise(0.05, 0.224, 0.31, 134, 1349, 0.009)
  } else {
    // The thinner fairing buckles twice, then its fasteners chatter.
    clip
      .pressure(0, 0.00062, 0.72)
      .noise(0, 0.082, 0.78, 391, 3800)
      .sweep(0.003, 0.114, 0.34, 383, 106)
      .metal(tap, 0.41, 1111 * tune)
      .noise(tap, 0.129, 0.58, 249, 2130)
      .sweep(tap, 0.139, 0.256, 1179, 651)
      .noise(0.038, 0.077, 0.41, 627, 3620)
      .metal(0.053 + seed * 0.003, 0.32, 872 * tune)
  }
  return clip
}

// No baked floor impact in this clip. Wreckage supplies the real contact
// points and speeds, including when a piece drops onto an elevated slab.
function failure(frame: Variant, lens: boolean) {
  const heavy = frame === 'heavy'
  const clip = fracture(new Clip(0.94), lens, heavy, 1)
    .noise(0.027, 0.065, 0.33, 1890, 8210)
    .noise(0.039, 0.234, 0.66, 109, 2140)
    .noise(0.04, 0.574, 0.58, 35, 369)
    .sweep(0.037, 0.309, 0.48, heavy ? 114 : 154, 35)
    .metal(0.08, 0.239, 1745)
    .noise(0.14, 0.53, 0.126, 1300, 6390, 0.028)
  switch (frame) {
    case 'heavy':
      return clip
        .noise(0.087, 0.54, 0.51, 47, 1264)
        .sweep(0.083, 0.41, 0.37, 95, 33)
        .metal(0.124, 0.254, 429)
        .noise(0.23, 0.63, 0.143, 209, 2270)
    case 'sniper':
      return clip.sweep(0.022, 0.33, 0.182, 2911, 254).metal(0.108, 0.226, 1702).metal(0.156, 0.17, 1842)
    case 'interceptor':
      for (const t of [0.056, 0.081, 0.119, 0.17, 0.241]) clip.metal(t, 0.218 - t * 0.43, 940 - 1570 * t)
      return clip.sweep(0.034, 0.494, 0.22, 792, 105)
    case 'scout':
      return clip.sweep(0.012, 0.214, 0.27, 1460, 176).metal(0.138, 0.132, 1150)
  }
}

type Ground = 'hard' | 'wet' | 'steel'

function landing(part: Part | 'brass', floor: Ground) {
  const weight = part === 'core' ? 1 : part === 'motor' ? 0.63 : part === 'plate' ? 0.39 : 0.24
  const clip = new Clip(0.55)
  if (part === 'brass') {
    // A hollow case rattles on its rim. The wet roadway damps each
    // bounce sooner than the tile, while a steel deck also rings below.
    const wet = floor === 'wet'
    const scale = wet ? 0.74 : 1
    for (const t of [0, 0.091, 0.149, 0.182]) {
      const level = (1 - t * 4.8) * (wet ? 0.042 : 0.071)
      clip
        .metal(t * scale, level, 2465 - t * 1734)
        .sweep(t * scale, 0.117 * scale, level * 0.47, 3862 - t * 1567, 3641 - t * 1732)
        .noise(t * scale, 0.061, level * 0.69, 917, 4136)
    }
    if (floor === 'steel') clip.sweep(0, 0.194, 0.029, 867, 818)
  } else if (part === 'lens') {
    for (const t of [0, 0.014, 0.048, 0.093]) clip.metal(t, 0.169 - t, 2393 + 8133 * t)
  } else if (part === 'plate') {
    clip.metal(0, 0.217, 889).metal(0.068, 0.113, 1346).noise(0.003, 0.235, 0.138, 641, 5310)
  } else {
    clip
      .sweep(0, 0.247, 0.31 * weight, 142 / weight, 44)
      .noise(0, 0.24, 0.47 * weight, 68, 638)
      .metal(0, 0.299 * weight, part === 'core' ? 461 : 755)
      .metal(0.045, 0.147 * weight, 832)
      .noise(0.065, 0.357, 0.16 * weight, 141, 2380)
  }
  if (floor === 'wet') clip.noise(0.006, 0.425, 0.244 * weight, 870, 6810, 0.018)
  if (floor === 'steel') clip.metal(0.004, 0.216 * weight, 687).sweep(0.007, 0.498, 0.189 * weight, 274, 268)
  return clip
}

type StationCue = 'canopy' | 'trip' | 'chain' | 'bank' | 'brake' | 'doors'

// Whole cycles of 60 Hz over a short loop. The actual breaker cue cuts
// the fluorescent buzz even when a slow first frame delays the camera.
function canopy() {
  const bed = new Clip(0.8)
  const white = noiseStream(977)
  let rumble = 0,
    air = 0
  for (let i = 0; i < bed.pcm.length; i++) {
    const n = white()
    rumble += 0.064 * (n - rumble)
    air += 0.34 * (n - air)
    const seam = Math.min(1, i / 240, (bed.pcm.length - 1 - i) / 240)
    const phase = (tau * 60 * i) / rate
    bed.pcm[i] =
      seam * (0.21 * rumble + 0.028 * air) +
      0.015 * Math.sin(phase) +
      0.016 * Math.sin(2 * phase) +
      0.012 * Math.sin(4 * phase) +
      0.007 * Math.sin(6 * phase) +
      0.004 * Math.sin(12 * phase)
  }
  return bed
}

// Distance between wheels controls the rhythm. The train's four 24 m
// coaches each have trucks at +/-7 m. Drive this loop at v / 20 m/s.
function railBuffer(ctx: AudioContext) {
  const clip = new Clip(24 / 20)
  const white = noiseStream(761)
  let rumble = 0,
    air = 0
  for (let i = 0; i < clip.pcm.length; i++) {
    const t = i / rate
    const n = white()
    rumble += 0.029 * (n - rumble)
    air += 0.39 * (n - air)
    const seam = Math.min(1, i / 96, (clip.pcm.length - 1 - i) / 96)
    // Whole cycles across the seam keep the traction buzz continuous.
    clip.pcm[i] =
      seam * (1.02 * rumble + 0.17 * air + 0.032 * n) +
      0.056 * Math.sin(tau * 105 * t) +
      0.019 * Math.sin(tau * 420 * t)
  }
  for (const axle of [0.193, 0.307, 0.893, 1.007]) {
    clip
      .noise(axle, 0.166, 0.34, 77, 781)
      .noise(axle + 0.012, 0.078, 0.14, 512, 2740)
      .sweep(axle + 0.006, 0.127, 0.11, 227, 87)
  }
  const buffer = ctx.createBuffer(1, clip.pcm.length, rate)
  buffer.getChannelData(0).set(clip.pcm)
  return buffer
}

// Match the two exit leaves in hall.ts. Motor speed follows the derivative
// of the smoothstep travel. Offset the two dogs so they don't comb in mono.
const hallTravel = 1.14
// Aim occlusion rays at the runner just inside the collision boundary.
const exitRunner = (side: number) => ({ x: side * 1.104, y: 2.4, z: -24.8 })
function exitLeaf(side: number) {
  const delay = side < 0 ? 0 : 0.017
  const end = hallTravel + delay
  const clip = new Clip(1.58, undefined, side * 1373)
    .metal(delay, 0.4, 846 + 129 * side)
    .noise(delay + 0.003, 0.15, 0.44, 113, 1233)
    .noise(delay + 0.024, 0.47, 0.23, 1470, 5670, 0.021, 0.074)
    .sweep(delay + 0.037, 0.18, 0.17, 188 + 16 * side, 54)
    .noise(0.04, 1.09, 0.22, 65, 650, 0.33, 0.27)
    .noise(0.21, 0.95, 0.11, 335, 3500, 0.25, 0.24)
    .noise(0.794, 0.35, 0.11, 1040, 7020, 0.13, 0.05)
    .metal(end, 0.42, 527 + 43 * side)
    .noise(end, 0.24, 0.63, 61, 824)
    .sweep(end + 0.003, 0.34, 0.24, 135 + 11 * side, 46)
    .metal(end + 0.046, 0.15, 1130 + 83 * side)
  let phase = 0
  for (let i = 0; i < hallTravel * rate; i++) {
    const t = i / (hallTravel * rate)
    const speed = 4 * t * (1 - t)
    phase += (tau / rate) * (46 + (114 + 4 * side) * speed)
    clip.pcm[i] += speed * (0.075 * Math.sin(phase) + 0.026 * Math.sin(phase * 3.07 + side))
  }
  return clip
}

// The frame couples a short impulse into the cabin. On a door the
// panel flexes back against its ribs; the laminated windows stay in
// the gasket, with little cracks travelling out from the strike.
function coachHit(glass: boolean, worn: boolean) {
  const panel = new Clip(0.71, undefined, (glass ? 1143 : 2117) + (worn ? 948 : 0))
    .pressure(0, 0.00051, 0.41)
    .noise(0.001, 0.134, 0.59, 177, 1540, 0.001)
    .noise(0.008, 0.295, 0.32, 70, 417, 0.006)
    .sweep(0.009, 0.33, 0.17, 108, 73, 0.006)
  if (glass) {
    panel
      .noise(0, 0.042, 0.56, 1902, 7361)
      .sweep(0.009, 0.21, 0.113, 736, 663)
      .noise(0.036, 0.24, 0.215, 1173, 6547, 0.007)
      .sweep(0.046, 0.31, 0.054, 2681, 2587, 0.006)
      .sweep(0.092, 0.242, 0.045, 3409, 3358)
      .noise(0.118, 0.17, 0.154, 1841, 6933, 0.012)
      .sweep(0.132, 0.275, 0.044, 1582, 1470)
    const scatter = noiseStream(worn ? 249 : 1156)
    for (let i = 0; i < (worn ? 12 : 7); i++) {
      const t = 0.019 + 0.0032 * i * i + scatter() * 0.006
      const hz = 3574 + scatter() * 1336
      const gain = 0.24 / (1 + i * 0.18)
      panel.noise(t, 0.037, gain, 1411, 7372).sweep(t, 0.114, gain * 0.39, hz, hz * 0.89)
    }
  } else {
    panel
      .metal(0, 0.33, 911)
      .sweep(0.003, 0.273, 0.26, 279, 137)
      .sweep(0.011, 0.251, 0.15, 476, 345)
      .noise(0.056, 0.154, 0.314, 231, 1703, 0.003)
      .sweep(0.059, 0.382, 0.118, 166, 224)
      .metal(0.082, 0.143, 617)
      .noise(0.113, 0.318, 0.125, 67, 515)
  }
  // Below the repair threshold the loosened frame slips once more.
  if (worn) {
    panel
      .noise(0.105, 0.286, 0.13, 121, 1223, 0.045)
      .noise(0.159, 0.146, 0.201, 272, 2343, 0.003)
      .sweep(0.161, 0.304, 0.074, 196, 118)
      .sweep(0.166, 0.288, 0.039, 628, 567)
      .metal(0.203, 0.127, 716)
      .noise(0.224, 0.31, 0.078, 146, 2431, 0.012)
      .metal(0.255, 0.067, 1125)
      .metal(0.331, 0.066, 763)
      .noise(0.333, 0.36, 0.106, 84, 810)
  }
  return panel
}

// The field clamp meets the panel at 140 ms and locks at 460 ms.
// Put the contacts inside one buffer so neither timing depends on FPS.
function coachPatch() {
  const tool = new Clip(0.86)
    .metal(0, 0.17, 1583)
    .noise(0.004, 0.149, 0.28, 548, 2672, 0.031, 0.012)
    .noise(0.035, 0.109, 0.18, 128, 719, 0.031)
    .pressure(0.14, 0.00061, 0.33)
    .noise(0.14, 0.183, 0.57, 123, 913)
    .sweep(0.141, 0.236, 0.29, 152, 69)
    .metal(0.143, 0.319, 514)
    .noise(0.176, 0.332, 0.11, 1641, 6802, 0.029, 0.109)
    .noise(0.184, 0.271, 0.099, 261, 1644, 0.014, 0.132)
    .metal(0.46, 0.348, 786)
    .noise(0.46, 0.147, 0.43, 271, 1791)
    .sweep(0.465, 0.266, 0.193, 223, 107)
    .metal(0.489, 0.116, 1511)
    .noise(0.496, 0.352, 0.142, 1150, 5214, 0.027, 0.044)
  // The drive slows under load. A short arc spits as the valve vents.
  for (let i = 0; i < 10; i++) {
    const t = 0.186 + 0.013 * i + 0.0016 * i * i
    const g = 0.73 + i * 0.038
    tool
      .noise(t, 0.033, g * 0.285, 421, 4762)
      .sweep(t, 0.057, g * 0.142, 257, 153)
      .sweep(t, 0.038, g * 0.069, 967 + (i % 2) * 318, 870)
  }
  for (const t of [0.484, 0.521, 0.548, 0.558, 0.601, 0.643]) tool.noise(t, 0.034, 0.126, 2417, 8751)
  return tool
}

function effect(name: Cue, detail: Detail = {}, take = 0): Clip {
  switch (name) {
    case 'deflect':
      // A tangential spark forks across the shield. The arc rises
      // briefly, then breaks into short discharges instead of a whistle.
      return new Clip(0.32, undefined, take * 337)
        .noise(0, 0.031, 0.63, 1650, 8120)
        .sweep(0.001, 0.045, 0.127, 761, 1690 + 71 * take)
        .noise(0.007, 0.142, 0.39, 440, 2170, 0.005)
        .noise(0.012, 0.043, 0.27, 1901, 6970)
        .sweep(0.014, 0.069, 0.106, 1393, 3883, 0.003)
        .noise(0.024, 0.032, 0.32, 2913, 9480)
        .noise(0.029, 0.22, 0.146, 1380, 8910, 0.009)
        .sweep(0.034, 0.072, 0.085, 1731 + take * 171, 3190, 0.005)
        .noise(0.041 + take * 0.004, 0.024, 0.31, 1500, 9700)
        .noise(0.051, 0.24, 0.21, 1820, 8135, 0.024)
        .noise(0.073 - take * 0.007, 0.047, 0.15, 2414, 9531)
        .noise(0.099 + take * 0.013, 0.028, 0.098, 2030, 6431)
    case 'core':
      // The lens gives way, coolant vents, then the actuator drops out.
      return new Clip(0.47, undefined, take * 173)
        .metal(0, 0.47, 1273 + 89 * take)
        .noise(0, 0.048, 0.54, 2470, 9820)
        .noise(0.002, 0.17, 0.7, 103, 1691)
        .sweep(0.003, 0.22, 0.44, 243, 48)
        .sweep(0.004, 0.124, 0.21, 2380, 410 + 70 * take)
        .noise(0.022, 0.29, 0.27, 421, 5170, 0.015)
        .sweep(0.024, 0.332, 0.33, 141 + take * 12, 36, 0.011)
        .noise(0.028 + take * 0.004, 0.044, 0.31, 1580, 7650)
        .metal(0.057, 0.259, 643)
        .noise(0.078, 0.195, 0.23, 1120, 7760, 0.008)
        .noise(0.082, 0.36, 0.134, 133, 1108, 0.013)
    case 'fracture': {
      // Sync the shear pin, latch and cowl to the first turbine release.
      const shell = new Clip(1.69)
        .metal(0, 0.53, 1581)
        .noise(0.002, 0.129, 0.91, 204, 7430)
        .sweep(0, 0.247, 0.48, 181, 53)
        .metal(0.035, 0.42, 683)
        .sweep(0.048, 0.37, 0.21, 370, 1140, 0.073)
        .noise(0.145, 0.21, 0.71, 318, 6270)
        .sweep(0.145, 0.623, 0.56, 131, 32, 0.006)
        .noise(0.146, 0.71, 0.68, 43, 583, 0.009)
        .noise(0.152, 1.19, 0.28, 803, 6480, 0.052, 0.21)
        .sweep(0.173, 0.86, 0.152, 773, 89, 0.018)
        .noise(1.146, 0.53, 0.22, 88, 672, 0.013)
      for (const t of [0.167, 0.241, 0.324, 0.549, 0.806]) shell.metal(t, 0.32 - 0.24 * t, 1376 - t * 966)
      return shell
    }
    case 'escortLock':
      // Two brief radio squelches come from the shooter threatening the
      // evacuees. Only a lock on the player drives the continuous servo.
      return new Clip(0.272)
        .noise(0, 0.119, 0.142, 840, 4580)
        .sweep(0.004, 0.117, 0.149, 1437, 998, 0.004, 0.012)
        .noise(0.095, 0.135, 0.149, 850, 4190)
        .sweep(0.1, 0.156, 0.161, 1410, 923, 0.004, 0.015)
    case 'shroud':
    case 'railStop':
    case 'detent':
      return shroud(name, detail.variant === 'heavy')
    case 'brakeFold':
      // The last pair of vanes closes under load as the Kite commits.
      // Keep the pressure transient short. The moving rotor carries on.
      return new Clip(0.249)
        .pressure(0, 0.00075, 0.42)
        .noise(0, 0.116, 0.42, 141, 1600)
        .metal(0.002, 0.273, 711)
        .metal(0.016, 0.312, 812)
        .sweep(0.015, 0.157, 0.195, 224, 78)
        .noise(0.019, 0.22, 0.19, 650, 3450, 0.022, 0.011)
    case 'focusRing':
      // The two aperture blades close. Fine teeth run faster towards
      // the end of the throw. There is no predicted discharge in the tail.
      return new Clip(0.189)
        .noise(0, 0.145, 0.256, 731, 4690)
        .metal(0, 0.196, 2332)
        .metal(0.023, 0.156, 2012)
        .sweep(0.002, 0.184, 0.114, 1324, 2156, 0.022, 0.022)
        .noise(0.042, 0.04, 0.193, 2310, 6440)
        .noise(0.058, 0.032, 0.143, 2320, 6310)
        .noise(0.071, 0.025, 0.129, 2530, 6380)
    case 'lock':
      // Keep both timbre and rhythm identifiable on a mono speaker.
      // A low, accelerating clutch contrasts with two high lens clicks.
      if (detail.variant === 'interceptor') {
        return new Clip(0.292)
          .metal(0, 0.22, 714)
          .noise(0, 0.125, 0.189, 194, 1388)
          .metal(0.061, 0.199, 852)
          .metal(0.101, 0.158, 922)
          .sweep(0.003, 0.254, 0.12, 236, 804, 0.012, 0.058)
          .sweep(0.007, 0.223, 0.058, 453, 1644, 0.021, 0.029)
          .noise(0.041, 0.246, 0.137, 652, 3036, 0.048, 0.019)
      }
      if (detail.variant === 'sniper') {
        return new Clip(0.305)
          .metal(0, 0.189, 2265)
          .noise(0, 0.122, 0.157, 1236, 6498)
          .sweep(0.001, 0.119, 0.138, 2050, 1730, 0.003, 0.025)
          .metal(0.112, 0.173, 2496)
          .sweep(0.113, 0.189, 0.127, 1850, 2551, 0.003, 0.021)
          .noise(0.127, 0.156, 0.14, 812, 4587, 0.005)
      }
      if (detail.variant === 'scout' || detail.variant === 'heavy') {
        const pitch = detail.variant === 'heavy' ? 0.69 : 1
        return new Clip(0.176)
          .noise(0, 0.121, 0.148, 503, 2843)
          .sweep(0.001, 0.121, 0.103, 1183 * pitch, 1541 * pitch, 0.003)
          .sweep(0.005, 0.096, 0.046, 2134 * pitch, 1948 * pitch, 0.004)
          .metal(0.003, 0.159, 1733 * pitch)
      }
      return new Clip(0.259)
        .noise(0, 0.171, 0.17, 809, 4060, 0.008)
        .sweep(0.003, 0.22, 0.161, 664, 1758, 0.034, 0.015)
        .sweep(0.012, 0.17, 0.085, 944, 1766, 0.027)
    case 'podLaunch':
      // The recoil and pneumatic hiss stay on the carrier. The impeller
      // below follows the projectile independently, including past cover.
      return new Clip(0.52)
        .metal(0, 0.45, 764)
        .noise(0.008, 0.213, 0.68, 120, 1150)
        .sweep(0.008, 0.27, 0.41, 218, 39)
        .noise(0.031, 0.43, 0.37, 510, 5570, 0.009, 0.031)
        .sweep(0.029, 0.318, 0.154, 228, 716, 0.038, 0.012)
        .metal(0.115, 0.175, 566)
    case 'podClamp':
      // Three quick catches seat under load, then a slower ratchet.
      return new Clip(0.45)
        .noise(0, 0.162, 0.5, 180, 3380)
        .sweep(0.002, 0.23, 0.317, 172, 62)
        .metal(0.006, 0.413, 1320)
        .metal(0.042, 0.343, 1677)
        .metal(0.071, 0.268, 1125)
        .sweep(0.043, 0.259, 0.16, 974, 206, 0.01)
        .noise(0.124, 0.15, 0.245, 356, 2520)
        .metal(0.195, 0.203, 750)
    case 'podTick':
      // A single piezo pulse per simulation beat. Never bake future
      // ticks into the tail, as a knife strike can cut the fuse early.
      return new Clip(0.105)
        .noise(0, 0.022, 0.135, 1700, 6540)
        .sweep(0.002, 0.09, 0.167, 1810, 1661, 0.002, 0.018)
        .sweep(0.004, 0.074, 0.069, 3683, 3572, 0.001, 0.014)
    case 'podBreak':
      // A cracking shell and collapsing motor, then the relieved spring
      // rings out after the loudest part of the player's shot has passed.
      return new Clip(0.54)
        .noise(0, 0.088, 0.43, 1930, 9570)
        .noise(0.004, 0.218, 0.39, 280, 2740)
        .metal(0.009, 0.33, 1961)
        .sweep(0.013, 0.321, 0.15, 793, 92, 0.003)
        .metal(0.052, 0.277, 1431)
        .noise(0.062, 0.245, 0.198, 1570, 8150, 0.024)
        .sweep(0.096, 0.191, 0.15, 1850, 2170, 0.009, 0.008)
        .sweep(0.112, 0.186, 0.096, 3338, 3584, 0.002)
        .metal(0.116, 0.251, 2010)
        .metal(0.175, 0.158, 2331)
        .metal(0.288, 0.097, 842)
    case 'podBlast':
      // Short, directed impact. The structure answers with a lower,
      // delayed thump. Leave space above the tail for further warnings.
      return new Clip(1.18)
        .noise(0, 0.084, 0.738, 1480, 7900)
        .noise(0.003, 0.31, 0.862, 163, 1730)
        .sweep(0.005, 0.32, 0.65, 184, 37)
        .noise(0.038, 0.89, 0.79, 38, 362, 0.018)
        .sweep(0.056, 0.74, 0.383, 83, 29, 0.009)
        .metal(0.093, 0.293, 596)
        .noise(0.161, 0.81, 0.203, 490, 2800, 0.017)
        .metal(0.26, 0.126, 1098)
        .metal(0.392, 0.082, 1425)
    case 'brass':
      return landing('brass', detail.floor ?? 'hard')
    case 'slap':
      return new Clip(0.206)
        .noise(0, 0.056, 0.462, 206, 2540)
        .noise(0.006, 0.135, 0.318, 82, 769)
        .noise(0.008, 0.144, 0.143, 864, 6580, 0.002)
    case 'canopy':
      return canopy()
    case 'trip': {
      const contacts = new Clip(0.61).noise(0, 0.5, 0.052, 730, 3760, 0.33)
      for (let i = 0; i < 5; i++) contacts.metal(0.178 + i * 0.057, 0.039 + i * 0.012, 1410 - i * 121)
      return contacts
    }
    case 'chain': {
      // A short run of loose links, then the weight of the luminaire
      // on its tether, and a smaller strike on the return swing.
      const links = new Clip(1.29)
        .noise(0, 0.31, 0.28, 96, 760, 0.003)
        .noise(0.004, 0.13, 0.23, 630, 3850)
        .sweep(0, 0.37, 0.12, 254, 151)
      for (const [hz, level] of [
        [341, 0.107],
        [791, 0.074],
        [1254, 0.045],
        [2093, 0.026],
      ]) {
        links.sweep(0.003, 1.14, level, hz, hz * 0.994).sweep(0.4, 0.88, level * 0.54, hz, hz * 1.007)
      }
      return links
        .metal(0.017, 0.17, 1044)
        .metal(0.046, 0.105, 1631)
        .metal(0.4, 0.119, 1313)
        .metal(0.443, 0.062, 986)
        .metal(0.733, 0.049, 1444)
    }
    case 'bank': {
      const bank = new Clip(1.54)
      // Six metres between bays and a 14 ms/m restoration wave.
      for (let i = 0; i < 10; i++) {
        const at = 0.046 + i * 6 * 0.014
        const weight = 0.179 / (1 + i * 0.25)
        bank
          .metal(at, weight, 810 + ((i * 357) % 552))
          .noise(at + 0.022, 0.2, weight * 0.58, 1800, 7600, 0.007)
          .sweep(at + 0.043, 0.68, weight * 0.109, 240, 240, 0.087, 0.111)
      }
      return bank.metal(0.89, 0.169, 1227).metal(0.948, 0.103, 763).noise(0.922, 0.33, 0.186, 138, 645)
    }
    case 'brake':
      return new Clip(2.38)
        .noise(0, 2.35, 0.132, 157, 1461, 0.61, 0.83)
        .noise(0.045, 2.22, 0.065, 1270, 4340, 0.83, 0.61)
        .sweep(0.21, 1.57, 0.025, 981, 897, 0.46, 0.26)
        .sweep(0.38, 1.43, 0.016, 974, 912, 0.38, 0.21)
        .sweep(0.95, 1.08, 0.021, 1632, 1397, 0.48, 0.12)
        .sweep(1.06, 1.23, 0.052, 117, 54, 0.32, 0.29)
    case 'doors':
      return new Clip(1.51)
        .metal(0, 0.24, 682)
        .noise(0.013, 0.98, 0.23, 632, 4859, 0.024, 0.129)
        .sweep(0.036, 0.91, 0.056, 398, 196, 0.073, 0.47)
        .noise(0.067, 0.89, 0.155, 98, 712, 0.15, 0.51)
        .metal(0.855, 0.19, 834)
        .noise(0.866, 0.41, 0.32, 47, 444)
        .metal(0.93, 0.127, 724)
    case 'blackout':
      // Bus breaker slams open. The transformer winds down behind the arc.
      return new Clip(1.64)
        .noise(0, 0.088, 0.89, 1210, 9810, 0.0001)
        .metal(0.002, 0.54, 605)
        .noise(0.012, 0.48, 0.65, 41, 487, 0.007)
        .sweep(0.003, 0.68, 0.44, 104, 23, 0.006)
        .sweep(0.037, 1.38, 0.23, 126, 29, 0.044, 0.32)
        .sweep(0.034, 0.94, 0.093, 254, 65, 0.003, 0.21)
        .noise(0.081, 0.89, 0.29, 143, 980, 0.032)
        .noise(0.133, 0.17, 0.25, 1700, 8830)
        .metal(0.241, 0.171, 828)
        .metal(0.394, 0.117, 468)
    case 'startup':
      // Ratchet, paired duct motors winding up, then the shutter seats.
      return new Clip(2.65)
        .metal(0.008, 0.25, 933)
        .metal(0.073, 0.19, 670)
        .sweep(0.027, 2.38, 0.102, 48, 152, 0.26, 0.34)
        .sweep(0.095, 2.23, 0.058, 113, 387, 0.41, 0.31)
        .sweep(0.11, 2.24, 0.055, 119, 401, 0.37, 0.31)
        .noise(0.038, 2.49, 0.34, 54, 464, 0.51, 0.25)
        .noise(0.18, 2.29, 0.16, 698, 3110, 0.87, 0.29)
        .sweep(1.51, 0.43, 0.088, 1220, 346, 0.083)
        .metal(1.81, 0.17, 1662)
        .metal(1.87, 0.25, 532)
    case 'short':
      return new Clip(0.68)
        .noise(0, 0.12, 0.58, 2180, 10930, 0.001)
        .sweep(0.009, 0.41, 0.32, 1570, 87, 0.006)
        .noise(0.084, 0.13, 0.32, 2280, 6760)
        .sweep(0.028, 0.58, 0.17, 224, 48, 0.011)
        .metal(0.22, 0.19, 770)
    case 'fuse':
      return new Clip(1.38)
        .noise(0, 0.19, 0.63, 1100, 9640, 0.0002)
        .sweep(0.004, 0.21, 0.26, 415, 61)
        .noise(0.031, 0.23, 0.23, 120, 1870)
        .noise(0.18, 0.16, 0.24, 3100, 8290)
        .noise(0.141, 0.321, 0.101, 433, 2900, 0.091, 0.088)
        .metal(0.284, 0.074, 1587)
        .metal(0.347, 0.102, 1298)
        .metal(0.389, 0.094, 1701)
        .metal(0.429, 0.116, 1392)
        .metal(0.76, 0.084, 2640)
        .metal(0.817, 0.061, 1825)
        .metal(0.948, 0.047, 2801)
    case 'emergency':
      return new Clip(1.14)
        .metal(0.001, 0.37, 653)
        .noise(0.013, 0.35, 0.31, 85, 640)
        .noise(0.076, 0.08, 0.22, 1440, 9340)
        .noise(0.133, 0.093, 0.21, 1490, 8910)
        .sweep(0.117, 0.89, 0.129, 73, 121, 0.19, 0.21)
        .sweep(0.211, 0.7, 0.06, 255, 233, 0.04, 0.37)
        .metal(0.324, 0.18, 939)
        .sweep(0.365, 0.32, 0.081, 832, 840, 0.009, 0.125)
        .sweep(0.647, 0.32, 0.065, 832, 840, 0.009, 0.107)
    case 'ready':
      return new Clip(0.89)
        .noise(0, 0.37, 0.124, 310, 3570, 0.118)
        .metal(0.103, 0.173, 802)
        .noise(0.183, 0.217, 0.31, 367, 4880, 0.048)
        .metal(0.239, 0.36, 620)
        .metal(0.34, 0.294, 1142)
        .noise(0.344, 0.31, 0.307, 72, 790)
        .metal(0.394, 0.191, 2244)
        .noise(0.407, 0.38, 0.121, 320, 1410, 0.037)
    case 'mag':
      return new Clip(0.23).noise(0, 0.22, 0.13, 221, 2120, 0.035).metal(0.054, 0.111, 1280)
    case 'releaseMag':
      return new Clip(0.336).metal(0, 0.19, 1284).metal(0.029, 0.23, 906).noise(0.013, 0.296, 0.19, 276, 2580, 0.026)
    case 'dropMag':
      return new Clip(0.41)
        .metal(0, 0.17, 608)
        .noise(0.001, 0.133, 0.18, 106, 1147)
        .metal(0.108, 0.108, 833)
        .metal(0.161, 0.057, 960)
        .noise(0.137, 0.21, 0.04, 168, 2916)
    case 'seatRifle':
      return new Clip(0.29)
        .noise(0, 0.14, 0.37, 96, 1034)
        .metal(0.003, 0.33, 676)
        .metal(0.027, 0.18, 1588)
        .sweep(0.004, 0.137, 0.162, 132, 57)
    case 'seatPistol':
      return new Clip(0.22).noise(0, 0.092, 0.32, 158, 1631).metal(0.001, 0.26, 843).metal(0.022, 0.18, 1490)
    case 'tug':
      return new Clip(0.21)
        .noise(0.001, 0.15, 0.12, 157, 1790, 0.011)
        .metal(0.022, 0.145, 714)
        .metal(0.053, 0.074, 1650)
    case 'slideClose':
      return new Clip(0.218)
        .metal(0, 0.22, 1776)
        .noise(0.006, 0.064, 0.245, 410, 4620)
        .metal(0.033, 0.36, 1370)
        .noise(0.032, 0.133, 0.331, 95, 1284)
    case 'unholster':
      return new Clip(0.29)
        .noise(0, 0.2, 0.15, 320, 2800, 0.059)
        .noise(0.079, 0.13, 0.08, 1470, 6400, 0.027)
        .metal(0.132, 0.066, 760)
    case 'holster':
      return new Clip(0.22).noise(0, 0.19, 0.16, 250, 2800, 0.033).metal(0.032, 0.115, 840)
    case 'draw':
      return new Clip(0.4)
        .noise(0, 0.27, 0.23, 1900, 8800, 0.041)
        .metal(0.05, 0.21, 1870)
        .sweep(0.049, 0.31, 0.09, 3520, 3550, 0.003)
    case 'swing':
      return new Clip(0.31)
        .noise(0, 0.26, 0.32, 180, 2450, 0.098)
        .noise(0.067, 0.19, 0.21, 1440, 6600, 0.042)
        .sweep(0.052, 0.14, 0.101, 460, 84, 0.051)
    case 'stab':
      return new Clip(0.41).noise(0.025, 0.34, 0.38, 110, 1460, 0.149).noise(0.098, 0.22, 0.21, 1900, 6200, 0.08)
    case 'cut':
      return new Clip(0.39)
        .metal(0, 0.61, 1660)
        .metal(0.014, 0.21, 2110)
        .noise(0.002, 0.19, 0.56, 610, 5300)
        .sweep(0, 0.16, 0.39, 245, 49)
    case 'pistol':
    case 'rifle':
      return report(name === 'pistol', detail.muzzle ?? 'standard', take)
    case 'click':
      return new Clip(0.18).metal(0, 0.23, 1230).metal(0.026, 0.12, 865)
    case 'reload':
      return new Clip(0.39)
        .noise(0, 0.34, 0.176, 225, 2130, 0.033)
        .metal(0.065, 0.174, 1220)
        .noise(0.11, 0.21, 0.082, 1130, 4800, 0.05)
    case 'rack':
      return new Clip(0.38)
        .metal(0, 0.31, 880)
        .noise(0.026, 0.18, 0.29, 490, 4900, 0.025)
        .metal(0.126, 0.38, 1060)
        .noise(0.128, 0.21, 0.34, 64, 630)
    case 'step':
      return new Clip(0.34)
        .noise(0, 0.21, 0.19, 55, 350, 0.006)
        .noise(0.016, 0.17, 0.088, 240, 1850, 0.009)
        .noise(0.058, 0.218, 0.042, 840, 5200, 0.016)
        .sweep(0.018, 0.147, 0.057, 102, 49, 0.004)
    case 'impact':
    case 'critical':
      // Hanging targets give a short, braced clang. A bullseye lets
      // the central plate ring longer, without the drone's glass.
      if (detail.range) {
        const hz = (name === 'critical' ? 1527 : 746) * (0.97 + take * 0.03)
        return new Clip(0.36, undefined, take * 419)
          .pressure(0, 0.00046, 0.67)
          .metal(0, 0.59, hz)
          .sweep(0.008, name === 'critical' ? 0.296 : 0.153, 0.22, hz, 0.979 * hz)
          .metal(0.043, 0.21, 718)
      }
      if (name === 'impact' && detail.part === 'motor') return rotorStrike(take)
      return fracture(new Clip(0.31, undefined, take * 781), name === 'critical', detail.variant === 'heavy', take)
    case 'crush': {
      const hit = new Clip(1.85)
        .sweep(0, 0.32, 0.31, 103, 39)
        .noise(0.001, 0.39, 0.55, 69, 1922)
        .noise(0.015, 0.61, 0.19, 1040, 6800, 0.02)
        .metal(0.024, 0.19, 483)
      for (const t of [0.206, 0.39, 0.48, 0.565, 0.691, 0.82]) {
        hit
          .noise(t, 0.31, 0.17, 68, 1910)
          .sweep(t, 0.19, 0.098, 146, 57)
          .noise(t + 0.05, 0.37, 0.062, 378, 6120, 0.012)
      }
      return hit
    }
    case 'craze':
      return new Clip(0.42)
        .noise(0, 0.049, 0.53, 2360, 9890)
        .metal(0.011, 0.137, 2020)
        .noise(0.021, 0.14, 0.216, 310, 6830)
        .sweep(0.017, 0.221, 0.106, 1923, 1689)
    case 'shatter': {
      // Sheet failure, then a cascade of smaller impacts. Shop glass
      // starts much closer to the floor than a fluorescent fitting.
      const clip = new Clip(1.54)
        .noise(0, 0.18, 0.57, 350, 8200)
        .noise(0.02, 0.37, 0.31, 1840, 10200)
        .sweep(0, 0.098, 0.22, 410, 96)
        .noise(0.225, 0.84, 0.107, 1120, 7000, 0.074)
      for (let i = 0; i < 34; i++) {
        const t = i < 8 ? 0.054 + 0.011 * i : 0.29 + unit() ** 1.5 * 0.86
        const pitch = 1497 + 4350 * unit()
        clip
          .sweep(t, 0.182, 0.061, pitch, pitch * 0.999)
          .sweep(t, 0.07, 0.024, pitch * 1.37)
          .noise(t, 0.027, 0.088, 2510, 10730)
      }
      return clip
    }
    case 'tube': {
      const glass = new Clip(1.72)
        .noise(0, 0.086, 0.63, 2200, 10700)
        .noise(0.012, 0.22, 0.34, 220, 2700)
        .sweep(0.012, 0.16, 0.14, 2370, 842)
      // The first crack travels directly. Loose glass lands on the platform later.
      for (let i = 0; i < 25; i++) {
        const t = i < 9 ? 0.016 + unit() * 0.11 : 0.78 + unit() * 0.64
        const hz = 1560 + unit() * 4080
        glass
          .sweep(t, 0.18, 0.057, hz, hz - 18)
          .sweep(t, 0.083, 0.029, hz * 1.384)
          .noise(t, 0.024, 0.066, 3600, 10900)
      }
      return glass
    }
    case 'clatter':
      return landing(detail.part ?? 'plate', detail.floor ?? 'hard')
    case 'ceramic':
      return new Clip(0.4)
        .noise(0.008, 0.108, 0.32, 1250, 10455)
        .noise(0.051, 0.204, 0.146, 620, 3300)
        .sweep(0.041, 0.15, 0.055, 2081, 1994)
    case 'splash':
      return new Clip(0.54)
        .noise(0.006, 0.12, 0.28, 660, 9970)
        .noise(0.061, 0.43, 0.28, 270, 4680, 0.021)
        .sweep(0.105, 0.089, 0.078, 447, 802)
    case 'ricochet':
      return new Clip(0.47)
        .metal(0.008, 0.27, 1281)
        .sweep(0.021, 0.29, 0.127, 2293, 825)
        .sweep(0.023, 0.24, 0.089, 4640, 1951)
    case 'kill':
      if (detail.variant) return failure(detail.variant, !!detail.lens)
      // A Warden engine tearing away has its own delayed resonances.
      return new Clip(1.44)
        .noise(0, 0.091, 0.54, 1980, 10492)
        .sweep(0.008, 0.46, 0.485, 135, 35, 0.001)
        .noise(0.186, 0.531, 0.212, 1120, 6340)
        .metal(0.66, 0.19, 768)
        .metal(0.81, 0.15, 1293)
        .metal(1.03, 0.098, 1458)
        .noise(0, 0.343, 0.98, 130, 2400)
        .noise(0.023, 0.674, 0.66, 31, 360)
        .sweep(0.014, 0.23, 0.33, 1560, 188)
        .metal(0.072, 0.37, 1745)
        .metal(0.171, 0.17, 2480)
        .metal(0.276, 0.13, 1625)
    case 'warn':
      return new Clip(0.73)
        .sweep(0, 0.66, 0.116, 380, 1390, 0.51, 0.03)
        .sweep(0, 0.6, 0.072, 402, 1390, 0.43, 0.02)
        .noise(0.08, 0.62, 0.097, 790, 3510, 0.43)
    case 'pulse':
      // Capacitor snap followed by the decaying electrical discharge.
      return new Clip(0.68)
        .noise(0, 0.08, 0.36, 2300, 9700)
        .sweep(0.01, 0.41, 0.17, 4800, 339, 0.005, 0.026)
        .sweep(0.09, 0.51, 0.12, 713, 91, 0.015, 0.03)
        .noise(0.12, 0.35, 0.11, 370, 2350, 0.04)
    case 'flyby':
      // The pressure front snaps at closest approach. The hot wake
      // falls in pitch and thins out behind the listener.
      return new Clip(0.24)
        .noise(0, 0.098, 0.19, 2350, 8900, 0.018)
        .sweep(0.004, 0.147, 0.126, 2430, 520, 0.022, 0.009)
        .noise(0.023, 0.026, 0.46, 1520, 9600, 0.0002)
        .noise(0.024, 0.204, 0.32, 360, 2430, 0.003)
        .sweep(0.024, 0.186, 0.077, 1110, 209, 0.003)
    case 'coachHit':
      return coachHit(!!detail.glass, !!detail.worn)
    case 'coachPatch':
      return coachPatch()
    case 'laser':
      return discharge(detail.variant)
    case 'pain':
      return new Clip(0.46)
        .noise(0, 0.29, 0.46, 67, 930)
        .sweep(0.002, 0.24, 0.39, 155, 40, 0.005)
        .noise(0.018, 0.39, 0.19, 1500, 4900, 0.015)
    case 'toss':
      return new Clip(0.57)
        .metal(0.024, 0.148, 2670)
        .metal(0.087, 0.087, 1756)
        .noise(0.157, 0.34, 0.18, 125, 2640, 0.105)
    case 'ignition':
      // One rail at the actual launch time. The other rockets can still
      // be intercepted or cancelled before their motors light.
      return new Clip(0.71)
        .pressure(0, 0.00076, 0.41)
        .metal(0, 0.32, 774)
        .metal(0.014, 0.28, 1390)
        .noise(0.008, 0.22, 0.41, 1360, 7300, 0.024)
        .sweep(0.01, 0.245, 0.22, 97, 52, 0.013)
        .noise(0.018, 0.57, 0.69, 72, 1217, 0.055, 0.083)
        .sweep(0.022, 0.45, 0.154, 141, 782, 0.051, 0.102)
        .sweep(0.062, 0.35, 0.06, 465, 1386, 0.074)
        .noise(0.088, 0.58, 0.31, 1310, 7800, 0.067, 0.032)
    case 'descent': {
      // Flutter of the fins in the slipstream, without the high chirp
      // reserved for proximity. This bed runs only on the downward arc.
      const air = new Clip(1)
      const white = noiseStream(14281)
      let high = 0, low = 0
      for (let i = 0; i < rate; i++) {
        const x = tau * i / rate
        high += 0.59 * (white() - high)
        low += 0.071 * (high - low)
        const flutter = 0.75 + 0.18 * Math.sin(x * 47) + 0.07 * Math.sin(x * 71)
        const edge = Math.min(1, i / 400, (rate - 1 - i) / 400)
        air.pcm[i] = flutter * (0.31 * (high - low) * edge + 0.051 * Math.sin(394 * x + 1.5 * Math.sin(x * 23)))
      }
      return air
    }
    case 'surfaceArc': {
      // Turbulent steam at the leading edge. Integer rotations give
      // the transformer and the modulated contact buzz a seamless loop.
      const loop = new Clip(1)
      const noise = noiseStream(7429)
      let low = 0, high = 0
      for (let i = 0; i < rate; i++) {
        const x = tau * i / rate
        low += 0.09 * (noise() - low)
        high += 0.29 * (low - high)
        const arc = 0.42 + 0.31 * Math.sin(x * 31) + 0.27 * Math.cos(x * 47)
        const edge = Math.min(1, i / 450, (rate - 1 - i) / 450)
        loop.pcm[i] = (low + arc * (low - high)) * edge +
          0.085 * Math.sin(x * 79) + 0.076 * arc * Math.sin(x * 273 + 1.31 * Math.sin(x * 66))
      }
      return loop
    }
    case 'deckPass':
      // Arc and displaced water underfoot as the wave sweeps beneath
      // the player. Leave headroom for the pain or successful clear cue.
      return new Clip(0.52)
        .pressure(0, 0.0013, 0.37)
        .sweep(0, 0.26, 0.31, 146, 42, 0.004)
        .noise(0, 0.39, 0.53, 84, 853, 0.011)
        .noise(0.013, 0.26, 0.28, 1020, 7532, 0.009, 0.014)
        .sweep(0.017, 0.23, 0.067, 2620, 183, 0.006)
        .noise(0.072, 0.41, 0.19, 230, 5460, 0.017)
    case 'shear':
      // A narrowing web tears at its bolt holes under the cutting beam.
      return new Clip(0.79)
        .metal(0, 0.56, 1273)
        .metal(0.021, 0.39, 610)
        .metal(0.031, 0.42, 881)
        .noise(0.007, 0.51, 0.61, 170, 4910, 0.027, 0.039)
        .sweep(0.019, 0.46, 0.26, 154, 34, 0.012)
        .sweep(0.088, 0.59, 0.14, 523, 386, 0.039, 0.105)
        .sweep(0.107, 0.57, 0.093, 578, 433, 0.046, 0.094)
        .noise(0.156, 0.62, 0.47, 70, 451, 0.14, 0.19)
        .noise(0.264, 0.514, 0.32, 421, 2470, 0.156, 0.163)
    case 'truss':
    case 'deckDrop': {
      // Web buckling, a rebound after half a rotation, then scattered
      // fasteners. The smaller service decks ring higher and stop sooner.
      const slab = name === 'deckDrop'
      const pitch = slab ? 179 : 92
      const recoil = Math.PI / (slab ? 16 : 17)
      const crash = new Clip(slab ? 0.89 : 1.39, undefined, pitch)
        .pressure(0, 0.0016, 1.5)
        .noise(0, 0.092, slab ? 0.42 : 1.11, 742, 8301)
        .sweep(0.003, 0.43, 0.71, pitch, 37, 0.002)
        .noise(0.003, 0.421, slab ? 0.66 : 1.39, 121, 1452)
        .noise(0.012, slab ? 0.81 : 1.33, slab ? 0.81 : 1.47, 28, 244, 0.017)
        .metal(slab ? 0.008 : 0.021, slab ? 0.48 : 0.69, 4 * pitch)
        .sweep(0.026, 0.67, slab ? 0.31 : 0.226, pitch * 1.9, pitch * 1.81, 0.004)
        .noise(0.028, 0.61, slab ? 0.24 : 0.46, 741, 5901, 0.032, 0.016)
        .sweep(0.039, 0.41, 0.11, pitch * 4.97, pitch * 4.85, 0.01)
        .metal(recoil, 0.37, pitch * 4.74)
        .noise(recoil, 0.51, 0.48, 64, 1307, 0.004)
        .sweep(recoil, 0.32, 0.28, pitch * 0.95, pitch * 0.59, 0.003)
      if (slab) {
        crash
          .metal(0.057, 0.32, 948)
          .sweep(0.093, 0.435, 0.133, 543, 226, 0.019, 0.046)
          .noise(0.089, 0.54, 0.281, 1310, 7510, 0.037, 0.057)
      } else {
        crash
          .pressure(0.091, 0.0024, 0.91)
          .noise(0.16, 0.96, 0.53, 41, 479, 0.034, 0.041)
          .sweep(0.16, 0.565, 0.17, 108, 46, 0.043)
      }
      const scatter = noiseStream(pitch * 593)
      for (const t of [0.069, 0.12, 0.219, 0.308, 0.396, 0.423, 0.54, 0.69])
        crash.metal(t + scatter() * 0.018, 0.29 - 0.294 * t, 1700 + scatter() * 720)
      return crash
    }
    case 'deckFlex':
      // The sprung jack answers a hard landing under the regular sole.
      return new Clip(0.53)
        .pressure(0, 0.0018, 0.34)
        .sweep(0, 0.237, 0.29, 116, 52, 0.002)
        .noise(0.008, 0.314, 0.39, 43, 1131, 0.003)
        .metal(0.037, 0.21, 782)
        .sweep(0.037, 0.438, 0.126, 267, 259)
        .metal(0.068, 0.18, 971)
        .noise(0.083, 0.306, 0.18, 641, 3925, 0.019)
    case 'unfold':
      // The lock dogs pull free, the hydraulic arms swing down, the
      // carriage hits its stops and the claw braces before the beam.
      return new Clip(1.96)
        .noise(0, 1.86, 0.37, 35, 246, 0.105, 0.78)
        .sweep(0.23, 1.35, 0.14, 68, 156, 0.18, 0.44)
        .noise(0.31, 0.83, 0.186, 816, 5520, 0.096, 0.112)
        .metal(0.49, 0.48, 893)
        .metal(0.53, 0.35, 772)
        .sweep(0.53, 0.181, 0.21, 218, 63)
        .sweep(0.6, 0.58, 0.092, 342, 271, 0.124, 0.14)
        .noise(0.92, 0.59, 0.31, 138, 1241, 0.085, 0.104)
        .metal(1.19, 0.39, 490)
        .metal(1.21, 0.27, 768)
        .noise(1.32, 0.38, 0.23, 810, 6130, 0.021)
        .pressure(1.42, 0.0016, 0.97)
        .sweep(1.42, 0.28, 0.31, 162, 48)
        .noise(1.42, 0.294, 0.46, 142, 870)
        .metal(1.54, 0.48, 517)
        .metal(1.556, 0.42, 915)
        .noise(1.55, 0.31, 0.19, 1670, 5170, 0.027)
    case 'rupture':
      return new Clip(1.31)
        .pressure(0, 0.0012, 0.76)
        .sweep(0, 0.56, 0.25, 1260, 94, 0.009)
        .noise(0.043, 0.61, 0.51, 740, 6310, 0.013)
        .noise(0.051, 1.21, 0.79, 42, 218, 0.073, 0.26)
        .sweep(0.052, 0.96, 0.31, 121, 32, 0.138, 0.071)
    case 'handset':
      // Contact buzz against the wood, relay click and the quiet hiss
      // of the speaker. A one-shot ends before the next cut.
      return new Clip(1.2)
        .sweep(0, 0.18, 0.14, 98, 127, 0.024, 0.09)
        .noise(0, 0.16, 0.092, 220, 520, 0.016, 0.06)
        .noise(0.18, 0.022, 0.25, 1300, 6200)
        .noise(0.188, 0.93, 0.023, 580, 3600, 0.04, 0.45)
    case 'shelter':
      return new Clip(1.29)
        .metal(0, 0.24, 440)
        .sweep(0.014, 0.24, 0.26, 136, 66)
        .noise(0.047, 0.88, 0.18, 117, 1800, 0.062, 0.15)
        .noise(0.052, 0.73, 0.066, 2100, 6311, 0.025)
        .sweep(0.089, 0.68, 0.049, 364, 153, 0.052, 0.154)
        .metal(0.712, 0.093, 612)
        .sweep(0.702, 0.524, 0.19, 103, 47)
    case 'umbrella':
      // Fabric brushing the sleeve, then two ferrules touching.
      return new Clip(0.94)
        .noise(0, 0.68, 0.122, 620, 4264, 0.132, 0.061)
        .noise(0.188, 0.74, 0.082, 134, 2456, 0.055)
        .metal(0.326, 0.053, 2024)
        .metal(0.422, 0.024, 2257)
    case 'shutter':
      // Lever and pin. Then the rams under the deck meet their stops.
      return new Clip(1.84)
        .metal(0, 0.18, 1727)
        .sweep(0.137, 0.124, 0.21, 348, 104)
        .metal(0.224, 0.37, 572)
        .noise(0.251, 0.921, 0.55, 119, 1803, 0.029, 0.362)
        .sweep(0.257, 0.82, 0.166, 41, 109, 0.17, 0.32)
        .sweep(0.794, 0.349, 0.103, 109, 43, 0.055)
        .sweep(1.148, 0.59, 0.48, 94, 32)
        .metal(1.157, 0.23, 362)
        .noise(1.158, 0.388, 0.41, 42, 537)
    case 'transfer':
      return new Clip(4.12)
        .noise(0.001, 3.97, 0.3, 57, 492, 1.7, 1.82)
        .noise(1.101, 2.72, 0.15, 690, 2540, 1.32, 0.86)
        .sweep(0.6, 3.26, 0.121, 58, 84, 1.45, 1.02)
        .sweep(1.31, 2.44, 0.058, 119, 163, 1.38)
        .metal(1.92, 0.15, 653)
    case 'intake':
      // Off-throttle past the viewer, wet brakes and air release.
      return new Clip(3.86)
        .noise(0, 2.97, 0.27, 46, 418, 0.169, 1.739)
        .sweep(0, 3.47, 0.126, 80, 39, 0.071, 1.5)
        .sweep(1.63, 1.23, 0.024, 1247, 831, 0.37, 0.63)
        .noise(2.89, 0.93, 0.34, 417, 2974, 0.052)
        .metal(3.03, 0.134, 514)
    case 'boot':
      // Leather and tread absorb the first heel strike. The metal
      // buckle gives a much lighter, shorter answer at toe contact.
      return new Clip(0.31)
        .noise(0, 0.116, 0.129, 72, 811, 0.006)
        .sweep(0.002, 0.145, 0.132, 131, 62, 0.005)
        .noise(0.051, 0.097, 0.104, 260, 1992, 0.005)
        .noise(0.038, 0.237, 0.052, 534, 3365, 0.042, 0.021)
        .metal(0.091, 0.013, 1187)
        .metal(0.124, 0.009, 1354)
    case 'shoe':
      // Soft soles drag slightly as the injured patients shift their weight.
      return new Clip(0.29)
        .noise(0, 0.156, 0.107, 68, 801, 0.011)
        .sweep(0.003, 0.145, 0.09, 145, 73, 0.008)
        .noise(0.052, 0.223, 0.067, 356, 1744, 0.034, 0.023)
    case 'ramp':
      // A whole deck under load, then the loose plate at the hinge.
      // Keep the high-frequency rattle well below the weight of the step.
      return new Clip(0.45)
        .noise(0, 0.117, 0.114, 147, 1487, 0.006)
        .sweep(0.001, 0.243, 0.126, 113, 89, 0.005)
        .sweep(0.006, 0.38, 0.048, 271, 266, 0.013)
        .metal(0.01, 0.029, 296)
        .metal(0.073, 0.018, 571)
        .noise(0.046, 0.239, 0.088, 452, 1980, 0.022)
    case 'dock':
      // With the doors open, the blower and low engine vibration carry
      // down the aisle. A brief air release dies away under the first step.
      return new Clip(3.92)
        .noise(0, 3.84, 0.069, 39, 228, 0.59, 2.33)
        .noise(0.126, 3.74, 0.027, 170, 1350, 0.78, 1.95)
        .sweep(0.11, 3.78, 0.026, 56, 52, 0.46, 2.23)
        .sweep(0.142, 3.66, 0.011, 111, 108, 0.53, 1.94)
        .noise(0.54, 0.76, 0.048, 482, 2961, 0.074, 0.124)
        .noise(0.57, 0.72, 0.057, 99, 674, 0.083)
    case 'railGrip':
      // A rubber pad catches the rail, glides up the sleeve, and comes
      // gently against the metal bend. Dampen the hollow tube under load.
      return new Clip(0.68)
        .noise(0, 0.095, 0.161, 115, 2097, 0.004)
        .sweep(0.001, 0.107, 0.139, 156, 63)
        .metal(0.007, 0.049, 375)
        .noise(0.023, 0.49, 0.073, 243, 2581, 0.11, 0.31)
        .noise(0.061, 0.287, 0.047, 1082, 5280, 0.082)
        .sweep(0.082, 0.137, 0.017, 711, 814, 0.04)
        .sweep(0.31, 0.084, 0.011, 632, 391, 0.026)
        .noise(0.463, 0.13, 0.124, 177, 1236, 0.008)
        .metal(0.47, 0.019, 404)
    case 'sleeve':
      // Two layers of padded nylon separate as the patient takes his
      // own weight. The buckle settles a little later than the cloth.
      return new Clip(0.57)
        .noise(0, 0.31, 0.134, 309, 3297, 0.057, 0.084)
        .noise(0.072, 0.396, 0.066, 1083, 4315, 0.09, 0.069)
        .noise(0.198, 0.164, 0.119, 174, 1598, 0.038)
        .metal(0.281, 0.037, 990)
        .metal(0.311, 0.022, 1265)
    case 'wiper':
      // The linkage takes up play at reversal. A soft rubber scrape and
      // a narrow hiss follow the blade for one 610 ms stroke.
      return new Clip(0.61)
        .noise(0, 0.087, 0.133, 91, 498, 0.003)
        .sweep(0.005, 0.08, 0.036, 209, 103, 0.005)
        .noise(0.016, 0.56, 0.117, 253, 1703, 0.14, 0.24)
        .noise(0.051, 0.48, 0.038, 1376, 4460, 0.15, 0.27)
        .sweep(0.02, 0.134, 0.009, 389, 522, 0.042)
        .noise(0.529, 0.08, 0.082, 150, 519, 0.012)
    case 'touchGlass':
      // Close fabric against wet safety glass and the rubber finger pads
      // seating one by one. Leave the first spoken syllable uncovered.
      return new Clip(0.72)
        .noise(0, 0.24, 0.093, 360, 2540, 0.098, 0.076)
        .sweep(0.202, 0.18, 0.17, 116, 58)
        .noise(0.205, 0.095, 0.12, 82, 950, 0.002)
        .sweep(0.24, 0.086, 0.04, 357, 302)
        .noise(0.281, 0.069, 0.058, 257, 1700, 0.004)
        .noise(0.322, 0.198, 0.039, 429, 3921, 0.014)
    case 'pane':
      return new Clip(0.64)
        .noise(0, 0.108, 0.143, 188, 1250, 0.003)
        .sweep(0.005, 0.28, 0.156, 191, 121, 0.003)
        .sweep(0.01, 0.167, 0.063, 396, 368)
        .noise(0.076, 0.533, 0.062, 312, 1866, 0.037)
    case 'knock': {
      const shutter = new Clip(3.75)
      for (const t of [0.22, 0.43, 0.64, 1.16, 1.68, 2.2, 2.9, 3.11, 3.32]) {
        const length = t > 1 && t < 2.5 ? 0.36 : 0.14
        shutter.metal(t, 0.15, 670).noise(t, length, 0.45, 77, 1110, 0.002).sweep(t, length, 0.25, 173, 126)
      }
      return shutter
    }
    case 'toeOff':
      // Load leaves the sole and the toe peels free of the wet surface.
      return new Clip(0.209)
        .pressure(0, 0.0011, 0.19)
        .noise(0, 0.151, 0.29, 71, 509, 0.004)
        .sweep(0.004, 0.15, 0.096, 119, 62, 0.002)
        .noise(0.008, 0.188, 0.142, 504, 3820, 0.017)
        .noise(0.021, 0.097, 0.072, 1780, 7412, 0.012)
    case 'airLatch':
      // The moment the foot leaves its support the latch opens. Cut
      // the pressure rise short if the second press follows immediately.
      return new Clip(0.283)
        .metal(0, 0.174, 1137)
        .metal(0.013, 0.092, 1706)
        .noise(0.008, 0.264, 0.13, 403, 3680, 0.056, 0.019)
        .noise(0.037, 0.194, 0.096, 1503, 5980, 0.053)
        .sweep(0.007, 0.184, 0.044, 273, 546, 0.033, 0.018)
        .sweep(0.028, 0.151, 0.026, 477, 971, 0.026)
    case 'boost':
      // Valve strike, a short pressure front and two staggered nozzles.
      // The upper harmonics die first as the jets move below the ear.
      return new Clip(0.512)
        .pressure(0, 0.0013, 0.48)
        .metal(0.001, 0.223, 718)
        .noise(0.003, 0.078, 0.31, 342, 6912, 0.002)
        .sweep(0.003, 0.211, 0.243, 124, 37, 0.004)
        .noise(0.004, 0.385, 0.411, 73, 1078, 0.013, 0.044)
        .metal(0.014, 0.196, 1001)
        .noise(0.015, 0.228, 0.271, 987, 5910, 0.013, 0.014)
        .sweep(0.024, 0.23, 0.083, 341, 601, 0.043, 0.014)
        .noise(0.046, 0.427, 0.24, 234, 2490, 0.043, 0.02)
        .noise(0.094, 0.398, 0.21, 53, 492, 0.052)
    case 'rebound':
      // The sole already supplies the initial surface contact. The
      // damper bottoms out beneath it and then vents through the heel.
      return new Clip(0.308)
        .pressure(0, 0.002, 0.243)
        .sweep(0.001, 0.228, 0.186, 96, 45, 0.004)
        .noise(0.005, 0.191, 0.271, 51, 626, 0.007)
        .metal(0.023, 0.132, 631)
        .noise(0.027, 0.277, 0.171, 650, 4301, 0.029)
        .noise(0.042, 0.238, 0.104, 192, 1500, 0.046)
        .metal(0.096, 0.116, 1137)
    case 'waveClear':
      // A dry crackle trails the leading arc as it misses the boots.
      return new Clip(0.374)
        .noise(0, 0.358, 0.284, 262, 2480, 0.052)
        .noise(0.012, 0.172, 0.216, 1528, 7371, 0.033)
        .noise(0.036, 0.034, 0.167, 714, 6529)
        .noise(0.053, 0.049, 0.194, 550, 6140)
        .noise(0.085, 0.051, 0.122, 841, 5590)
        .sweep(0.019, 0.177, 0.067, 879, 177, 0.031)
    case 'surge':
      return new Clip(1.8)
        .sweep(0, 1.26, 0.18, 80, 1200, 0.14, 0.85)
        .sweep(0.032, 1.22, 0.16, 95, 1240, 0.19, 0.81)
        .noise(0.6, 0.95, 0.44, 370, 4800, 0.539)
        .noise(1.21, 0.53, 0.73, 42, 420)
    case 'airburst': {
      // The nose splits first. Keep the falling motor and scattering
      // fragments audible just after the rifle transient, with no deck rumble.
      const split = new Clip(0.59, undefined, 723 + take * 193)
        .noise(0, 0.048, 0.82, 1610, 8830, 0.0002)
        .noise(0.003, 0.196, 0.78, 224, 2560)
        .sweep(0.007, 0.19, 0.48, 290, 63, 0.002)
        .noise(0.019, 0.27, 0.59, 85, 780, 0.012)
        .noise(0.035, 0.29, 0.3, 1190, 7560, 0.017)
        .sweep(0.047, 0.26, 0.18, 1730 + take * 133, 275, 0.008, 0.026)
        .sweep(0.053, 0.29, 0.093, 2521 + take * 217, 418, 0.011, 0.019)
        .noise(0.103, 0.45, 0.24, 410, 2850, 0.026)
      const scatter = noiseStream(727 + take * 1519)
      for (const t of [0.061, 0.11, 0.19, 0.28, 0.395]) {
        split.metal(t + 0.014 * scatter(), 0.26 - t * 0.49, 1680 + 830 * scatter())
      }
      return split
    }
    case 'blast': {
      const boom = new Clip(1.82)
        .noise(0, 0.142, 1, 350, 7800)
        .noise(0.005, 0.52, 1.25, 75, 1600)
        .noise(0.036, 1.64, 0.98, 23, 246, 0.024)
        .sweep(0.011, 0.79, 0.66, 92, 26, 0.016)
        .noise(0.14, 1.2, 0.43, 38, 840, 0.028)
      for (let i = 0; i < 11; i++) boom.metal(0.151 + unit() * 0.89, 0.136 - i * 0.009, 1700 + random() * 1010)
      return boom
    }
    case 'bounce':
      return new Clip(0.28).noise(0, 0.16, 0.36, 74, 570).metal(0, 0.33, 1129)
    case 'releaseStop':
      return new Clip(0.31)
        .noise(0, 0.067, 0.48, 514, 5553)
        .sweep(0.002, 0.081, 0.29, 338, 92)
        .metal(0.024, 0.21, 1404)
        .noise(0.034, 0.21, 0.36, 84, 816)
        .metal(0.088, 0.11, 955)
    case 'scanPark':
      // The overhead heads fold up in half a second. Finish their hard
      // stops before the first real wave alarm at 650 ms.
      return new Clip(0.649)
        .metal(0.045, 0.19, 723)
        .sweep(0.058, 0.246, 0.077, 117, 383, 0.035, 0.071)
        .noise(0.06, 0.46, 0.172, 196, 1290, 0.082, 0.201)
        .sweep(0.172, 0.322, 0.054, 426, 133, 0.074, 0.151)
        .noise(0.314, 0.197, 0.08, 1150, 7250, 0.064, 0.049)
        .metal(0.483, 0.24, 1106)
        .metal(0.503, 0.22, 871)
        .noise(0.498, 0.142, 0.41, 164, 1241)
    case 'dial':
      // A key bottoms out, springs back, and the line relay engages.
      return new Clip(0.32)
        .metal(0, 0.21, 1029)
        .noise(0.004, 0.084, 0.29, 290, 2290)
        .sweep(0.007, 0.11, 0.142, 311, 162)
        .metal(0.074, 0.083, 1335)
        .noise(0.121, 0.19, 0.23, 143, 1330)
        .metal(0.127, 0.118, 493)
    case 'ring': {
      // One clapper alternating between unequal bells. The mission,
      // not the audio clock, decides if and when it rings a second time.
      const bell = new Clip(0.94).noise(0, 0.89, 0.051, 128, 639, 0.016, 0.48)
      // Bake each resonance only once, then overlap its successive hits.
      for (const [at, hz, gain] of [[0.019, 796, 0.119], [0.064, 998, 0.093]]) {
        const strike = new Clip(0.346)
          .noise(0, 0.028, 0.081, 670, 4080)
          .sweep(0, 0.287, gain, hz, hz * 0.996, 0.0013)
          .sweep(0, 0.346, gain * 0.41, hz * 2.31, hz * 2.3, 0.0011)
          .sweep(0, 0.173, gain * 0.23, hz * 3.67, hz * 3.61, 0.001)
        for (let i = 0; i < 7; i++) {
          const offset = Math.round((at + 0.084 * i) * rate)
          for (let j = 0; j < strike.pcm.length; j++) bell.pcm[offset + j] += strike.pcm[j]
        }
      }
      return bell
    }
    case 'offHook':
      // The little receiver leaks a narrow busy tone, not a ringing bell.
      return new Clip(0.462)
        .noise(0, 0.029, 0.034, 780, 3050)
        .noise(0.002, 0.449, 0.013, 420, 2430, 0.021, 0.35)
        .sweep(0, 0.448, 0.019, 477, 473, 0.013, 0.363)
        .sweep(0, 0.448, 0.013, 621, 618, 0.016, 0.361)
        .sweep(0, 0.441, 0.004, 953, 946, 0.021, 0.348)
        .noise(0.399, 0.053, 0.028, 420, 1950)
    case 'steamer':
      // Lid lifting twice on the pressure, then settling on its rim.
      return new Clip(1.64)
        .noise(0, 1.54, 0.063, 172, 1120, 0.23, 0.64)
        .noise(0.063, 0.82, 0.105, 1370, 5850, 0.117, 0.129)
        .noise(0.421, 1.17, 0.087, 870, 6580, 0.201, 0.264)
        .noise(0.739, 0.71, 0.047, 2680, 8770, 0.104, 0.07)
        .metal(0.09, 0.076, 1425)
        .metal(0.389, 0.042, 1483)
        .metal(1.181, 0.098, 1250)
        .metal(1.238, 0.043, 1296)
        .sweep(1.19, 0.42, 0.021, 394, 384)
    case 'breaker':
      return new Clip(0.52)
        .metal(0, 0.25, 1160)
        .noise(0.027, 0.11, 0.29, 250, 1800)
        .noise(0.039, 0.266, 0.48, 57, 821)
        .sweep(0.04, 0.33, 0.24, 153, 44)
        .metal(0.058, 0.24, 383)
        .noise(0.065, 0.44, 0.117, 91, 727, 0.016, 0.025)
        .metal(0.113, 0.075, 919)
    case 'ballast':
      // mall-scene mains(): the starter dips at bank=.265 (1.4/s),
      // then the fluorescent bank catches again at about 0.34 seconds.
      return new Clip(1.29)
        .metal(0.067, 0.14, 973)
        .noise(0.078, 0.102, 0.122, 1100, 5500, 0.004, 0.037)
        .sweep(0.081, 0.11, 0.098, 126, 114, 0.017, 0.026)
        .noise(0.258, 0.321, 0.131, 741, 3880, 0.028, 0.013)
        .metal(0.287, 0.132, 711)
        .sweep(0.264, 1, 0.059, 119, 120, 0.067, 0.18)
        .sweep(0.277, 0.84, 0.026, 243, 240, 0.067, 0.058)
        .sweep(0.294, 0.73, 0.016, 367, 360, 0.043, 0.07)
        .noise(0.288, 0.97, 0.085, 89, 745, 0.072, 0.129)
    case 'insideDoor': {
      // A sleeve against sheet steel and an uneven pair of knuckle taps.
      // Save the much louder SOS rhythm for the stairwell after the escort.
      const door = new Clip(1.01)
        .noise(0, 0.51, 0.12, 221, 1160, 0.071, 0.062)
        .noise(0.498, 0.49, 0.084, 171, 827, 0.052)
      for (const [t, g] of [[0.183, 1], [0.395, 0.77]]) {
        door
          .noise(t, 0.11, g * 0.38, 120, 1516, 0.002)
          .sweep(t + 0.001, 0.246, g * 0.25, 188, 157, 0.003)
          .sweep(t + 0.003, 0.34, g * 0.092, 349, 330, 0.003)
          .sweep(t + 0.006, 0.21, g * 0.039, 832, 817, 0.003)
          .noise(t + 0.016, 0.279, g * 0.104, 330, 2090)
      }
      return door
    }
    case 'hallLeaf':
      return exitLeaf(detail.leaf ?? 1)
    case 'power':
      return new Clip(1.58)
        .metal(0.02, 0.25, 660)
        .noise(0.067, 0.51, 0.48, 61, 735)
        .sweep(0.09, 1.4, 0.139, 43, 118, 0.19, 0.39)
        .noise(0.14, 1.35, 0.12, 245, 3010, 0.18)
        .metal(0.38, 0.14, 891)
        .metal(0.489, 0.12, 1020)
    case 'alarm': {
      const alarm = new Clip(2.3)
      for (const t of [0, 0.72, 1.44]) {
        alarm.sweep(t, 0.41, 0.09, 861, 863, 0.016, 0.18).sweep(t, 0.38, 0.035, 1721, 1728, 0.017, 0.14)
      }
      return alarm
    }
    case 'radio':
      return new Clip(1.14)
        .noise(0, 0.24, 0.32, 350, 3810)
        .sweep(0.08, 0.115, 0.09, 1340, 1325, 0.003, 0.04)
        .noise(0.152, 0.84, 0.135, 820, 2390, 0.02, 0.45)
        .noise(0.831, 0.182, 0.23, 374, 4260)
        .metal(0.899, 0.15, 1240)
    case 'train':
      // Close the leaves before the train moves at t = 1 s.
      return new Clip(3.86)
        .noise(0, 0.8, 0.194, 78, 772, 0.16, 0.37)
        .sweep(0.036, 0.77, 0.046, 187, 393, 0.048, 0.36)
        .metal(0.731, 0.19, 719)
        .noise(0.743, 0.53, 0.36, 41, 588)
        .metal(0.808, 0.25, 910)
        .noise(0.831, 0.781, 0.18, 716, 4990, 0.015, 0.14)
        .sweep(1.021, 2.821, 0.079, 57, 154, 0.27, 0.67)
        .sweep(1.084, 2.56, 0.033, 236, 571, 0.36, 0.44)
    case 'supply':
      return new Clip(0.41)
        .metal(0, 0.22, 980)
        .metal(0.073, 0.18, 1347)
        .sweep(0.093, 0.24, 0.088, 780, 1690, 0.004, 0.02)
    case 'won':
      return new Clip(2.23)
        .noise(0, 1.61, 0.134, 380, 6730, 0.08, 0.18)
        .noise(0.073, 1.71, 0.16, 47, 510, 0.27, 0.38)
        .metal(0.938, 0.28, 739)
        .sweep(1.03, 1.15, 0.11, 1060, 1056, 0.012)
    case 'lost':
      return new Clip(2.6)
        .noise(0, 1.8, 0.36, 39, 527, 0.013)
        .sweep(0.04, 2.17, 0.24, 110, 29, 0.09)
        .sweep(0.097, 2.24, 0.036, 2676, 2430, 0.045)
  }
}

function fillRain(buffer: AudioBuffer, ch: number) {
  const pcm = buffer.getChannelData(ch)
  let slow = 0,
    mid = 0
  for (let i = 0; i < pcm.length; i++) {
    const white = random()
    slow += 0.019 * (white - slow)
    mid += 0.47 * (white - mid)
    pcm[i] = 0.015 * white + 0.017 * mid + 0.113 * slow
  }
  const rain = new Clip(6, pcm)
  for (let i = 0; i < 65; i++) {
    const at = unit() * 5.85
    const freq = 1750 + random() * 920
    rain
      .sweep(at, 0.087, 0.018 + random() * 0.011, freq, freq * 1.75, 0.001)
      .noise(at, 0.118, 0.041, 1100, 8630, 0.001)
  }
  for (let i = 0; i < pcm.length; i++) pcm[i] *= 0.42
}

function ambience(context: Pick<AudioContext, 'createBuffer'>) {
  const buffer = context.createBuffer(2, rate * 6, rate)
  fillRain(buffer, 0)
  fillRain(buffer, 1)
  return buffer
}

type Surface = 'tile' | 'grit' | 'stone' | 'puddle' | 'asphalt' | 'metal'

function floorAt(m: Mission): Surface {
  if (m.height > 0.1) return 'metal'
  if (m.chapter === 1) return m.player.x > 6.25 ? 'puddle' : 'tile'
  if (m.chapter === 2) return 'grit'
  if (m.chapter === 3) return 'stone'
  return 'asphalt'
}

// A common boot and two alternating sole strikes. The material speaks on
// toe-off, just behind the heel. Bake only surfaces that are walked on.
function footstep(surface: Surface, left: boolean) {
  const clip = effect('step')
  const toe = left ? 0.053 : 0.067
  switch (surface) {
    case 'tile':
      return clip.noise(toe, 0.097, 0.081, 720, 3280, 0.006).sweep(toe, 0.085, 0.024, 730, 425, 0.008)
    case 'stone':
      return clip.sweep(0.002, 0.118, 0.071, 280, 126).noise(toe, 0.067, 0.1, 830, 5600)
    case 'metal':
      return clip.metal(0.002, 0.14, 378).sweep(0, 0.325, 0.073, 184, 174).metal(toe, 0.076, 871)
    case 'puddle':
    case 'asphalt': {
      const wet = surface === 'puddle' ? 1 : 0.42
      clip.noise(0.008, 0.31, 0.18 * wet, 820, 6700, 0.017, 0.024)
      for (let i = 0; i < 12; i++) {
        const hz = 500 + unit() * 1600
        clip.sweep(toe + unit() * 0.18, 0.044, wet * 0.031, hz, hz * 2.65, 0.002)
      }
      if (surface === 'puddle') return clip
      break
    }
  }
  // Gravel rolls under the tread in the arcade and on the wet road.
  for (let i = 0; i < 18; i++) clip.noise(toe + unit() * 0.13, 0.026, 0.082 - i * 0.003, 960, 6400)
  return clip
}

type Space = 0 | Mission['chapter'] | 'ward'
type Acoustics = {
  tail: number
  diffuse: number
  rain: number
  cutoff: number
  reflections: [number, number, number][] // left & right arrival in ms, signed amplitude
}

// Range backstop, train canopy, shuttered shops, glass atrium, buildings
// across the avenue and finally the widely spaced steel bridge arches.
const spaces: Record<Space, Acoustics> = {
  ward: {
    tail: 0.46,
    diffuse: 0.006,
    rain: 0.038,
    cutoff: 1250,
    reflections: [
      [4, 8, 0.095],
      [19, 15, -0.065],
      [34, 42, 0.037],
    ],
  },
  0: {
    tail: 0.4,
    diffuse: 0.009,
    rain: 0,
    cutoff: 800,
    reflections: [
      [6, 9, 0.15],
      [17, 14, -0.11],
      [101, 104, 0.095],
    ],
  },
  1: {
    tail: 1.1,
    diffuse: 0.012,
    rain: 0.88,
    cutoff: 4400,
    reflections: [
      [15, 20, 0.19],
      [41, 37, -0.13],
      [107, 115, 0.087],
      [180, 173, 0.047],
    ],
  },
  2: {
    tail: 0.63,
    diffuse: 0.013,
    rain: 0.62,
    cutoff: 740,
    reflections: [
      [8, 12, 0.21],
      [24, 19, -0.17],
      [32, 40, 0.1],
      [78, 74, -0.072],
    ],
  },
  3: {
    tail: 1.55,
    diffuse: 0.011,
    rain: 0.72,
    cutoff: 1720,
    reflections: [
      [24, 31, 0.17],
      [64, 57, 0.16],
      [119, 130, -0.125],
      [197, 189, 0.075],
    ],
  },
  4: {
    tail: 0.86,
    diffuse: 0.005,
    rain: 1.06,
    cutoff: 8700,
    reflections: [
      [51, 66, 0.12],
      [145, 134, -0.15],
      [263, 272, 0.065],
    ],
  },
  5: {
    tail: 0.53,
    diffuse: 0.003,
    rain: 1.28,
    cutoff: 10600,
    reflections: [
      [37, 30, 0.081],
      [203, 218, -0.064],
    ],
  },
}

function impulse(context: AudioContext, space: Acoustics) {
  const random = noiseStream(Math.round(space.tail * 32000))
  const hz = context.sampleRate
  const response = context.createBuffer(2, Math.ceil(hz * space.tail), hz)
  const decay = Math.exp(-6.35 / response.length)
  for (let ch = 0; ch < 2; ch++) {
    const data = response.getChannelData(ch)
    let smoothed = 0,
      level = space.diffuse * Math.sqrt(48000 / hz)
    for (let i = Math.round((space.reflections[0][ch] * hz) / 1000); i < data.length; i++) {
      smoothed += 0.51 * (random() - smoothed)
      data[i] = smoothed * level
      level *= decay
    }
    for (const tap of space.reflections) data[Math.round((hz * tap[ch]) / 1000)] += tap[2]
  }
  return response
}

// Two slightly detuned duct motors modulate the air rush. The loudest
// nearby craft owns one continuous, spatialised loop, even in a full wave.
function rotorBuffer(ctx: Pick<AudioContext, 'createBuffer'>) {
  const wind = ctx.createBuffer(1, rate * 2, rate)
  const samples = wind.getChannelData(0)
  let bass = 0,
    air = 0
  for (let i = 0; i < samples.length; i++) {
    const a = (i * tau) / rate
    const pair = Math.sin(a * 83 + Math.sin(a * 3)) + 0.68 * Math.sin(a * 87 + 0.91 * Math.sin(a * 2.5))
    const value = random()
    bass += (value - bass) * 0.043
    air += (value - air) * 0.34
    samples[i] =
      0.059 * pair + 0.18 * bass + 0.086 * (air - bass) * (0.79 + 0.32 * pair) + 0.016 * Math.sin(a * 332 + 0.71 * pair)
  }
  return wind
}

// Short loop for a smaller, faster duct fan. The blade and bearing
// components complete whole cycles, with a 3 ms seam on the air noise.
function impeller(ctx: AudioContext) {
  const buffer = ctx.createBuffer(1, rate / 4, rate)
  const samples = buffer.getChannelData(0)
  const white = noiseStream(457)
  let rush = 0
  for (let i = 0; i < samples.length; i++) {
    const t = (i * tau) / rate
    const blade = t * 188 + Math.sin(12 * t) * 0.36
    const load = 0.74 + 0.26 * Math.sin(36 * t)
    const seam = Math.min(1, i / 72, (samples.length - 1 - i) / 72)
    rush += (white() - rush) * 0.36
    samples[i] =
      load * (0.085 * Math.sin(blade) + 0.067 * Math.sin(blade * 3) + 0.028 * Math.sin(1136 * t)) +
      seam * rush * (0.11 + 0.078 * Math.sin(blade))
  }
  return buffer
}

// The bus engine idles at 720 rpm with three uneven exhaust pulses per
// rotation. Integer rotations keep the crank and the fan in phase at wrap.
function diesel(ctx: AudioContext) {
  const buffer = ctx.createBuffer(1, 2 * rate, rate)
  const samples = buffer.getChannelData(0)
  let rumble = 0,
    intake = 0
  for (let i = 0; i < samples.length; i++) {
    const t = (i * tau) / rate
    const crank = t * 36 + 0.18 * Math.sin(3 * t) + 0.08 * Math.sin(12 * t)
    const pulse = (1 + Math.cos(crank)) ** 3 / 8
    const air = random()
    rumble += (air - rumble) * 0.039
    intake += (air - intake) * 0.39
    // The combustion harmonics loop exactly. Taper the non-periodic air
    // noise for 4 ms across the seam to prevent a repeating click.
    const seam = Math.min(1, i / 96, (samples.length - 1 - i) / 96)
    samples[i] =
      0.075 * Math.sin(crank) +
      0.092 * Math.sin(2 * crank + 0.42) +
      0.042 * Math.sin(3 * crank) +
      seam * (0.29 * rumble + (intake - rumble) * (0.042 + 0.18 * pulse)) +
      0.012 * Math.sin(13 * crank)
  }
  return buffer
}

// One continuous voice per moving emitter. Closest aircraft takes the
// rotor voice even in a full wave. Update pan, occlusion and load at 25 Hz.
function engine(ctx: AudioContext, output: AudioNode, buffer: AudioBuffer, response = 1) {
  const source = ctx.createBufferSource(),
    level = ctx.createGain(),
    filter = ctx.createBiquadFilter(),
    pan = ctx.createStereoPanner?.()
  source.buffer = buffer
  source.loop = true
  filter.Q.value = -2
  source.connect(filter)
  filter.connect(level)
  if (pan) {
    level.connect(pan)
    pan.connect(output)
  } else level.connect(output)
  level.gain.value = 0
  source.start()
  let active = false
  return {
    source,
    level: level.gain,
    pan: pan?.pan,
    silence(now: number) {
      if (!active) return
      active = false
      level.gain.setTargetAtTime(0, now, 0.065 * response)
    },
    move(now: number, m: Mission, at: Mission['player'], gain: number, speed: number, width = 1, through = false) {
      active = true
      const p = m.player
      const angle = Math.atan2(at.x - p.x, p.z - at.z) - m.yaw
      const clear = through || m.canSee(p, at)
      pan?.pan.setTargetAtTime(Math.sin(angle) * 0.86 * width, now, 0.065 * response)
      filter.frequency.setTargetAtTime(clear ? 9200 : 460, now, 0.042 * response)
      level.gain.setTargetAtTime(gain * (clear ? 1 : 0.35), now, 0.083 * response)
      source.playbackRate.setTargetAtTime(speed, now, 0.12 * response)
    },
  }
}

// The muzzle is centred in first person. The first lateral returns instead
// follow the shooter's real distance from each wall, including the lift,
// stone columns, closed shops and bus. Two shared taps serve a whole burst.
function sideReturns(ctx: AudioContext, target: AudioNode) {
  const send = ctx.createBiquadFilter()
  send.channelCount = 1
  send.channelCountMode = 'explicit'
  send.type = 'highpass'
  send.frequency.value = 185
  send.Q.value = -3
  const taps = [-1, 1].map((side) => {
    const delay = ctx.createDelay(0.25),
      tone = ctx.createBiquadFilter(),
      level = ctx.createGain(),
      pan = ctx.createStereoPanner?.()
    tone.Q.value = -4
    level.gain.value = 0
    send.connect(delay)
    delay.connect(tone)
    tone.connect(level)
    if (pan) {
      level.connect(pan)
      pan.connect(target)
    } else level.connect(target)
    return { side, delay, tone, level, pan }
  })
  let previousShot = -Infinity
  function position(m: Mission, muzzle: GunParts['muzzle']) {
    const clock = ctx.currentTime
    const fresh = clock - previousShot > 0.95
    previousShot = clock
    const p = m.player
    for (const { side, delay, tone, level, pan } of taps) {
      let distance = m.area.halfWidth - side * p.x
      // No hard boundary over the river, only occasional steelwork.
      let reflect = m.chapter === 5 ? 0.24 : m.chapter === 4 ? 0.64 : 1
      for (const b of m.obstacles) {
        if (b.y2 < p.y - 0.1 || b.y1 > p.y || b.z1 > p.z || b.z2 < p.z) continue
        const d = side > 0 ? b.x1 - p.x : p.x - b.x2
        if (d > 0 && d < distance) {
          distance = d
          reflect = 0.86
        }
      }
      distance = Math.max(0.32, distance)
      // Side ports send more energy to nearby panels than the straight
      // barrel. The suppressor leaves the near-ear mechanism exposed.
      const lateral = muzzle === 'brake' ? 0.69 : muzzle === 'suppressor' ? 0.28 : 0.49
      const gain = (reflect * lateral) / (1 + 0.153 * distance)
      const time = (2 * distance) / 343
      const azimuth = side * 0.84 * Math.cos(m.yaw)
      const cutoff = 7200 / (1 + 0.096 * distance)
      // Sweep delay only between trigger pulls. Updating a shared delay
      // every frame bends the pitch of a stationary shot when turning.
      if (fresh) delay.delayTime.setValueAtTime(time, clock)
      else delay.delayTime.setTargetAtTime(time, clock, 0.0015)
      tone.frequency.setTargetAtTime(cutoff, clock, 0.002)
      pan?.pan.setTargetAtTime(azimuth, clock, 0.002)
      level.gain.setTargetAtTime(gain, clock, 0.002)
    }
  }
  return { send, position }
}

// A fast, shallow dip just in the presence band preserves the low end
// of an explosion under a lock cue, bolt or magazine contact. Extending
// the hold for a second cue must not cancel a longer warning in progress.
function priorityMix(ctx: AudioContext, output: AudioNode) {
  const action = ctx.createBiquadFilter()
  // Preserve stereo filter state as the last mono source starts or ends.
  action.channelCount = 2
  action.channelCountMode = 'explicit'
  action.type = 'peaking'
  action.frequency.value = 1700
  action.Q.value = 0.72
  action.gain.value = 0
  action.connect(output)
  let hold = 0
  return {
    action,
    focus(now: number, secs: number) {
      if (now + secs <= hold + 0.014) return
      hold = now + secs
      action.gain.cancelScheduledValues(now)
      action.gain.setTargetAtTime(-5.8, now, 0.008)
      action.gain.setTargetAtTime(0, hold, 0.078)
    },
  }
}

// Use one looping source and switch between the original high warning
// for the bridge and marksman, and a lower mechanical rasp for the dive
// and patrol frames. Both channels share the exact same clock and bearing.
function servoPair(ctx: Pick<AudioContext, 'createBuffer'>) {
  const buffer = ctx.createBuffer(2, rate, rate)
  const samples = buffer.getChannelData(0)
  const patrol = buffer.getChannelData(1)
  const white = noiseStream(712)
  let air = 0
  for (let i = 0; i < samples.length; i++) {
    const a = (tau * i) / rate
    const gate = Math.pow(0.5 + 0.5 * Math.cos(7 * a), 4)
    const servo = Math.sin(a * 1080 + 1.8 * Math.sin(37 * a))
    const buzz = Math.sin(a * 2178 + 2.3 * servo)
    const n = white()
    air += 0.21 * (n - air)
    const seam = Math.min(1, i / 96, (samples.length - 1 - i) / 96)
    samples[i] = (0.29 * servo + 0.115 * buzz + 0.184 * (n - air) * seam) * (0.18 + 0.82 * gate)
    const gear = Math.sin(a * 1080 + 3.65 * Math.sin(61 * a) + 0.5 * Math.sin(93 * a))
    const motor = Math.sin(372 * a + 0.84 * Math.sin(138 * a))
    patrol[i] = (0.168 * gear + 0.077 * buzz + 0.21 * motor + 0.27 * (n - air) * seam) * (0.27 + 0.73 * gate)
  }
  return buffer
}

// A servo rasp driven directly by live charge. The regular chirp marks
// acquisition, but this separate moving emitter stops as soon as the
// player sidesteps the lock. It does not leave queued beeps behind cover.
function proximity(
  ctx: AudioContext,
  output: AudioNode,
  focus: (now: number, secs: number) => void,
  buffer: AudioBuffer,
) {
  const source = ctx.createBufferSource(),
    level = ctx.createGain(),
    tone = ctx.createBiquadFilter(),
    pan = ctx.createStereoPanner?.()
  const split = ctx.createChannelSplitter(2)
  const warning = ctx.createGain()
  const drive = ctx.createGain()
  drive.gain.value = 0
  source.buffer = buffer
  source.loop = true
  source.connect(split)
  split.connect(warning, 0)
  split.connect(drive, 1)
  warning.connect(tone)
  drive.connect(tone)
  let motor = false
  tone.Q.value = -3
  tone.connect(level)
  if (pan) {
    level.connect(pan)
    pan.connect(output)
  } else level.connect(output)
  level.gain.value = 0
  source.start()
  let active = false
  function silence(now: number) {
    if (active) level.gain.setTargetAtTime(0, now, 0.012)
    active = false
  }
  function follow(now: number, m: Mission) {
    if (m.transforming) return silence(now)
    let rasp = false
    let urgency = 0,
      speed = 1,
      bearing = 0,
      strength = 0,
      soonest = Infinity
    const p = m.player
    for (const e of m.enemies) {
      if (!e.target) continue
      // A half-charged scout can still shoot before a sniper at 70%.
      const seconds = (1 - e.charge) * m.windup(e)
      if (seconds >= soonest || seconds > 0.65 || !m.threatensPlayer(e)) continue
      soonest = seconds
      urgency = 1 - seconds
      bearing = Math.atan2(e.x - p.x, p.z - e.z) - m.yaw
      speed = e.role === 'interceptor' ? 1.17 : e.role === 'sniper' ? 1.57 : e.kind === 'heavy' ? 0.69 : 1
      rasp = e.role !== 'sniper'
      strength = (e.role ? 0.58 : 0.51) / (1 + 0.03 * Math.hypot(e.x - p.x, e.z - p.z))
    }
    if (m.chapter === 5 && m.boss) {
      // Jump windows take priority, including a blast on a narrow slab
      // with no lateral escape. An overhead impact is heard centrally.
      const { pulse, vertical, eta, attack, lead } = m.evasion
      if (pulse && eta < lead) {
        rasp = false
        urgency = 1 - (0.65 * eta) / lead
        speed = m.grounded ? 0.63 : m.boosted ? 0.48 : 0.98
        bearing = vertical ? 0 : -m.yaw
        strength = 0.63
      } else if (attack) {
        const impact = attack === 'strike' ? m.barrageETA : m.missileETA
        if (impact < 0.68 && impact < soonest) {
          rasp = false
          urgency = 1 - (0.65 * impact) / 0.68
          speed = attack === 'strike' ? 1.31 : 1.67
          bearing = 0
          strength = 0.49
        }
      }
    }
    if (!urgency) return silence(now)
    if (motor !== rasp) {
      motor = rasp
      warning.gain.setTargetAtTime(rasp ? 0 : 1, now, 0.008)
      drive.gain.setTargetAtTime(rasp ? 1 : 0, now, 0.008)
    }
    const rear = Math.max(0, -Math.cos(bearing))
    active = true
    pan?.pan.setTargetAtTime(0.89 * Math.sin(bearing), now, 0.017)
    tone.frequency.setTargetAtTime(7100 - 5100 * rear, now, 0.018)
    source.playbackRate.setTargetAtTime(speed * (0.48 + 0.78 * urgency - 0.126 * rear), now, 0.027)
    level.gain.setTargetAtTime(strength * urgency, now, 0.019)
    if (urgency > 0.56) focus(now, 0.088)
  }
  return { follow, silence, source }
}

function traffic(ctx: AudioContext, output: AudioNode, alert: ReturnType<typeof proximity>, wind: AudioBuffer) {
  const rotors = engine(ctx, output, wind)
  let previous: Enemy | undefined
  let previousTime = 0, previousRange = 0
  let bus: ReturnType<typeof engine> | undefined
  let fan: ReturnType<typeof engine> | undefined
  let last = -1,
    lastZ = 0
  return {
    dispose() {
      alert.source.stop()
      rotors.source.stop()
      bus?.source.stop()
      fan?.source.stop()
    },
    silence(now = ctx.currentTime) {
      alert.silence(now)
      rotors.silence(now)
      bus?.silence(now)
      fan?.silence(now)
      previous = undefined
      last = -1
    },
    update(m: Mission) {
      const now = ctx.currentTime
      if (m.status !== 'playing') {
        if (last !== -1) this.silence(now)
        return
      }
      alert.follow(now, m)
      if (now - last < 0.04) return
      const p = m.player
      // One spatial voice tracks the projectile about to arrive. After
      // contact the fan coasts down and the fuse takes over. It also
      // stops if the player intercepts the projectile in flight.
      let incoming: BreachPod | undefined
      if (m.pods?.length) {
        for (const pod of m.pods) {
          const remaining = pod.flight - pod.age
          if (remaining > 0 && (!incoming || remaining < incoming.flight - incoming.age)) incoming = pod
        }
      }
      if (incoming) {
        fan ??= engine(ctx, output, impeller(ctx), 0.32)
        const { x, y, z, to, flight, age } = incoming
        const dx = p.x - x
        const dy = p.y - y
        const dz = p.z - z
        const range = Math.hypot(dx, dy, dz)
        // Estimate radial speed from the distance left rather than from
        // the carrier's position, which stops mattering at release.
        const radial = ((to.x - x) * dx + (to.y - y) * dy + (to.z - z) * dz) / Math.max(0.1, range * (flight - age))
        const load = age / flight
        const brake = Math.max(0, load - 0.72)
        const speed = (0.84 + 0.51 * load - 7.7 * brake * brake) / (1 - radial / 343)
        fan.move(now, m, incoming, 0.92 / (1 + 0.093 * range), speed)
      } else fan?.silence(now)
      if (m.chapter === 4 && m.busHP > 0) {
        bus ??= engine(ctx, output, diesel(ctx))
        // Trace to the near face. A ray to the centre would always be
        // occluded by the bus's own collision box.
        const dz = p.z - m.busZ
        const f = 1 / Math.max(1, Math.abs(p.x) / 1.34, Math.abs(dz) / 3.54)
        const side = { x: p.x * f, y: 1.24, z: m.busZ + dz * f }
        const distance = Math.hypot(side.x - p.x, side.z - p.z)
        const throttle = last < 0 ? 0 : Math.min(1, Math.max(0, (lastZ - m.busZ) / ((now - last) * 3.65)))
        // Match the distress smoke below 35 HP. Misses in the existing
        // diesel voice settle as soon as a repair restores compression.
        const rough =
          m.busHP < 35 ? 0.07 + 0.26 * Math.max(0, Math.sin(m.time * 4.61) * Math.sin(m.time * 8.81)) : 0
        const gain = (0.28 + throttle * 0.16) / (1 + distance * 0.21)
        bus.move(now, m, side, gain * (1 - rough), (0.91 + throttle * 0.67) * (1 - rough * 0.52))
        lastZ = m.busZ
      } else if (bus) {
        bus.silence(now)
        bus.source.stop(now + 0.35)
        bus = undefined
      }
      last = now
      let best: Enemy | undefined,
        range = 22
      for (const craft of m.enemies) {
        const d = Math.hypot(craft.x - p.x, craft.y - p.y, craft.z - p.z)
        if (d < range) {
          best = craft
          range = d
        }
      }
      if (!best) {
        previous = undefined
        rotors.silence(now)
        return
      }
      // The rush of air continues past a dodging player,
      // even though the targeting alarm cuts out. Derive approach
      // speed from actual range so a blocked dive cannot wind up.
      const dt = m.time - previousTime
      const diving = best.role === 'interceptor' && best.target && best.charge >= 0.48 && !best.stun
      const closing = diving && best === previous && dt > 0 && dt < 0.15
        ? Math.max(-21, Math.min(21, (previousRange - range) / dt))
        : 0
      previous = best
      previousTime = m.time
      previousRange = range
      const rush = Math.max(0, closing / 13)
      // Follow the remaining powered side of a listing specialist.
      // Both rotors still share one spatial voice, even in a full wave.
      const mask = best.motorDamage
      const at = best.role && (mask === 1 || mask === 2)
        ? specialistMotorCenter(best, mask === 1 ? 1 : -1, m.time, m.reducedMotion)
        : best
      const speed =
        best.kind === 'heavy' ? 0.71 : best.role === 'interceptor' ? 1.32 : best.role === 'sniper' ? 0.87 : 1
      const power = best.stun > 0 ? 0.34 : 1
      // A damaged motor lugs between vanes. Keep the rumble with the
      // surviving craft even after the impact has finished ringing.
      let load = 1
      if (mask) {
        const loss = mask === 3 ? 0.4 : 0.18
        // Each specialist hub surges at the phase of its visible bearing.
        // With both slipping, the shared rotor hears their mean speed.
        const phase = m.time * 17 + best.id
        const slip = best.role
          ? mask === 3 ? Math.sin(phase) * Math.cos(1.13) : Math.sin(phase + (mask === 1 ? -1.13 : 1.13))
          : -Math.sin(m.time * 29 + best.id)
        load = 1 - loss * (1 - 0.28 * slip)
      }
      const gain = (power * 0.83 * (1 - range / 22)) / (1 + 0.16 * range)
      const rpm = 0.56 + 0.44 * power + 0.19 * (best.charge + rush) + 0.036 * Math.sin(m.time * 2.9)
      rotors.move(
        now,
        m,
        at,
        gain * load * (1 + 0.46 * rush),
        speed * load * (1 + closing / 343) * rpm,
      )
    },
  }
}

// Rain and rotor noise are fixed 24 kHz recordings synthesised in memory.
// Keep their immutable samples through retries. A new mix always gets
// fresh sources, filters and the current room's sample-rate-specific tail.
type Loops = { rain?: AudioBuffer; wind?: AudioBuffer; servo?: AudioBuffer }
function mixer(context: AudioContext, initial: Space = 1, loops: Loops = {}) {
  const output = context.createGain()
  const limiter = context.createDynamicsCompressor()
  limiter.threshold.value = -10
  limiter.knee.value = 8
  limiter.ratio.value = 9
  limiter.attack.value = 0.003
  limiter.release.value = 0.148
  const room = context.createConvolver()
  room.normalize = false
  const { action, focus } = priorityMix(context, limiter)
  const alert = proximity(context, limiter, focus, (loops.servo ??= servoPair(context)))
  const walls = sideReturns(context, action)
  room.connect(action)
  // Reuse the room impulse with a quieter return for the suppressor
  // and a stronger one for the brake. No new source per trigger.
  function returnLevel(amount: number) {
    const send = context.createGain()
    send.gain.value = amount
    send.connect(room)
    return send
  }
  const gunRoom = { standard: returnLevel(1.28), brake: returnLevel(1.61), suppressor: returnLevel(0.49) }
  // Preserve the direction of the small moving threat. With the full
  // hall return its reflection is almost as loud as the direct contact.
  const podRoom = returnLevel(0.34)
  limiter.connect(output)
  output.connect(context.destination)
  const rain = context.createBufferSource()
  rain.buffer = loops.rain ??= ambience(context)
  rain.loop = true
  const weather = context.createGain()
  const roof = context.createBiquadFilter()
  roof.Q.value = -3
  rain.connect(roof)
  roof.connect(weather)
  weather.connect(action)
  rain.start()
  let active: Space | undefined
  function enter(space: Space) {
    if (space === active) return
    const env = spaces[space]
    room.buffer = impulse(context, env)
    weather.gain.value = env.rain
    roof.frequency.value = Math.min(context.sampleRate / 2, env.cutoff)
    active = space
  }
  enter(initial)
  return {
    output, limiter, rain, room, gunRoom, podRoom, weather, enter, action, focus, walls,
    traffic: traffic(context, action, alert, loops.wind ??= rotorBuffer(context)),
  }
}

// Aim rays just outside the kiosk and the shop shutter, on the corridor
// side of the collision planes. These are sounds in the room, not prompts.
const steamer = { x: -8.91, y: 1.37, z: 21.7 }
type ArcadeCue = 'offHook' | 'steamer' | 'insideDoor' | 'breaker' | 'ballast' | 'dial' | 'ring'
type Cue =
  | ArcadeCue
  | Sound
  | StationCue
  | Footfall['surface']
  | 'dock'
  | 'railGrip'
  | 'sleeve'
  | 'wiper'
  | 'brass'
  | 'slap'
  | 'transfer'
  | 'intake'
  | 'lock'
  | 'escortLock'
  | ProjectorCue
  | WingCue
  | 'airburst'
  | 'descent'
  | 'surfaceArc'
  | 'shear'
  | 'truss'
  | 'deckDrop'
  | 'toeOff'
  | 'airLatch'
  | 'rebound'
  | 'waveClear'
  | 'deckFlex'
  | 'deckPass'
  | 'releaseStop'
  | 'scanPark'
  | 'hallLeaf'
const isStructure = (name: Cue) => name === 'shear' || name === 'truss' || name === 'deckDrop'
const isBossHit = (name: Cue) => name === 'deflect' || name === 'core' || name === 'airburst'
type Detail = {
  range?: boolean
  leaf?: -1 | 1
  anchor?: Point
  busOffset?: number
  glass?: boolean
  worn?: boolean
  variant?: Variant
  lens?: boolean
  floor?: Ground
  part?: Part
  gain?: number
  speed?: number
  travel?: number
  closingSpeed?: number
  fuseProgress?: number
  muzzle?: GunParts['muzzle']
  lastRound?: boolean
  firstPop?: number
}
function ground(m: Mission, p: Point): Ground {
  if (p.y > 0.45) return 'steel'
  return m.chapter >= 4 || (m.chapter === 1 && p.x > 6.25) ? 'wet' : 'hard'
}

// Substeps can acquire several targets at once. Announce the first shot
// in each category once, ignoring any locks cancelled later in this frame.
function acquisition(m: Mission, drone: Enemy) {
  if (!drone.target || !m.enemies.includes(drone)) return
  const protectedTarget = !!(drone.attacksBus || drone.attacksHostages)
  const seconds = (1 - drone.charge) * m.windup(drone)
  for (const event of m.events) {
    if (event.type !== 'sound' || event.name !== 'warn' || !event.at) continue
    const other = event.at as Enemy
    if (other === drone || !other.target || !m.enemies.includes(other)) continue
    if (!!(other.attacksBus || other.attacksHostages) !== protectedTarget) continue
    const left = (1 - other.charge) * m.windup(other)
    if (left < seconds || (left === seconds && other.id < drone.id)) return
  }
  return protectedTarget ? 'escortLock' : 'lock'
}

export class Soundscape {
  private readonly cases: Shell[] = []
  private mechanismPhases = new WeakMap<Point, number>()
  private readonly launches = new Float64Array(12).fill(-Infinity)
  private readonly diving = new Map<Rocket, ReturnType<typeof engine>>()
  private arc?: ReturnType<typeof engine>
  private cutCamera?: Eye
  private cutAge = -1
  private lastWave = -Infinity
  private lastJump = -Infinity
  private lastLanding = -Infinity
  private piston?: AudioBufferSourceNode
  private shotIndex = 0
  private readonly lastShot = { rifle: -Infinity, pistol: -Infinity }
  private hitIndex = 0
  private briefing?: { device: AudioContext; ready: boolean }
  private context?: AudioContext
  private mix?: ReturnType<typeof mixer>
  private muted = false
  private left = false
  private surface: Surface = 'tile'
  private weight = 1
  private grounded = true
  private stepped = false
  private listener?: Mission
  private readonly voices = new Map<AudioBufferSourceNode, AudioParam>()
  private readonly sceneSounds = new Set<AudioBufferSourceNode>()
  private readonly leaves = new Map<AudioBufferSourceNode, (m: Mission) => void>()
  private readonly fixtures = new Map<AudioBufferSourceNode, (m: Mission, danger: boolean) => void>()
  private busyBeat = -1
  private pulses = 0
  private vented = false
  private answered = false
  private quietUntil = 0
  private vent?: AudioBufferSourceNode
  private eta?: number
  private wheels?: AudioBuffer
  private rail?: ReturnType<typeof engine>
  private lastRail = -1
  private readonly variation = noiseStream(1523)
  private readonly loops: Loops = {}
  private readonly samples = new Map<string, AudioBuffer>()
  private resumeWarmup?: () => void
  private finishRain?: () => void

  private clearPlayback() {
    // Do not resume a pending salvo, wall return or reverb tail from the
    // previous mission when using Retry or leaving the shooting range.
    this.stopRail()
    this.vent = undefined
    this.piston = undefined
    this.eta = undefined
    for (const voice of this.voices.keys()) voice.stop()
    this.voices.clear()
    this.fixtures.clear()
    this.sceneSounds.clear()
    this.leaves.clear()
    this.cases.length = 0
    this.resumeWarmup = undefined
    this.retireApproaches()
    this.cutCamera = undefined
    this.mix?.output.disconnect()
    this.mix?.rain.stop()
    this.mix?.traffic.dispose()
    this.mix = undefined
    this.listener = undefined
  }

  // Pre-bake weather and the default first shot without a device. Use the
  // standalone buffer constructor where available and fall back on start.
  prepareWeather() {
    if (typeof AudioBuffer === 'undefined' || this.loops.rain || this.finishRain) return
    try {
      const buffers = {
        createBuffer: (numberOfChannels: number, length: number, sampleRate: number) =>
          new AudioBuffer({ numberOfChannels, length, sampleRate }),
      }
      // Split the long stereo bed across idle slots. If the player
      // starts in between them, finish just the missing channel once.
      this.sample(buffers, 'rifle', {}, 0)
      const rain = buffers.createBuffer(2, rate * 6, rate)
      fillRain(rain, 0)
      const finish = () => {
        this.finishRain = undefined
        fillRain(rain, 1)
        this.loops.rain = rain
      }
      this.finishRain = finish
      if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(() => {
          if (this.finishRain !== finish) return
          try {
            finish()
            this.loops.wind = rotorBuffer(buffers)
            this.loops.servo = servoPair(buffers)
          } catch {
            // Fall back to device buffers on start.
          }
        })
      } else {
        finish()
        this.loops.wind = rotorBuffer(buffers)
        this.loops.servo = servoPair(buffers)
      }
    } catch {
      // Older browsers may require an active AudioContext to create buffers.
    }
  }

  // Only run after the player chooses Start mission. Opening the default
  // output directly may block the first frame for hundreds of milliseconds.
  // Browsers with a silent sink can resolve it asynchronously while the
  // controls are visible. No mixer, sources or playback until deployment.
  async prepareBriefing() {
    if (this.muted || this.context || this.briefing || typeof window === 'undefined') return
    const Audio = window.AudioContext
    if (!Audio || !('setSinkId' in Audio.prototype)) return
    const options = { latencyHint: 'interactive', sinkId: { type: 'none' } } as const
    let slot: Soundscape['briefing']
    try {
      const device = new Audio(options) as AudioContext & { setSinkId(id: string): Promise<void> }
      slot = { device, ready: false }
      this.briefing = slot
      await device.suspend()
      if (this.briefing !== slot) return
      await device.setSinkId('')
      if (this.briefing === slot) slot.ready = true
    } catch {
      // A late rejection must never close a subsequent briefing or mission.
      if (slot && this.briefing === slot) this.cancelBriefing()
    }
  }

  cancelBriefing() {
    const slot = this.briefing
    this.briefing = undefined
    if (slot) void slot.device.close().catch(() => {})
  }

  start(m: Mission, resume = false) {
    if (typeof window === 'undefined') return
    const space = m.range ? 0 : m.chapter
    if (!resume && this.mix) this.clearPlayback()
    // Starting with sound disabled should not synchronously open a device.
    if (this.muted && !this.mix) return
    // An immediate skip or a blocked speaker follows the original synchronous
    // path. Never queue the opening shot on an unconfirmed output.
    if (this.briefing?.ready && this.briefing.device.state === 'suspended') {
      this.context = this.briefing.device
      this.briefing = undefined
    } else this.cancelBriefing()
    if (!this.mix) {
      const Audio =
        window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Audio) return
      try {
        this.context ??= new Audio({ latencyHint: 'interactive' })
        this.finishRain?.()
        this.mix = mixer(this.context, space, this.loops)
        // No idle callback is guaranteed before an intro skip. Ensure
        // the active take exists before control reaches the player.
        const gun = m.weapon === 'pistol' ? 'pistol' : 'rifle'
        this.sample(this.context, gun, m.loadout[gun], m.ammo === 1 ? lockTake : this.shotIndex % lockTake)
        this.prepare(this.context, m)
        this.mix.output.gain.value = this.muted ? 0 : volume
      } catch {
        // A blocked or unavailable sound device must not prevent play.
        this.dispose()
        return
      }
    }
    this.mix?.traffic.silence()
    this.mix?.enter(space)
    this.rememberFooting(m)
    void this.context?.resume().catch(() => {})
  }

  ward() {
    this.mix?.traffic.silence()
    this.mix?.enter('ward')
  }

  // Use the same clock as the camera. Stalling or pausing the simulation
  // must not let a queued chain impact precede the drop on screen.
  stationIntro(previous: number, beat: number, skip: boolean) {
    if (skip) return this.skipStation()
    if (previous === 0) this.play('canopy', 0.14)
    const crosses = (threshold: number) => previous < threshold && beat >= threshold
    if (crosses(0.96)) this.play('trip', 0.44)
    if (crosses(1.065)) {
      if (this.vent && this.context) {
        const now = this.context.currentTime
        this.voices.get(this.vent)?.setTargetAtTime(0, now, 0.049)
        this.vent.stop(now + 0.36)
        this.vent = undefined
      }
      this.play('blackout', -0.31)
    }
    if (crosses(1.237735)) this.play('fuse', -0.22, 4)
    if (crosses(1.237735 + 0.47 / 4.4)) this.play('chain', -0.26, 3)
    if (crosses(1.39)) this.play('startup', 0.23, 3)
    if (crosses(1.6)) {
      this.play('emergency', -0.08)
      this.play('bank', 0.63, 6)
    }
  }

  skipStation() {
    if (!this.context) return
    const now = this.context.currentTime
    for (const [voice, level] of this.voices) {
      level.setTargetAtTime(0, now, 0.004)
      voice.stop(now + 0.035)
    }
    this.stopRail()
    this.vent = undefined
  }

  private stopRail() {
    if (!this.rail || !this.context) return
    const now = this.context.currentTime
    this.rail.level.cancelScheduledValues(now)
    this.rail.level.setTargetAtTime(0, now, 0.025)
    this.rail.source.stop(now + 0.18)
    this.rail = undefined
  }

  private platform(m: Mission) {
    const ctx = this.context
    if (!ctx || !this.mix) return
    const now = ctx.currentTime
    // Simulation continues in silence. Unmuting a stationary train must not
    // replay an already completed door cycle.
    const before = this.eta
    this.eta = m.eta
    if (this.muted || m.status !== 'playing' || !m.train) {
      this.stopRail()
      return
    }
    const p = m.player
    const dx = 9.39 - p.x
    if (before !== undefined && m.eta <= 3.5 && before > 3.5) this.play('brake', Math.cos(m.yaw) * 0.74, dx)
    if (before !== undefined && m.eta <= 1.5 && before > 1.5) this.play('doors', Math.cos(m.yaw) * 0.8, dx)
    if (m.eta <= 1.5) {
      this.stopRail()
      return
    }
    if (this.rail && now - this.lastRail < 1 / 40) return
    this.lastRail = now
    this.rail ??= engine(ctx, this.mix.action, (this.wheels ??= railBuffer(ctx)))
    // Follow the nearest coach on the near side of the 96 m train.
    // The through-service runs at 115/5.6. The rescue train brakes along
    // the same quadratic path as Mission.station, reaching zero at 1.5 s.
    const center = (m.train - 1) * 115
    const dz = Math.min(center + 47, Math.max(center - 47, p.z)) - p.z
    const range = Math.hypot(dx, dz)
    const speed = m.eta < 11 ? (230 * (m.eta - 1.5)) / (9.5 * 9.5) : 115 / 5.6
    const doppler = 343 / (343 + (speed * dz) / range)
    const gain = (0.86 * Math.min(1, speed / 9)) / Math.sqrt(1 + (range / 12) ** 2)
    this.rail.move(now, m, { x: 9.39, y: 1.12, z: p.z + dz }, gain, (speed * doppler) / 20)
  }

  private depart() {
    const ctx = this.context
    if (!ctx || !this.mix) return
    const now = ctx.currentTime
    this.stopRail()
    const rail = engine(ctx, this.mix.action, (this.wheels ??= railBuffer(ctx)))
    this.rail = rail
    // The two departure cameras look down the track in opposite directions.
    rail.pan?.setValueAtTime(0.57, now)
    rail.pan?.setTargetAtTime(-0.61, now + 3.94, 0.048)
    rail.source.playbackRate.setValueAtTime(0.04, now + 1)
    rail.source.playbackRate.linearRampToValueAtTime(1.155, now + 8)
    rail.level.setValueAtTime(0, now + 1)
    rail.level.linearRampToValueAtTime(0.68, now + 3.42)
    rail.level.setValueAtTime(0.72, now + 6.02)
    rail.level.linearRampToValueAtTime(0, now + 7.86)
    rail.source.stop(now + 8)
  }

  // Both contacts are attached to the same action in the wide and
  // reverse shots. Project onto the current camera's right vector so
  // the rail changes side when the lens is looking out of the cabin.
  boarding(from: number, to: number, camera: { position: Point; matrixWorld: { elements: ArrayLike<number> } }) {
    if (from >= to || to - from > 0.101) return
    if (from < 4 && to >= 4) this.play('dock', 0, 0, false, false, 1, { gain: 0.42 })
    const rail = from < 5.36 && to >= 5.36
    if (!rail && !(from < 6.29 && to >= 6.29)) return
    const dx = (rail ? 0.775 : 0.035) - camera.position.x
    const dz = (rail ? -28.886 : -30.1) - camera.position.z
    const axes = camera.matrixWorld.elements
    const pan = (dx * axes[0] + dz * axes[2]) / Math.max(0.8, Math.hypot(dx, dz))
    this.play(rail ? 'railGrip' : 'sleeve', pan * 0.87, Math.hypot(dx, dz), false, false, 1, {
      gain: rail ? 0.36 : 0.19,
    })
  }

  // The camera can be several metres ahead of the player during boarding.
  // Use its right and forward vectors for the direct sound. Leave the
  // player's own cadence and the priority bus for combat warnings alone.
  footfalls(steps: Footfall[], camera: { position: Point; matrixWorld: { elements: ArrayLike<number> } }) {
    if (this.muted) return
    const p = camera.position
    const a = camera.matrixWorld.elements
    const crowd = 1 / Math.sqrt(1 + 0.28 * (steps.length - 1))
    for (const step of steps) {
      const x = step.x - p.x, y = step.y - p.y, z = step.z - p.z
      const d = Math.max(0.25, Math.hypot(x, y, z))
      if (d >= 13) continue
      const pan = (x * a[0] + y * a[1] + z * a[2]) / d
      const forward = -(x * a[8] + y * a[9] + z * a[10]) / d
      const gain = 0.81 * step.weight * crowd * (1 - d / 13) / (1 + 0.078 * d * d)
      this.play(step.surface, pan, d, false, false, forward, { gain })
    }
  }

  private stopFixture(voice: AudioBufferSourceNode) {
    const now = this.context?.currentTime ?? 0
    this.voices.get(voice)?.setTargetAtTime(0, now, 0.006)
    voice.stop(now + 0.04)
    this.fixtures.delete(voice)
  }

  private stopFixtures() {
    for (const voice of this.fixtures.keys()) this.stopFixture(voice)
  }

  private fixture(m: Mission, name: ArcadeCue, anchor: Point, gain = 1) {
    const dx = anchor.x - m.player.x, dz = m.player.z - anchor.z
    const d = Math.hypot(dx, anchor.y - m.player.y, dz)
    const angle = Math.atan2(dx, dz) - m.yaw
    // The breaker is struck by hand. A ray to the centre of the panel
    // would be stopped by the panel's own collision box.
    const blocked = name !== 'breaker' && !m.canSee(m.player, anchor)
    this.play(name, Math.sin(angle) * 0.82, d, false, blocked, Math.cos(angle), { anchor, gain })
  }

  private arcade(m: Mission) {
    if (m.rescued || m.status !== 'playing') {
      if (this.fixtures.size) this.stopFixtures()
      return
    }
    if (
      m.flash || m.pain || m.reload || m.enemies.some((e) => e.target) ||
      m.events.some((e) => e.type === 'sound' && (e.name === 'short' || e.name === 'laser' || e.name === 'warn'))
    ) this.quietUntil = m.time + 0.32
    const danger = m.time < this.quietUntil
    if (this.fixtures.size) for (const move of this.fixtures.values()) move(m, danger)
    if (danger) return
    const p = m.player
    if (!m.power) {
      // Match the kiosk's one-second standby pulse on simulation time.
      // Never queue a loop that can survive muting or a return to the kiosk.
      const beat = Math.floor(m.time)
      if (
        m.phoneAt < 0 && this.pulses < 3 && beat > 0 && beat !== this.busyBeat && m.time - beat < 0.09 &&
        Math.hypot(payphone.x - p.x, payphone.z - p.z) < 8.3
      ) {
        this.busyBeat = beat
        this.fixture(m, 'offHook', payphone, 1 - 0.31 * this.pulses)
        this.pulses++
      }
      if (!this.vented && Math.hypot(steamer.x - p.x, steamer.z - p.z) < 10.1) {
        this.vented = true
        this.fixture(m, 'steamer', steamer)
      }
    } else if (m.power === 2 && !this.answered && Math.hypot(shelter.x - p.x, shelter.z - p.z) < 11) {
      this.answered = true
      this.fixture(m, 'insideDoor', shelter)
    }
  }

  // A new aim point is created on every acquisition, even when a drone
  // switches away from the bus. Observe actual charge crossings, never
  // schedule sounds from the nominal attack duration. Ignore stale phases
  // on resume, and only let the most imminent contact through each frame.
  private mechanisms(m: Mission) {
    if (m.status !== 'playing' || m.transforming) return
    let best: Enemy | undefined
    let soonest = Infinity
    let cue: ProjectorCue | WingCue = 'shroud'
    for (const e of m.enemies) {
      if (!e.target || e.attacksBus || e.attacksHostages) continue
      // Follow the visible dive vanes, the marksman's iris, or the
      // three-stage projector. Sample crossings on the simulation clock.
      const phase = e.role
        ? Number(e.charge >= (e.role === 'interceptor' ? 0.48 : 0.63))
        : e.charge >= 0.79 ? 3 : e.charge >= 0.43 ? 2 : e.charge >= 0.12 ? 1 : 0
      const before = this.mechanismPhases.get(e.target)
      if (before === phase) continue
      this.mechanismPhases.set(e.target, phase)
      if (before === undefined || before > phase || !m.threatensPlayer(e)) continue
      const remaining = (1 - e.charge) * m.windup(e)
      if (remaining >= soonest || remaining < 0.065) continue
      soonest = remaining
      best = e
      if (e.role) cue = e.role === 'interceptor' ? 'brakeFold' : 'focusRing'
      else cue = phase === 1 ? 'shroud' : phase === 2 ? 'railStop' : 'detent'
    }
    if (!best) return
    // Preserve the jump window and any closer overhead impact. This
    // crossing is consumed even when a higher priority alarm wins.
    if (m.boss) {
      const eta = m.surgeETA
      if (eta < m.surgeLead(eta) || Math.min(m.barrageETA, m.missileETA) < Math.min(0.68, soonest)) return
    }
    // Each acquisition keeps its bearing, but listen for moving parts
    // only on the drone about to shoot. Never replay a skipped contact.
    for (const e of m.enemies) {
      if (e !== best && e.target && (1 - e.charge) * m.windup(e) < soonest && m.threatensPlayer(e)) return
    }
    const dx = best.x - m.player.x, dz = m.player.z - best.z
    const bearing = Math.atan2(dx, dz) - m.yaw
    const d = Math.hypot(dx, best.y - m.player.y, dz)
    this.play(cue, 0.89 * Math.sin(bearing), d, false, false, Math.cos(bearing), { variant: best.role ?? best.kind })
  }

  private retireApproaches(playing?: Mission) {
    if (this.arc && (playing?.waveZ == null || playing.waveZ > playing.player.z + 11)) {
      const now = this.context!.currentTime
      this.arc.silence(now)
      this.arc.source.stop(now + 0.11)
      this.arc = undefined
    }
    for (const [shot, voice] of this.diving) {
      if (playing?.missiles.includes(shot)) continue
      const now = this.context!.currentTime
      voice.silence(now)
      voice.source.stop(now + 0.046)
      this.diving.delete(shot)
    }
  }

  private ordnance(m: Mission) {
    const live = m.boss && m.status === 'playing' && !m.transforming
    if (this.diving.size || this.arc) this.retireApproaches(live ? m : undefined)
    if (!live) return
    const p = m.player
    if (m.waveZ !== null && m.waveZ <= p.z + 11 && this.context && this.mix) {
      const ctx = this.context
      this.arc ??= engine(ctx, this.mix.action, this.sample(ctx, 'surfaceArc', {}), 0.34)
      const dz = p.z - m.waveZ
      const d = Math.hypot(p.y - 0.72, dz)
      const gain = Math.min(1, (11 + dz) / 8) * 0.61 / (1 + 0.052 * d)
      const speed = 0.62 + 0.44 / (1 + d * 0.11) + 0.11 * Math.tanh(dz)
      // An ordinary cover ray cannot block the deck-wide electrical front.
      this.arc.move(ctx.currentTime, m, { x: p.x, y: 0.72, z: m.waveZ }, gain, speed, 0.68, true)
    }
    // Ports remember firings that are intercepted within a render tick.
    // The scheduled time can move a few ms when the round actually leaves.
    for (let i = 0; i < m.ports.length; i++) {
      const when = m.ports[i]
      if (when > m.time || when < m.time - 0.1 || when <= this.launches[i] + 0.1) continue
      const port = i % 6, side = i < 6 ? -1 : 1
      const shot = m.missiles.find((r) => r.side === side && r.port === port)
      if (shot && shot.progress < 0) continue
      if (!shot && !m.events.some((e) => e.type === 'sound' && e.interceptVelocity)) continue
      this.launches[i] = when
      const from = shot?.from ?? releasePoint(m.boss!, when, m.bossPhase, side, port)
      const dx = from.x - p.x, dz = p.z - from.z
      const bearing = Math.atan2(dx, dz) - m.yaw
      const d = Math.hypot(dx, from.y - p.y, dz)
      this.play('ignition', 0.91 * Math.sin(bearing), d, false, false, Math.cos(bearing), {
        speed: 1 + 0.043 * side + (port - 2.5) * 0.006,
      })
    }
    // The arc's final .44 and launch spacing of .24 keep this to two
    // simultaneous air sounds. Pan narrows for a directly overhead threat.
    for (const shot of m.missiles) {
      const ctx = this.context
      if (!ctx || !this.mix || shot.progress < 0.56) continue
      let voice = this.diving.get(shot)
      if (!voice) {
        voice = engine(ctx, this.mix.action, this.sample(ctx, 'descent', {}), 0.19)
        this.diving.set(shot, voice)
      }
      const axis = { x: 0, y: 0, z: 0 }
      const at = missileAt(shot, shot.progress, undefined, axis)
      const x = p.x - at.x, y = p.y - at.y, z = p.z - at.z
      const distance = Math.max(0.1, Math.hypot(x, y, z))
      const approach = (x * axis.x + y * axis.y + z * axis.z) / (distance * m.flightTime)
      const speed = (0.84 + 0.04 * shot.side + 0.23 * shot.progress) / (1 - approach / 343)
      const gain = Math.min(1, (shot.progress - 0.56) * 7) * 1.06 / (1 + 0.047 * distance)
      voice.move(ctx.currentTime, m, at, gain, speed, Math.hypot(x, z) / distance)
    }
  }

  // The director cuts away from the player's frozen head. Use the
  // camera right and back axes so the platforms land where we see them.
  private structure(m: Mission, cue: 'shear' | 'truss' | 'deckDrop', at: Point, variation: number) {
    const eye = this.cutCamera?.position ?? m.player
    const v = this.cutCamera?.matrixWorld.elements
    const x = at.x - eye.x, y = at.y - eye.y, z = at.z - eye.z
    const d = Math.max(0.01, Math.hypot(x, y, z))
    const right = v ? x * v[0] + y * v[1] + z * v[2] : x * Math.cos(m.yaw) + z * Math.sin(m.yaw)
    const back = v ? x * v[8] + y * v[9] + z * v[10] : -x * Math.sin(m.yaw) + z * Math.cos(m.yaw)
    this.play(cue, Math.tanh(1.73 * right / d), d, false, false, -back / d, {
      speed: 1 + 0.063 * variation,
      gain: cue === 'deckDrop' ? 0.9 : 1,
    })
  }

  private bridge(m: Mission, camera?: Eye) {
    this.ordnance(m)
    this.cutCamera = m.transforming ? camera : undefined
    if (m.transforming) {
      for (const [i, hit] of collapseHits.entries()) {
        // The beam burns through the upper flange just after the cut
        // to the road camera. Never play missed cuts on a late resume.
        const release = hit - 0.75
        if (this.cutAge < release && m.collapseAge >= release && m.collapseAge - release < 0.1)
          this.structure(m, 'shear', { x: i ? -8.1 : 6.3, y: 18, z: i ? -12 : 0 }, i ? -1 : 1)
      }
    } else if (m.surgeResult && m.surgeTime > this.lastWave && m.time - m.surgeTime < 0.1) {
      const travel = Math.sin(m.yaw)
      const gain = 0.86 / (1 + 0.13 * m.height)
      this.play('deckPass', -0.24 * travel, 0, false, false, 1, { gain, travel })
      if (m.surgeResult === 'clear')
        this.play('waveClear', 0.23 * travel, 0, false, false, 1, { gain, travel })
    }
    this.lastWave = m.surgeTime
    this.cutAge = m.collapseAge
  }

  private releasePiston() {
    const source = this.piston
    if (!source || !this.context) return
    const now = this.context.currentTime
    this.voices.get(source)?.setTargetAtTime(0, now, 0.004)
    source.stop(now + 0.023)
    this.piston = undefined
  }

  private rememberFooting(m: Mission) {
    this.grounded = m.grounded
    this.lastJump = m.jumpedAt
    this.lastLanding = m.landedAt
  }

  private jumpBoots(m: Mission) {
    // The last grounded substep and the next launch can be in one
    // render. Resolve them in order, including the platform's response.
    const touch = m.landedAt > this.lastLanding && m.time - m.landedAt < 0.1
    const push = m.jumpedAt > this.lastJump && m.time - m.jumpedAt < 0.1
    if (touch && m.landingSpeed > 1) {
      const side = this.left ? -1 : 1
      const load = Math.min(1, m.landingSpeed / 8)
      const step = m.landingStep
      // A stationary, single jump can land without any stride event.
      // play('step') coalesces it with a boosted landing or running step.
      this.weight = 1.12 + 0.52 * load
      this.play('step')
      if (m.grounded)
        this.play('rebound', side * 0.19, 0, false, false, 1, {
          gain: (0.36 + 0.71 * load) * (step >= 0 ? 0.67 : 1),
          speed: 1.14 - 0.22 * load,
        })
      if (step >= 0)
        this.play('deckFlex', side * 0.09, 0, false, false, 1, {
          speed: (m.chapter === 4 ? 1.25 : 1.08) - 0.075 * step,
          gain: 0.33 + 0.59 * load,
        })
    }
    // Losing support at an edge also unlocks a boost. Skip the intake
    // entirely if two taps have already spent the charge this frame.
    if (push || (this.grounded && !m.grounded)) {
      const side = this.left ? -1 : 1
      if (push)
        this.play('toeOff', side * 0.18, 0, false, false, 1, {
          gain: m.boosted || touch ? 0.63 : 1 + 0.19 * m.sprint,
        })
      if (!m.boosted) this.play('airLatch', -side * 0.28)
    }
  }

  flight(m: Mission, camera?: Eye) {
    if (this.listener !== m) {
      this.lastShot.rifle = this.lastShot.pistol = -Infinity
      this.cases.length = 0
      if (this.fixtures.size) this.stopFixtures()
      if (this.diving.size || this.arc) this.retireApproaches()
      this.cutCamera = undefined
      this.launches.fill(-Infinity)
      this.cutAge = -1
      this.lastWave = -Infinity
      this.releasePiston()
      if (this.listener) {
        this.lastJump = this.lastLanding = -Infinity
        this.grounded = true
      }
      this.busyBeat = -1
      this.pulses = this.quietUntil = 0
      this.vented = this.answered = false
    }
    this.listener = m
    if (this.cases.length) this.brass(m)
    if (m.chapter === 1 && !m.range) this.platform(m)
    if (this.muted || m.range || !this.mix) {
      this.rememberFooting(m)
      if (m.chapter === 5) {
        for (let i = 0; i < m.ports.length; i++) if (m.ports[i] <= m.time) this.launches[i] = m.ports[i]
        this.cutAge = m.collapseAge
        this.lastWave = m.surgeTime
      }
      return
    }
    if (m.chapter === 2) this.arcade(m)
    if (m.chapter === 5) this.bridge(m, camera)
    if (m.chapter === 4) {
      // Let acquisition, flyby and the pod's fuse cut through the
      // settling metal. A normal laser can still overlap its own hit.
      for (const e of m.events) {
        if (e.type !== 'sound') continue
        if (e.name === 'warn' || e.name === 'podTick' || e.name === 'flyby' || e.name === 'pain' || e.name === 'radio')
          this.quietUntil = m.time + 0.18
      }
      if (this.fixtures.size) for (const move of this.fixtures.values()) move(m, m.time < this.quietUntil)
    }
    if (this.leaves.size) for (const move of this.leaves.values()) move(m)
    this.mechanisms(m)
    this.mix.traffic.update(m)
    this.stepped = false
    this.surface = floorAt(m)
    const landing = !this.grounded && m.grounded
    this.weight = landing ? 1.74 : 1 + 0.32 * m.sprint - 0.61 * m.crouch
    if (m.boots && !m.transforming) this.jumpBoots(m)
    this.rememberFooting(m)
  }

  mute(muted: boolean, playing?: Mission) {
    if (muted) {
      this.cancelBriefing()
      this.mechanismPhases = new WeakMap()
      this.retireApproaches()
      this.releasePiston()
      this.cases.length = 0
      this.mix?.traffic.silence()
      if (this.fixtures.size) this.stopFixtures()
      this.stopRail()
    }
    this.muted = muted
    if (!muted && playing && !this.mix) this.start(playing, true)
    if (!muted && this.resumeWarmup) {
      this.resumeWarmup()
      this.resumeWarmup = undefined
    }
    if (this.context && this.mix) {
      this.mix.output.gain.setTargetAtTime(muted ? 0 : volume, this.context.currentTime, 0.009)
    }
  }

  pause() {
    this.cancelBriefing()
    if (this.context) void this.context.suspend().catch(() => {})
  }

  skipDialogue() {
    for (const voice of this.sceneSounds) voice.stop()
    this.sceneSounds.clear()
    this.leaves.clear()
  }

  private brass(m: Mission) {
    for (let i = this.cases.length - 1; i >= 0; i--) {
      const shell = this.cases[i]
      if (!landed(shell, m)) continue
      this.cases.splice(i, 1)
      const { p } = shell
      const angle = Math.atan2(p.x - m.player.x, m.player.z - p.z) - m.yaw
      const distance = Math.hypot(p.x - m.player.x, p.z - m.player.z)
      this.play('brass', Math.sin(angle) * 0.76, distance, false, !m.canSee(m.player, p), Math.cos(angle), {
        floor: ground(m, p),
        gain: (shell.pistol ? 0.83 : 1) / (1 + distance * 0.26),
      })
    }
  }

  private report(m: Mission, gun: Gun) {
    const muzzle = m.loadout[gun].muzzle
    const quiet = muzzle === 'suppressor'
    // A cooled suppressor gives a short pop that recedes on a burst.
    // Use mission time, so pausing and wall-clock stalls cannot change it.
    const gap = m.time - this.lastShot[gun]
    this.lastShot[gun] = m.time
    const firstPop = quiet ? Math.min(1, Math.max(0, (gap - 0.28) / 1.32)) : 0
    const lastRound = m.weapon === gun && m.ammo === 0
    this.play(gun, 0.042 * (1 - m.aim), 0, quiet, false, 1, { muzzle, lastRound, firstPop })
    this.cases.push(eject(m, gun === 'pistol'))
    // Only a nearby surface hit returns a slap. A drone, open sky or an
    // invisible boundary cannot reflect pressure back into the listener.
    for (const shot of m.events) {
      if (shot.type !== 'tracer' || shot.hostile) continue
      const dx = shot.to.x - m.player.x
      const dy = shot.to.y - m.player.y
      const dz = shot.to.z - m.player.z
      const d = Math.hypot(dx, dy, dz)
      if (d >= 4.8 || d < 0.01) return
      for (const mark of m.events) {
        if (mark.type !== 'mark' || mark.at !== shot.to) continue
        const n = mark.normal
        const facing = Math.abs(dx * n.x + dy * n.y + dz * n.z) / d
        const pan = -0.67 * (n.x * Math.cos(m.yaw) + n.z * Math.sin(m.yaw))
        const strength = quiet ? 0.22 : muzzle === 'brake' ? 1.26 : 1
        this.play('slap', pan, 2 * d, false, false, 1, { gain: strength * facing * (1 - d / 4.8) })
        return
      }
    }
  }

  contact(m: Mission, e: Contact) {
    if (!this.mix || this.muted) return
    if (m.chapter === 5) {
      // 'ignition' announces a salvo to the simulation. flight() owns
      // the real rail times, including missiles that track a later target.
      if (e.name === 'ignition') return
      if (m.transforming) {
        if (e.name === 'unfold') this.play('fracture', 0.48, 0, false, false, 1, { gain: 0.69 })
        if (e.name === 'blast' && e.at && !e.interceptVelocity) {
          const at = e.at
          const bay = bridgeSteps.findIndex(([x, z]) => x === at.x && z === at.z)
          if (bay >= 0) return this.structure(m, 'deckDrop', at, 1 - bay)
          if (collapseCover.some(([x, z]) => x === at.x && z === at.z))
            return this.structure(m, 'truss', at, at.x < 0 ? 1 : -1)
        }
      }
    }
    if (m.chapter === 2 && (e.name === 'dial' || e.name === 'ring')) {
      return this.fixture(m, e.name, e.at ?? payphone)
    }
    if (m.chapter === 2 && !m.rescued && e.name === 'power') {
      const panel = m.area.nodes[m.power - 1]
      if (panel) {
        const side = Math.sign(panel.x)
        this.fixture(m, 'breaker', panel, 0.83)
        this.fixture(m, 'ballast', { x: side * 2.46, y: 3.34, z: -side * 15 })
        return
      }
    }
    if (m.chapter === 3 && m.freedom === 1 && !m.wave && e.name === 'alarm') {
      // The old two-second alarm overlapped the first wave and gave no
      // indication of which mechanism the player had actuated.
      const panel = m.area.nodes[0]
      for (const [cue, x, y, z] of [
        ['releaseStop', panel.x - 0.261, 0.939, panel.z + 0.336],
        ['scanPark', 0, 2.6, 0],
      ] as const) {
        const dx = x - m.player.x, dz = m.player.z - z
        const angle = Math.atan2(dx, dz) - m.yaw
        const distance = Math.hypot(dx, y - m.player.y, dz)
        this.play(cue, Math.sin(angle) * 0.78, distance, false, false, Math.cos(angle))
      }
      return
    }
    if (m.chapter === 3 && m.freedom === 2 && e.name === 'power') {
      for (const leaf of [-1, 1] as const) {
        const at = exitRunner(leaf)
        const dx = at.x - m.player.x, dz = m.player.z - at.z
        const angle = Math.atan2(dx, dz) - m.yaw
        const distance = Math.hypot(dx, at.y - m.player.y, dz)
        this.play('hallLeaf', 0.88 * Math.sin(angle), distance, false, !m.canSee(m.player, at), Math.cos(angle), { leaf })
      }
      return
    }
    if (e.name === 'rifle' || e.name === 'pistol') return this.report(m, e.name)
    const p = e.at
    if (e.name === 'pain' && p) {
      // The hit is on the listener. Retain its bearing, not the range
      // delay of the attacker's discharge. A direct overhead hit is central.
      const dx = p.x - m.player.x
      const dz = m.player.z - p.z
      const angle = Math.hypot(dx, dz) < 0.2 ? 0 : Math.atan2(dx, dz) - m.yaw
      const count = m.events.filter((v) => v.type === 'sound' && v.name === 'pain').length
      return this.play('pain', 0.61 * Math.sin(angle), 0, false, false, Math.cos(angle), {
        gain: 1 / Math.sqrt(Math.max(1, count)),
      })
    }
    if (e.name === 'boost') return this.play('boost', this.left ? -0.26 : 0.26)
    if (!p) return this.play(e.name)
    const dx = p.x - m.player.x, dy = p.y - m.player.y, dz = p.z - m.player.z
    const distance = Math.hypot(dx, dy, dz)
    const detail: Detail = {}
    if (e.name === 'blast' && e.interceptVelocity) {
      // Start at the visible hit. Project the fragment trail into the
      // listener's right axis, reducing the pan for high overhead hits.
      const v = e.interceptVelocity
      const c = Math.cos(m.yaw), s = Math.sin(m.yaw)
      const range = Math.max(0.01, distance)
      const pan = (dx * c + dz * s) / range
      const forward = (dx * s - dz * c) / range
      detail.travel = Math.tanh((0.24 * (v.x * c + v.z * s)) / Math.max(3, distance))
      detail.closingSpeed = -(v.x * dx + v.y * dy + v.z * dz) / range
      let count = 0
      for (const event of m.events) if (event.type === 'sound' && event.interceptVelocity) count++
      detail.gain = 0.86 / Math.max(1, count)
      return this.play('airburst', pan, distance, false, !m.canSee(m.player, p), forward, detail)
    }
    const angle = Math.atan2(dx, m.player.z - p.z) - m.yaw
    if (e.name === 'podTick') {
      const pod = p as BreachPod
      // A low frame rate can put both the last fuse beat and a successful
      // intercept in the same batch. Never announce an expired threat.
      if (!m.pods.some((live) => live.id === pod.id)) return
      detail.fuseProgress = Math.min(1, Math.max(0, (pod.age - pod.flight) / pod.fuse))
    }
    if (e.name === 'podTick' || e.name === 'podBreak' || e.name === 'podBlast') {
      // In a simultaneous clear retain both directions without summing
      // two coincident copies of the same pulse at full level.
      const count = m.events.filter((v) => v.type === 'sound' && v.name === e.name).length
      detail.gain = (1 + 0.39 * (detail.fuseProgress ?? 0)) / Math.max(1, count)
    }
    if (e.name === 'coachHit' || e.name === 'coachPatch') {
      detail.anchor = p
      // A repair can restart the coach within this very frame. Keep
      // the original clamp bay even after several movement substeps.
      detail.busOffset = e.name === 'coachPatch' ? m.repairZ : p.z - m.busZ
      if (e.name === 'coachHit') {
        detail.glass = p.y > 1.53
        detail.worn = m.busHP < 65
      }
    }
    if (m.range && (e.name === 'impact' || e.name === 'critical')) detail.range = true
    if (e.name === 'impact' && e.part === 'motor') detail.part = 'motor'
    if (e.name === 'laser' || e.name === 'impact') {
      const source = p as Partial<Enemy>
      detail.variant = source.role ?? source.kind
    }
    if (e.name === 'clatter') {
      detail.part = e.part
      detail.floor = ground(m, p)
      detail.gain = 0.23 + 0.77 * (e.strength ?? 1)
    }
    if (e.name === 'kill') {
      // The burst contains a snapshot even though the lethal hit removed
      // the drone. Keep simultaneous EMP kills from burying other cues.
      let count = 0
      for (const burst of m.events) {
        if (burst.type !== 'burst' || !burst.breakup) continue
        count++
        if (burst.at.x !== p.x || burst.at.y !== p.y || burst.at.z !== p.z) continue
        detail.variant = burst.breakup.variant
        detail.lens = burst.breakup.critical
      }
      detail.gain = 1 / Math.sqrt(Math.max(1, count))
    }
    if (e.name === 'flyby') {
      // The closest point already accounts for walls. Derive the signed
      // speed across the listener from the associated clipped tracer.
      for (const shot of m.events) {
        if (shot === e) break
        if (shot.type !== 'tracer' || !shot.hostile) continue
        const dx = shot.to.x - shot.from.x
        const dz = shot.to.z - shot.from.z
        detail.travel = (dx * Math.cos(m.yaw) + dz * Math.sin(m.yaw)) / Math.max(0.01, Math.hypot(dx, dz))
      }
      detail.gain = 1.44 / (1 + distance * 0.36)
    }
    if (e.name === 'deflect') {
      // Match the bright streak leaving the shield, even if several
      // contacts share this tick. Particle and sound share one hit point.
      for (const burst of m.events) {
        if (burst.type !== 'burst' || burst.at !== p || !burst.deflection) continue
        const ray = burst.deflection
        detail.travel = ray.x * Math.cos(m.yaw) + ray.z * Math.sin(m.yaw)
        break
      }
    }
    const cue = e.name === 'warn' && 'kind' in p ? acquisition(m, p as Enemy) : e.name
    if (cue) {
      if (cue === 'lock') {
        const frame = p as Enemy
        if (!m.threatensPlayer(frame)) return
        detail.variant = frame.role ?? frame.kind
      }
      const pan = Math.sin(angle) * (detail.anchor ? 0.82 : 1)
      this.play(cue, pan, distance, false, !m.canSee(m.player, p), Math.cos(angle), detail)
    }
  }

  private sample(ctx: Pick<AudioContext, 'createBuffer'>, name: Cue, detail: Detail, take = 0) {
    let key: string = name
    if (name === 'lock' || isProjectorCue(name)) key += '-' + detail.variant
    else if (name === 'impact' && detail.part === 'motor' && !detail.range) key += '-motor-' + take
    else if (name === 'hallLeaf') key += '-' + detail.leaf
    else if (name === 'coachHit') key += `-${!!detail.glass}-${!!detail.worn}`
    else if (name === 'rifle' || name === 'pistol') key += `-${detail.muzzle ?? 'standard'}-${take}`
    else if (name === 'step') key += `-${this.surface}-${this.left}`
    else if (name === 'impact' || name === 'critical')
      key += `-${detail.range ? 'range' : detail.variant === 'heavy'}-${take}`
    else if (isBossHit(name)) key += '-' + take
    else if (name === 'clatter' || name === 'brass') key += `-${detail.floor}-${detail.part}`
    else if (name === 'kill' || name === 'laser') key += `-${detail.variant}-${detail.lens}`
    let clip = this.samples.get(key)
    if (!clip) {
      const data = (name === 'step' ? footstep(this.surface, this.left) : effect(name, detail, take)).pcm
      if (
        name === 'blast' ||
        name === 'impact' ||
        name === 'critical' ||
        name === 'airburst' ||
        name === 'podBlast' ||
        name === 'podLaunch' ||
        name === 'podClamp' ||
        name === 'podBreak' ||
        isProjectorCue(name) ||
        isWingCue(name) ||
        name === 'hallLeaf' ||
        name === 'coachHit' ||
        name === 'coachPatch' ||
        name === 'laser' ||
        name === 'kill' ||
        name === 'boost' ||
        name === 'blackout' ||
        name === 'fracture' ||
        name === 'ignition' ||
        name === 'rupture' ||
        isStructure(name) ||
        name === 'core'
      ) {
        for (let i = 0; i < data.length; i++) data[i] = Math.tanh(data[i])
      }
      clip = ctx.createBuffer(1, data.length, rate)
      clip.getChannelData(0).set(data)
      this.samples.set(key, clip)
    }
    return clip
  }

  // The range and skipped intros can reach a target almost immediately.
  // Prepare the next shot and hit first, without advancing either sequence.
  private prepare(ctx: AudioContext, m: Mission) {
    const mix = this.mix
    const gun = m.weapon === 'pistol' ? 'pistol' : 'rifle'
    const other = gun === 'pistol' ? 'rifle' : 'pistol'
    const queue: [Cue, Detail, number?][] = []
    const target = { range: !!m.range }
    const airframe = (variant: Variant) =>
      queue.push(['kill', { variant, lens: false }], ['kill', { variant, lens: true }], ['laser', { variant }])
    for (let i = 0; i < 3; i++) {
      const shot = (this.shotIndex + i) % lockTake
      const hit = (this.hitIndex + i) % 3
      queue.push([gun, m.loadout[gun], shot], ['impact', target, hit], ['critical', target, hit])
      if (i === 0 && !m.range) {
        airframe('scout')
        if (m.chapter === 2) queue.push(['offHook', {}], ['steamer', {}])
      }
      if (m.chapter === 5) queue.push(['deflect', {}, hit], ['core', {}, hit], ['airburst', {}, hit])
    }
    if (!m.range) {
      // An EMP can destroy several different airframes in one step.
      queue.push(['lock', {}], ['pain', {}], ['short', {}], ['pulse', {}], ['blast', {}])
      if (m.chapter >= 4) {
        queue.push(['toeOff', {}], ['airLatch', {}], ['boost', {}], ['rebound', {}], ['deckFlex', {}])
      }
      if (m.chapter === 2 || m.chapter === 3) queue.push(['boot', {}], ['shoe', {}])
      if (m.chapter === 2) {
        queue.push(['dial', {}], ['ring', {}], ['breaker', {}], ['ballast', {}], ['insideDoor', {}])
      }
      if (m.chapter === 3) {
        queue.push(['dock', {}], ['railGrip', {}], ['sleeve', {}])
        queue.push(['ramp', {}], ['releaseStop', {}], ['scanPark', {}])
        queue.push(['hallLeaf', { leaf: -1 }], ['hallLeaf', { leaf: 1 }])
      }
      if (m.chapter === 4) queue.push(['wiper', {}])
      if (m.chapter === 3 || m.chapter === 4) {
        queue.push(['escortLock', {}], ['podLaunch', {}], ['podClamp', {}])
        queue.push(['podTick', {}], ['podBreak', {}], ['podBlast', {}])
      }
      airframe('heavy')
      airframe('interceptor')
      airframe('sniper')
      queue.push(['lock', { variant: 'sniper' }], ['lock', { variant: 'interceptor' }])
      queue.push(['focusRing', {}], ['brakeFold', {}])
      for (const variant of ['scout', 'heavy'] as const) {
        queue.push(['lock', { variant }], ['shroud', { variant }], ['railStop', { variant }], ['detent', { variant }])
      }
      for (let take = 0; take < 3; take++) queue.push(['impact', { part: 'motor' }, take])
      if (m.chapter === 5) {
        queue.push(['kill', {}], ['laser', {}], ['fracture', {}], ['ignition', {}], ['descent', {}])
        queue.push(['surge', {}], ['surfaceArc', {}], ['deckPass', {}], ['unfold', {}], ['rupture', {}], ['shear', {}])
        queue.push(['truss', {}], ['deckDrop', {}], ['waveClear', {}])
      }
      for (let take = 0; take < 3; take++) queue.push(['impact', { variant: 'heavy' }, take])
      if (m.chapter === 4) {
        queue.push(['coachPatch', {}])
        for (const worn of [false, true])
          queue.push(['coachHit', { glass: false, worn }], ['coachHit', { glass: true, worn }])
      }
    }
    queue.push([gun, m.loadout[gun], lockTake])
    for (let take = 0; take <= lockTake; take++) queue.push([other, m.loadout[other], take])
    const next = () => {
      if (this.mix !== mix) return
      if (this.muted) {
        this.resumeWarmup = schedule
        return
      }
      // Skip cached takes on retries. Bake at most one new buffer per slice.
      const size = this.samples.size
      while (this.samples.size === size) {
        const job = queue.shift()
        if (!job) return
        this.sample(ctx, ...job)
      }
      if (queue.length) schedule()
    }
    const schedule = () => {
      if (typeof requestIdleCallback === 'function') requestIdleCallback(next, { timeout: 50 })
      else window.setTimeout(next, 20)
    }
    schedule()
  }

  play(name: Cue, pan = 0, distance = 0, suppressed = false, blocked = false, forward = 1, detail: Detail = {}) {
    const ctx = this.context,
      mix = this.mix
    if (!ctx || !mix || this.muted || ctx.state === 'closed') return
    if (name === 'train') {
      // Arrival and express pass-bys follow the actual carriages in flight().
      if (this.listener && this.listener.status !== 'won') return
      this.depart()
      pan = 0.53
    }
    if (name === 'power' && this.listener?.chapter === 1) {
      const m = this.listener
      const panel = m.area.nodes[m.power - 1]
      if (panel) {
        const dx = panel.x - m.player.x
        const dz = m.player.z - panel.z
        pan = Math.sin(Math.atan2(dx, dz) - m.yaw) * 0.82
        distance = Math.hypot(dx, dz)
        // The close contactor is at the hand. The answering relay is
        // along the path to B or, after B, the turnout.
        const next = m.destination
        const direction = Math.atan2(next.x - m.player.x, m.player.z - next.z) - m.yaw
        this.play('bank', Math.sin(direction) * 0.77, 4)
      }
    }
    if (name === 'step') {
      // Landing and the first grounded stride can share a simulation tick.
      if (this.stepped) return
      this.stepped = true
      this.left = !this.left
      pan = this.left ? -0.14 : 0.14
    }
    const gun = name === 'rifle' || name === 'pistol'
    const bossHit = isBossHit(name)
    const take = gun
      ? this.shotIndex++ % lockTake
      : bossHit || name === 'impact' || name === 'critical'
        ? this.hitIndex++ % 3
        : 0
    const clip = this.sample(
      ctx,
      name,
      gun && suppressed ? { muzzle: 'suppressor' } : detail,
      gun && detail.lastRound ? lockTake : take,
    )
    const source = ctx.createBufferSource()
    source.buffer = clip
    const companion = name === 'boot' || name === 'shoe' || name === 'ramp'
    const sceneCue =
      companion ||
      name === 'intake' ||
      name === 'transfer' ||
      name === 'shelter' ||
      name === 'umbrella' ||
      name === 'pane' ||
      name === 'wiper' ||
      name === 'touchGlass' ||
      name === 'dock' ||
      name === 'railGrip' ||
      name === 'sleeve' ||
      name === 'hallLeaf' ||
      name === 'releaseStop' ||
      name === 'scanPark' ||
      name === 'knock'
    const wing = isWingCue(name)
    const mechanical = isProjectorCue(name) || wing
    const synced =
      sceneCue ||
      name === 'fracture' ||
      name === 'unfold' ||
      name === 'rupture' ||
      name === 'surge' ||
      name === 'shutter' ||
      name === 'train' ||
      name === 'canopy' ||
      name === 'bank' ||
      name === 'chain' ||
      name === 'doors'
    source.playbackRate.value = detail.speed ?? (
      name === 'podTick'
        ? 0.9 + 0.43 * (detail.fuseProgress ?? 0) ** 2
        : detail.anchor || mechanical
          ? 1
          : 1 + this.variation() * (name === 'step' || companion ? 0.107 : synced ? 0 : 0.032)
    )
    // Different bays have slightly different resonances. Keep the
    // clamp locked to its animation and the gun's random stream intact.
    if (name === 'coachHit') source.playbackRate.value += 0.018 * (detail.busOffset ?? 0)
    if (name === 'airburst') {
      source.playbackRate.value += Math.max(-0.1, Math.min(0.1, (detail.closingSpeed ?? 0) / 343))
    }
    if (
      name === 'impact' ||
      name === 'critical' ||
      name === 'clatter' ||
      name === 'brass' ||
      name === 'ricochet' ||
      name === 'flyby'
    ) {
      // The fracture transient carries through the rifle report, with
      // enough variation that successive hits do not phase together.
      source.playbackRate.value += this.variation() * (name === 'brass' ? 0.144 : 0.069)
    }
    const level = ctx.createGain()
    const now = ctx.currentTime
    const reload =
      name === 'seatPistol' || name === 'seatRifle' || name === 'tug' || name === 'rack' || name === 'slideClose'
    const warning = name === 'warn' || name === 'lock' || name === 'escortLock'
    // Keep the tick audible across a barrier without ducking other cues
    // on every beat. Launch and mechanical sounds remain in the room.
    const fuse = name === 'podTick'
    const priority =
      warning ||
      fuse ||
      reload ||
      name === 'pain' ||
      name === 'radio' ||
      name === 'critical' ||
      name === 'flyby' ||
      name === 'core'
    if (name === 'radio' && this.piston) mix.focus(now, 0.21)
    else if (warning) mix.focus(now, name === 'warn' ? 0.48 : 0.17)
    else if (reload || name === 'flyby' || name === 'pain') mix.focus(now, 0.104)
    const covered = blocked && !priority
    const weight = name === 'step' ? this.weight : warning ? 1.28 : reload ? 1.14 : 1
    // Rear sources lose some treble at the pinna. This also distinguishes
    // a centred shot from directly behind when listening on a mono speaker.
    const rear = Math.max(0, -forward)
    const rail = name === 'ignition'
    const floor = warning || fuse ? 0.66 : bossHit ? 0.55 : name === 'fracture' || rail || wing ? 0.46 : 0
    const attenuation = Math.max(floor, 1 / Math.sqrt(1 + (distance / 13) ** 2))
    level.gain.value = (detail.gain ?? 1) * (covered ? 0.48 : weight) * attenuation
    // For coincident strikes, attenuate the first sample too: the bus
    // can be closer than the attack time of the ducking envelope.
    if (detail.busOffset !== undefined && this.listener && this.listener.time < this.quietUntil)
      level.gain.value *= coachDuck
    // A quick tap can interrupt the intake at any point. Similarly a
    // landing can immediately become the next launch. Keep a single
    // active valve through these transitions, always on the action bus.
    const piston = name === 'airLatch' || name === 'boost' || name === 'rebound'
    if (piston) {
      this.releasePiston()
      this.piston = source
    }
    if (name === 'canopy') {
      this.vent = source
      source.loop = true
      level.gain.value = 0
      level.gain.setTargetAtTime(1, now, 0.094)
    }
    const cutoff = covered ? 870 : 11200 / (1 + rear * 2.4 + Math.max(0, distance - 6) * 0.048)
    const filter = cutoff < 10500 || detail.leaf || detail.anchor ? ctx.createBiquadFilter() : null
    if (filter) {
      filter.type = 'lowpass'
      filter.frequency.value = Math.min(ctx.sampleRate * 0.46, Math.max(priority ? 3150 : 640, cutoff))
      filter.Q.value = -3
      source.connect(filter)
      filter.connect(level)
    } else source.connect(level)
    const prompt = warning || fuse || name === 'fracture' || rail || wing || isStructure(name)
    const start = ctx.currentTime + Math.min(prompt ? 0.024 : 0.11, distance / 343)
    if (gun && suppressed && detail.firstPop) {
      const gain = level.gain.value
      level.gain.setValueAtTime(gain * (1 + 0.38 * detail.firstPop), start)
      level.gain.linearRampToValueAtTime(gain, start + 0.012)
    }
    const stereo = ctx.createStereoPanner?.()
    if (stereo) {
      const center = Math.max(-0.93, Math.min(0.93, pan))
      stereo.pan.value = center
      if (gun) {
        // Locate the port and action just to the right. Let the direct
        // crack stay centred and keep the wall sends independent.
        const near = name === 'rifle' ? 0.26 : 0.14
        stereo.pan.setValueAtTime(center, start + 0.006)
        stereo.pan.linearRampToValueAtTime(Math.min(1, center + near), start + 0.014)
        stereo.pan.setTargetAtTime(center, start + (detail.lastRound ? 0.028 : 0.069), 0.013)
      } else if (name === 'boost' || name === 'airLatch') {
        // One boot opens a fraction ahead of the other. Centre the
        // exhaust tail, so it cannot be mistaken for a moving threat.
        stereo.pan.setValueAtTime(center, start + 0.005)
        stereo.pan.linearRampToValueAtTime(-center, start + 0.014)
        stereo.pan.setTargetAtTime(0, start + 0.026, 0.024)
      } else if ((name === 'deflect' || name === 'airburst') && detail.travel !== undefined) {
        stereo.pan.setValueAtTime(center, start)
        stereo.pan.linearRampToValueAtTime(
          Math.min(0.93, Math.max(-0.93, center + 0.69 * detail.travel)),
          start + (name === 'airburst' ? 0.24 : 0.114),
        )
      } else if (detail.travel !== undefined) {
        const travel = detail.travel * 0.79
        // Move through the closest point at the snap of the pressure front.
        stereo.pan.setValueAtTime(pan * 0.18 - travel, start)
        stereo.pan.linearRampToValueAtTime(center, start + 0.023)
        stereo.pan.linearRampToValueAtTime(pan * 0.18 + travel, start + 0.101)
      }
      level.connect(stereo)
    }
    const spatial = stereo ?? level
    if (detail.anchor && filter) {
      const offset = detail.busOffset
      const coach = offset !== undefined
      const at = coach ? { ...detail.anchor } : detail.anchor
      const repairAt = this.listener?.repairAt
      // Keep a sound fixed to its source as the listener turns or passes
      // behind cover. Yield immediately on acquisition, ease back slowly.
      const move = (m: Mission, danger: boolean) => {
        if (name === 'offHook' && m.phoneAt >= 0) return this.stopFixture(source)
        if (name === 'coachPatch' && m.repairAt !== repairAt) return this.stopFixture(source)
        if (coach) at.z = m.busZ + offset
        const now = ctx.currentTime
        const dx = at.x - m.player.x, dz = m.player.z - at.z
        const d = Math.hypot(dx, at.y - m.player.y, dz)
        const angle = Math.atan2(dx, dz) - m.yaw
        const clear = name === 'breaker' || m.canSee(m.player, at)
        const duck = danger && name !== 'breaker' && name !== 'dial'
        const radius = coach ? 17 : name === 'ring' ? 14 : 7.5
        const gain = (detail.gain ?? 1) * (clear ? 1 : 0.48) / (1 + (d / radius) ** 2)
        const scale = duck ? (coach ? coachDuck : name === 'ring' ? 0.32 : 0.09) : 1
        stereo?.pan.setTargetAtTime(Math.sin(angle) * 0.82, now, 0.023)
        level.gain.setTargetAtTime(gain * scale, now, duck ? 0.008 : 0.044)
        const cutoff = (name === 'insideDoor' ? 1850 : 9200) / (1 + Math.max(0, -Math.cos(angle)) * 1.77)
        filter.frequency.setTargetAtTime(clear ? cutoff : 870, now, 0.025)
      }
      if (this.listener) move(this.listener, this.listener.time < this.quietUntil)
      this.fixtures.set(source, move)
    }
    if (detail.leaf && filter) {
      // Players often turn through 180 degrees on the last kill. Let the
      // sound lead them to the newly open exit even while they turn.
      const side = detail.leaf
      const at = exitRunner(side)
      const move = (m: Mission) => {
        const now = ctx.currentTime
        const u = Math.max(0, Math.min(1, (now - start) / hallTravel))
        at.x = side * (1.104 + 2.29 * u * u * (3 - 2 * u))
        const dx = at.x - m.player.x, dz = m.player.z - at.z
        const d = Math.hypot(dx, at.y - m.player.y, dz)
        const angle = Math.atan2(dx, dz) - m.yaw
        const clear = m.canSee(m.player, at)
        stereo?.pan.setTargetAtTime(Math.sin(angle) * 0.88, now, 0.022)
        level.gain.setTargetAtTime((clear ? 1 : 0.48) / Math.sqrt(1 + (d / 13) ** 2), now, 0.035)
        const cutoff = 9800 / (1 + Math.max(0, -Math.cos(angle)) * 2.4 + Math.max(0, d - 6) * 0.048)
        filter.frequency.setTargetAtTime(clear ? cutoff : 870, now, 0.031)
      }
      this.leaves.set(source, move)
    }
    spatial.connect(priority ? mix.limiter : mix.action)
    // A source off to one side still reflects into the opposite ear. Send
    // the mono signal to the stereo room before applying direct-source pan.
    if (gun) {
      const muzzle = suppressed ? 'suppressor' : detail.muzzle ?? 'standard'
      level.connect(mix.gunRoom[muzzle])
      if (this.listener) {
        mix.walls.position(this.listener, muzzle)
        level.connect(mix.walls.send)
      }
    } else if (!priority) {
      level.connect(name.startsWith('pod') || mechanical || name === 'airburst' || detail.anchor ? mix.podRoom : mix.room)
    }
    this.voices.set(source, level.gain)
    if (sceneCue) this.sceneSounds.add(source)
    source.onended = () => {
      this.voices.delete(source)
      if (this.piston === source) this.piston = undefined
      this.sceneSounds.delete(source)
      if (detail.anchor) this.fixtures.delete(source)
      if (this.leaves.size) this.leaves.delete(source)
      source.disconnect()
      filter?.disconnect()
      level.disconnect()
      stereo?.disconnect()
    }
    source.start(start)
  }

  dispose() {
    this.cancelBriefing()
    this.clearPlayback()
    if (this.context) void this.context.close().catch(() => {})
    this.wheels = undefined
    this.finishRain = undefined
    this.samples.clear()
    this.mix = undefined
    this.context = undefined
  }
}
