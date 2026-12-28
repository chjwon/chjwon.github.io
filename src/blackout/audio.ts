import type { Sound, Mission, Enemy } from './mission'

// Bake one-shot effects once in memory. A burst then costs one source and
// one panner per shot, independent of how many layers make up its sound.
const rate = 24000
const tau = Math.PI * 2
const volume = 0.66
const random = () => Math.random() * 2 - 1
const filterRate = (hz: number) => 1 - Math.exp((-tau * hz) / rate)

class Clip {
  readonly pcm: Float32Array
  constructor(seconds: number, data?: Float32Array) {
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

  metal(at: number, gain: number, hz: number) {
    return this.noise(at, 0.057, gain, 950, 8900)
      .sweep(at, 0.086, 0.42 * gain, hz, hz * 0.95)
      .sweep(at + 0.002, 0.139, 0.21 * gain, hz * 2.48, hz * 2.46)
  }
}

function effect(name: Sound): Clip {
  switch (name) {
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
    case 'pistol':
      return new Clip(0.7)
        .noise(0, 0.063, 1.35, 1250, 11100, 0.0001)
        .noise(0.002, 0.128, 0.84, 243, 2350)
        .sweep(0.002, 0.142, 0.66, 214, 48)
        .noise(0.008, 0.23, 0.6, 80, 710)
        .metal(0.024, 0.27, 1870)
        .metal(0.064, 0.23, 1180)
        .noise(0.093, 0.48, 0.18, 380, 2450, 0.004)
        .metal(0.411, 0.064, 2960)
        .metal(0.513, 0.034, 2500)
    case 'mag':
      return new Clip(0.97)
        .metal(0, 0.21, 1250)
        .metal(0.159, 0.24, 850)
        .noise(0.22, 0.49, 0.13, 182, 1900, 0.062)
        .metal(0.61, 0.32, 1190)
        .noise(0.631, 0.18, 0.38, 72, 995)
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
    case 'rifle': {
      // Gas crack, recoil, bolt return, then a case hitting the tiles.
      const shot = new Clip(0.78)
        .noise(0, 0.048, 0.98, 950, 10500, 0.0001)
        .noise(0.001, 0.12, 0.93, 160, 1800)
        .noise(0.005, 0.28, 0.62, 48, 410, 0.002)
        .sweep(0.001, 0.135, 0.49, 154, 38, 0.002)
        .noise(0.004, 0.042, 0.56, 2000, 9800, 0.0004)
        .sweep(0.009, 0.174, 0.239, 99, 48, 0.002)
        .noise(0.018, 0.089, 0.34, 423, 5310, 0.001)
        .noise(0.025, 0.071, 0.32, 790, 6370, 0.002)
        .sweep(0.039, 0.17, 0.18, 124, 42, 0.003)
        .metal(0.033, 0.156, 1770)
        .metal(0.046, 0.22, 845)
        .noise(0.081, 0.36, 0.21, 112, 1010, 0.006)
        .noise(0.142, 0.43, 0.071, 480, 2380, 0.012)
        .metal(0.356, 0.07, 2910)
        .metal(0.45, 0.047, 2700)
        .metal(0.518, 0.025, 2570)
      // Soft saturation on the pressure transient before mixing in the room.
      for (let i = 0; i < shot.pcm.length; i++) shot.pcm[i] = Math.tanh(shot.pcm[i] * 1.38) * 0.91
      return shot
    }
    case 'click':
      return new Clip(0.18).metal(0, 0.23, 1230).metal(0.026, 0.12, 865)
    case 'reload':
      return new Clip(1.22)
        .metal(0.065, 0.28, 1220)
        .noise(0.15, 0.34, 0.14, 230, 4200, 0.05)
        .metal(0.24, 0.21, 770)
        .noise(0.57, 0.52, 0.095, 420, 2400, 0.13)
        .metal(0.917, 0.29, 580)
        .noise(0.936, 0.19, 0.33, 107, 850)
        .metal(0.989, 0.2, 1560)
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
      return new Clip(0.31)
        .metal(0, 0.55, 1640)
        .noise(0, 0.155, 0.47, 330, 1600)
        .noise(0.006, 0.146, 0.39, 2000, 8180)
        .sweep(0.011, 0.204, 0.114, 2576, 1520)
        .noise(0.023, 0.047, 0.34, 2620, 8930, 0.0004)
        .metal(0.041, 0.211, 2368)
        .sweep(0.015, 0.145, 0.26, 317, 75)
    case 'critical':
      return new Clip(0.405)
        .metal(0, 0.59, 2320)
        .noise(0.005, 0.116, 0.51, 1780, 8520)
        .noise(0.014, 0.071, 0.29, 3100, 9460, 0.0002)
        .metal(0.043, 0.33, 1862)
        .sweep(0.014, 0.143, 0.305, 425, 71)
        .noise(0, 0.173, 0.58, 390, 2100)
        .sweep(0.022, 0.3, 0.26, 2180, 2070)
        .sweep(0.023, 0.22, 0.118, 3510, 3390)
    case 'tube': {
      const glass = new Clip(1.72)
        .noise(0, 0.086, 0.63, 2200, 10700)
        .noise(0.012, 0.22, 0.34, 220, 2700)
        .sweep(0.012, 0.16, 0.14, 2370, 842)
      // The first crack travels directly. Loose glass lands on the platform later.
      for (let i = 0; i < 25; i++) {
        const t = i < 9 ? 0.016 + Math.random() * 0.11 : 0.78 + Math.random() * 0.64
        const hz = 1560 + Math.random() * 4080
        glass
          .sweep(t, 0.18, 0.057, hz, hz - 18)
          .sweep(t, 0.083, 0.029, hz * 1.384)
          .noise(t, 0.024, 0.066, 3600, 10900)
      }
      return glass
    }
    case 'clatter':
      return new Clip(0.59)
        .metal(0, 0.23, 702)
        .metal(0.039, 0.122, 1326)
        .noise(0.008, 0.29, 0.19, 69, 547)
        .sweep(0.023, 0.27, 0.12, 296, 273)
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
    case 'laser':
      return new Clip(0.52)
        .sweep(0, 0.207, 0.39, 1780, 74, 0.001, 0.038)
        .sweep(0.008, 0.231, 0.21, 1847, 63, 0.001, 0.012)
        .noise(0, 0.176, 0.67, 720, 6930)
        .noise(0.016, 0.34, 0.43, 86, 720)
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
    case 'ignition': {
      const clip = new Clip(2.35)
      for (let i = 0; i < 5; i++) {
        const t = i * 0.36
        clip.metal(t, 0.19, 740).sweep(t, 0.46, 0.28, 145, 490, 0.027).noise(t, 0.78, 0.57, 120, 3010, 0.042, 0.066)
      }
      return clip
    }
    case 'unfold': {
      const clip = new Clip(2.15).noise(0, 1.96, 0.46, 40, 510, 0.08, 0.91).sweep(0.23, 1.5, 0.19, 68, 207, 0.18, 0.55)
      for (const t of [0.08, 0.41, 0.76, 1.12, 1.52])
        clip
          .metal(t, 0.58, 380 + t * 143)
          .sweep(t, 0.21, 0.3, 218, 59)
          .noise(t, 0.47, 0.46, 1460, 4860, 0.04)
      return clip
    }
    case 'rupture': {
      const clip = new Clip(2.3).sweep(0, 0.69, 0.35, 1280, 98, 0.016).noise(0.06, 2.15, 0.91, 45, 152, 0.21, 0.49)
      for (let i = 0; i < 15; i++) clip.metal(0.23 + 0.118 * i, 0.26 - i * 0.012, 620 + random() * 460)
      return clip
    }
    case 'knock': {
      const shutter = new Clip(3.75)
      for (const t of [0.22, 0.43, 0.64, 1.16, 1.68, 2.2, 2.9, 3.11, 3.32]) {
        const length = t > 1 && t < 2.5 ? 0.36 : 0.14
        shutter.metal(t, 0.15, 670).noise(t, length, 0.45, 77, 1110, 0.002).sweep(t, length, 0.25, 173, 126)
      }
      return shutter
    }
    case 'boost':
      return new Clip(0.62)
        .metal(0, 0.18, 820)
        .sweep(0.007, 0.27, 0.37, 112, 46)
        .noise(0.005, 0.55, 0.46, 130, 2900, 0.014, 0.048)
        .sweep(0.036, 0.46, 0.085, 470, 1310, 0.028)
    case 'surge':
      return new Clip(1.8)
        .sweep(0, 1.26, 0.18, 80, 1200, 0.14, 0.85)
        .sweep(0.032, 1.22, 0.16, 95, 1240, 0.19, 0.81)
        .noise(0.6, 0.95, 0.44, 370, 4800, 0.539)
        .noise(1.21, 0.53, 0.73, 42, 420)
    case 'blast': {
      const boom = new Clip(1.82)
        .noise(0, 0.142, 1, 350, 7800)
        .noise(0.005, 0.52, 1.25, 75, 1600)
        .noise(0.036, 1.64, 0.98, 23, 246, 0.024)
        .sweep(0.011, 0.79, 0.66, 92, 26, 0.016)
        .noise(0.14, 1.2, 0.43, 38, 840, 0.028)
      for (let i = 0; i < 11; i++) boom.metal(0.151 + Math.random() * 0.89, 0.136 - i * 0.009, 1700 + random() * 1010)
      return boom
    }
    case 'bounce':
      return new Clip(0.28).noise(0, 0.16, 0.36, 74, 570).metal(0, 0.33, 1129)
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
    case 'train': {
      // Approaching wheels, overhead whine and paired axle joints.
      const train = new Clip(10.7)
      let rumble = 0,
        air = 0,
        phase = 0
      for (let i = 0; i < train.pcm.length; i++) {
        const t = i / rate
        const amplitude = Math.min(1, t / 3.6, (10.7 - t) / 4.6)
        const white = random()
        rumble += 0.041 * (white - rumble)
        air += 0.37 * (white - air)
        phase += (tau * (150 - 8.65 * t)) / rate
        train.pcm[i] = amplitude * (1.09 * rumble + 0.16 * air + 0.06 * white + 0.062 * Math.sin(phase))
      }
      train.sweep(5.97, 3.65, 0.018, 1260, 1040, 0.56, 0.79)
      for (let t = 1.48; t < 8.94; t += 0.526) {
        const level = 0.23 * Math.sin(((t - 1.43) / 7.61) * Math.PI)
        train.noise(t, 0.209, level, 81, 1290).noise(t + 0.112, 0.19, level, 134, 1165)
      }
      return train
    }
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

function ambience(context: AudioContext) {
  const buffer = context.createBuffer(2, rate * 6, rate)
  for (let ch = 0; ch < 2; ch++) {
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
      const at = Math.random() * 5.85
      const freq = 1750 + random() * 920
      rain
        .sweep(at, 0.087, 0.018 + random() * 0.011, freq, freq * 1.75, 0.001)
        .noise(at, 0.118, 0.041, 1100, 8630, 0.001)
    }
    for (let i = 0; i < pcm.length; i++) pcm[i] *= 0.42
  }
  return buffer
}

// Stereo reflections from the platform canopy and opposite wall, followed
// by a diffuse tail. A single convolution bus serves all positional cues.
function platform(context: AudioContext) {
  const impulse = context.createBuffer(2, context.sampleRate, context.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch)
    let smoothed = 0
    for (let i = Math.round(0.019 * context.sampleRate); i < data.length; i++) {
      smoothed += 0.51 * (random() - smoothed)
      data[i] = smoothed * 0.012 * Math.exp((-6.35 * i) / context.sampleRate)
    }
    for (const [seconds, gain] of [
      [0.015, 0.19],
      [0.041, -0.13],
      [0.107, 0.087],
      [0.18, 0.047],
    ]) {
      data[Math.round(context.sampleRate * (seconds + ch * 0.005))] += gain
    }
  }
  const room = context.createConvolver()
  room.normalize = false
  room.buffer = impulse
  return room
}

// Two slightly detuned duct motors modulate the air rush. The loudest
// nearby craft owns one continuous, spatialised loop, even in a full wave.
function rotorAudio(ctx: AudioContext, output: AudioNode) {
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
  const source = ctx.createBufferSource(),
    level = ctx.createGain(),
    pan = ctx.createStereoPanner?.()
  source.buffer = wind
  source.loop = true
  source.connect(level)
  if (pan) {
    level.connect(pan)
    pan.connect(output)
  } else level.connect(output)
  level.gain.value = 0
  source.start()
  let last = -1
  return {
    source,
    silence() {
      level.gain.setTargetAtTime(0, ctx.currentTime, 0.05)
      last = -1
    },
    update(m: Mission) {
      if (m.status !== 'playing') {
        this.silence()
        return
      }
      const now = ctx.currentTime
      if (now - last < 0.04) return
      last = now
      const p = m.player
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
        level.gain.setTargetAtTime(0, now, 0.13)
        return
      }
      const angle = Math.atan2(best.x - p.x, p.z - best.z) - m.yaw
      const occlusion = m.canSee(p, best) ? 1 : 0.29
      const speed = best.kind === 'heavy' ? 0.71 : best.role === 'interceptor' ? 1.32 : 1
      const engine = best.stun > 0 ? 0.34 : 1
      const volume = (engine * occlusion * 0.83 * (1 - range / 22)) / (1 + 0.16 * range)
      pan?.pan.setTargetAtTime(Math.sin(angle) * 0.86, now, 0.065)
      level.gain.setTargetAtTime(volume, now, 0.083)
      source.playbackRate.setTargetAtTime(
        speed * (0.56 + 0.44 * engine + 0.19 * best.charge + 0.036 * Math.sin(m.time * 2.9)),
        now,
        0.07,
      )
    },
  }
}

function mixer(context: AudioContext) {
  const output = context.createGain()
  const limiter = context.createDynamicsCompressor()
  limiter.threshold.value = -10
  limiter.knee.value = 8
  limiter.ratio.value = 9
  limiter.attack.value = 0.003
  limiter.release.value = 0.148
  const room = platform(context)
  room.connect(limiter)
  limiter.connect(output)
  output.connect(context.destination)
  const rain = context.createBufferSource()
  rain.buffer = ambience(context)
  rain.loop = true
  const weather = context.createGain()
  rain.connect(weather)
  weather.connect(limiter)
  rain.start()
  return { output, limiter, rain, room, weather, rotors: rotorAudio(context, limiter) }
}

export class Soundscape {
  private context?: AudioContext
  private mix?: ReturnType<typeof mixer>
  private muted = false
  private left = false
  private readonly samples = new Map<Sound, AudioBuffer>()

  start(indoors = false) {
    if (typeof window === 'undefined') return
    if (!this.context) {
      const Audio =
        window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Audio) return
      try {
        this.context = new Audio({ latencyHint: 'interactive' })
        this.mix = mixer(this.context)
        this.mix.output.gain.value = this.muted ? 0 : volume
      } catch {
        // A blocked or unavailable sound device must not prevent play.
        this.dispose()
        return
      }
    }
    this.mix?.rotors.silence()
    if (this.mix) this.mix.weather.gain.value = indoors ? 0 : 1
    void this.context.resume().catch(() => {})
  }

  flight(m: Mission) {
    if (!this.muted && m.chapter === 1 && !m.range) this.mix?.rotors.update(m)
  }

  mute(muted: boolean) {
    if (muted) this.mix?.rotors.silence()
    this.muted = muted
    if (this.context && this.mix) {
      this.mix.output.gain.setTargetAtTime(muted ? 0 : volume, this.context.currentTime, 0.009)
    }
  }

  pause() {
    if (this.context) void this.context.suspend().catch(() => {})
  }

  play(name: Sound, pan = 0, distance = 0, suppressed = false) {
    const ctx = this.context,
      mix = this.mix
    if (!ctx || !mix || this.muted || ctx.state === 'closed') return
    let clip = this.samples.get(name)
    if (!clip) {
      const data = effect(name).pcm
      if (name === 'blast' || name === 'pistol' || name === 'laser' || name === 'kill' || name === 'blackout') {
        for (let i = 0; i < data.length; i++) data[i] = Math.tanh(data[i])
      }
      clip = ctx.createBuffer(1, data.length, rate)
      clip.getChannelData(0).set(data)
      this.samples.set(name, clip)
    }
    if (name === 'step') {
      this.left = !this.left
      pan = this.left ? -0.14 : 0.14
    }
    const source = ctx.createBufferSource()
    source.buffer = clip
    source.playbackRate.value = 1 + random() * (name === 'step' ? 0.107 : name === 'train' ? 0 : 0.032)
    if (name === 'impact' || name === 'critical' || name === 'clatter' || name === 'ricochet') {
      // The fracture transient carries through the rifle report, with
      // enough variation that successive hits do not phase together.
      source.playbackRate.value += random() * 0.069
    }
    const level = ctx.createGain()
    level.gain.value = (suppressed ? 0.54 : 1) / Math.sqrt(1 + (distance / 13) ** 2)
    const filter = suppressed ? ctx.createBiquadFilter() : null
    if (filter) {
      filter.type = 'lowpass'
      filter.frequency.value = name === 'pistol' ? 1530 : 1240
      filter.Q.value = 0.64
      source.connect(filter)
      filter.connect(level)
    } else source.connect(level)
    const stereo = ctx.createStereoPanner?.()
    if (stereo) {
      stereo.pan.value = Math.max(-1, Math.min(1, pan))
      level.connect(stereo)
    }
    const spatial = stereo ?? level
    spatial.connect(mix.limiter)
    spatial.connect(mix.room)
    source.onended = () => {
      source.disconnect()
      filter?.disconnect()
      level.disconnect()
      stereo?.disconnect()
    }
    source.start(ctx.currentTime + Math.min(0.11, distance / 343))
  }

  dispose() {
    this.mix?.rain.stop()
    this.mix?.rotors.source.stop()
    if (this.context) void this.context.close().catch(() => {})
    this.samples.clear()
    this.mix = undefined
    this.context = undefined
  }
}
