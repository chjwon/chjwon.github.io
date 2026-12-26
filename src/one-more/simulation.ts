// The simulation clock is in seconds. Interaction times are independent of how
// densely we sample positions, so slow frames and fast-forward cannot skip a grip.
export const duration = 300
export type Pose = { x: number; z: number; yaw: number; pitch: number }
export type Room = 1 | 2 | 3 | 4 | 5

type Frame = Pose & { t: number }

// Rightmost frame at or before t. Only position and gaze are interpolated.
function frameAt(frames: Frame[], t: number): Pose {
  let i = 0
  let next = frames.length
  while (i + 1 < next) {
    const mid = (i + next) >> 1
    if (frames[mid].t <= t) i = mid
    else next = mid
  }
  const a = frames[i]
  const b = frames[i + 1]
  if (!b) return a
  const u = Math.max(0, (t - a.t) / (b.t - a.t))
  const angle = b.yaw - a.yaw
  return {
    x: a.x + (b.x - a.x) * u,
    z: a.z + (b.z - a.z) * u,
    yaw: a.yaw + Math.atan2(Math.sin(angle), Math.cos(angle)) * u,
    pitch: a.pitch + (b.pitch - a.pitch) * u,
  }
}

function sample(frames: Frame[], t: number, p: Pose, force = false) {
  const prev = frames[frames.length - 1]
  if (prev && !force && t - prev.t < 1 / 15) return
  // Keep both endpoints of a pause. Linear interpolation then stays put
  // during long waits without filling the checkpoint with repeated coordinates.
  const same = (f: Frame) => f.x === p.x && f.z === p.z && f.yaw === p.yaw && f.pitch === p.pitch
  if (frames.length >= 2 && same(prev) && same(frames[frames.length - 2])) {
    prev.t = t
    return
  }
  const frame = { t, x: p.x, z: p.z, yaw: p.yaw, pitch: p.pitch }
  if (prev && prev.t === t) frames[frames.length - 1] = frame
  else frames.push(frame)
}

export type Slot = 'A' | 'B'
export type Ending = 'exit' | 'swap' | 'stop'
export type Device =
  | 'button' | 'exit' | 'lever' | 'receiver' | 'air' | 'lock' | 'wheel'
  | 'ejectA' | 'ejectB' | 'call' | 'document' | 'window' | 'aisle' | 'prepare' | 'swap' | 'stop'
type Phase = 'idle' | 'armed' | 'windowOut' | 'call' | 'answer' | 'ready'
type Grip = { t: number; held: Device | null }
type Tape = { frames: Frame[]; grips: Grip[] }
type Deck = Record<Slot, Tape | null>
const slots = ['A', 'B'] as const
const contacts: Record<Room, Device[]> = {
  1: ['button'],
  2: ['lever'],
  3: ['air', 'lock', 'wheel'],
  4: [],
  5: ['window', 'aisle', 'prepare', 'swap', 'stop'],
}
const seconds = { wheel: 4, prepare: 3, stop: 3, swap: 3 }
const calls = [2, 1, 3]
const eps = 1e-7

function nextGrip(grips: Grip[], t: number) {
  let i = 0
  let hi = grips.length
  while (i < hi) {
    const mid = (hi + i) >> 1
    if (grips[mid].t <= t + eps) i = mid + 1
    else hi = mid
  }
  return i
}

function validTape(value: unknown, room: Room): value is Tape {
  if (typeof value !== 'object' || !value) return false
  const { frames, grips } = value as Tape
  const ordered = (list: { t: number }[], i: number) => {
    const { t } = list[i]
    return Number.isFinite(t) && t >= 0 && t <= duration && (!i || t > list[i - 1].t)
  }
  return Array.isArray(frames) && Array.isArray(grips) && frames.length > 0 &&
    frames.length <= 30000 && grips.length <= 20000 &&
    frames.every((f, i) => f && ordered(frames, i) &&
      [f.x, f.z, f.yaw, f.pitch].every(v => Number.isFinite(v) && Math.abs(v) < 1e5)) &&
    grips.every((g, i) => g && ordered(grips, i) && (g.held === null || contacts[room].includes(g.held)))
}

export class Simulation {
  time = 0
  held: Device | null = null
  progress = 0
  ending: Ending | null = null
  assist = false
  revision = 0
  message = ''
  firstCall = 2
  reply = 0
  index = 0
  locked = false
  pressureHint = ''
  responded = false
  jogTime = 0
  phase: Phase = 'idle'

  private deck: Deck = { A: null, B: null }
  private ejected = new Set<Slot>()
  private recording: Tape = { frames: [], grips: [] }
  private pose: Pose = { x: 0, z: 0, pitch: 0, yaw: 0 }
  private airStart = -1
  private previousPull: Grip | 'live' | null = null
  private opened = false

  constructor(public room: Room = 1) {}

  get signal() {
    if (this.room === 2) return calls[this.index] ?? 0
    return this.phase === 'answer' ? this.firstCall : 0
  }

  get powered() { return this.room === 2 && !this.opened && this.holding('lever') }
  get airTime() { return this.airStart < 0 ? -1 : this.time - this.airStart }
  get inBand() { return this.locked || (this.airTime + eps >= 8 && (this.assist || this.airTime + eps < 16)) }

  private get finalCall() {
    return this.phase === 'call' || this.phase === 'answer' || this.phase === 'ready'
  }

  get doorOpen() {
    if (this.room === 1) return this.holding('button')
    if (this.room === 5) return !this.finalCall
    return this.opened
  }

  get canRewind() {
    return !this.opened && this.room !== 4 && !this.finalCall && !this.ending
  }

  get expired() { return this.canRewind && this.time >= duration }
  get count() { return Number(this.inserted('A')) + Number(this.inserted('B')) }
  get occupants() { return this.count + (this.room >= 4 || (this.room === 3 && this.opened) ? 2 : 1) }
  has(slot: Slot) { return !!this.deck[slot] }
  inserted(slot: Slot) { return this.has(slot) && !this.ejected.has(slot) }
  recorded(slot: Slot) {
    const grips = this.deck[slot]?.grips
    return grips?.[grips.length - 1]?.held ?? null
  }

  private get playhead() { return this.room === 4 ? this.jogTime : this.time }
  next(slot: Slot) {
    const grips = this.deck[slot]?.grips
    if (!grips || !this.inserted(slot)) return null
    return grips[nextGrip(grips, this.playhead)]?.t ?? null
  }

  private contact(slot: Slot) {
    const grips = this.deck[slot]?.grips
    if (!grips || !this.inserted(slot)) return null
    return grips[nextGrip(grips, this.playhead) - 1] ?? null
  }

  private grip(slot: Slot) {
    return this.contact(slot)?.held ?? null
  }

  echo(slot: Slot) {
    const tape = this.deck[slot]
    if (!tape || !this.inserted(slot)) return null
    return { ...frameAt(tape.frames, this.playhead), held: this.grip(slot) }
  }

  holding(id: Device) {
    return this.held === id || this.grip('A') === id || this.grip('B') === id
  }

  private get skipTo() {
    if (!this.canRewind || this.held) return this.time
    let target = Math.min(this.next('A') ?? Infinity, this.next('B') ?? Infinity) - 1
    if (this.airTime >= 0 && this.airTime < 8) target = Math.min(target, this.airStart + 8)
    if (!Number.isFinite(target) || target <= this.time + eps || target >= duration) return this.time
    return target
  }

  get canSkip() { return this.skipTo > this.time }
  skip() {
    if (!this.canSkip) return false
    sample(this.recording.frames, this.time, this.pose, true)
    this.step(this.skipTo - this.time, this.pose)
    sample(this.recording.frames, this.time, this.pose, true)
    return true
  }

  jog(t: number) {
    if (this.room === 4 && Number.isFinite(t)) this.jogTime = Math.min(this.time, Math.max(0, t))
  }

  private setHand(held: Device | null) {
    this.held = held
    this.progress = 0
    if (!this.canRewind) return
    sample(this.recording.frames, this.time, this.pose, true)
    const grips = this.recording.grips
    const prev = grips[grips.length - 1]
    if (prev?.t === this.time) prev.held = held
    else grips.push({ t: this.time, held })
  }

  release() {
    if (!this.held) return
    this.setHand(null)
    this.updateContacts()
  }

  private fail(message: string) {
    this.message = message
    return false
  }

  // Only a fresh pull while in the band engages the lock. Holding it too early
  // cannot silently turn into a valid pull eight seconds later.
  private updateContacts() {
    if (this.room === 3 && !this.opened) {
      const air = this.holding('air')
      // Use the event identity, not just the pressed state. A release and
      // re-pull can land on the same frame, and replay must still re-arm it.
      const a = this.contact('A'), b = this.contact('B')
      const lock = this.held === 'lock' ? 'live' : a?.held === 'lock' ? a : b?.held === 'lock' ? b : null
      if (!air) this.airStart = -1
      else if (this.airStart < 0) this.airStart = this.time
      if (!air || !lock) this.locked = false
      if (!lock) this.pressureHint = ''
      if (lock && lock !== this.previousPull) {
        this.locked = this.inBand
        if (this.locked) this.pressureHint = '압력 고정 완료'
        else if (!air) this.pressureHint = '급기 전입니다. 급기 후 흰 띠에서 다시 당기세요.'
        else if (this.airTime < 8) this.pressureHint = Math.ceil(8 - this.airTime) + '초 빠름 · 다시 당기세요.'
        else this.pressureHint = Math.max(1, Math.ceil(this.airTime - 16)) + '초 늦음 · 다시 기록하세요.'
      }
      if (!air && this.previousPull && lock) this.pressureHint = '급기 없음 · 고정 레버를 놓으세요.'
      this.previousPull = lock
      if (!this.locked && this.held === 'wheel') {
        this.setHand(null)
        this.message = '압력이 풀렸습니다. 두 기록이 손잡이를 계속 잡아야 합니다.'
      }
    }
    if (this.room === 5) {
      const both = this.holding('window') && this.holding('aisle')
      if (this.held === 'prepare' && !both) this.setHand(null)
      if ((this.phase === 'armed' && !both) || (this.phase === 'windowOut' && !this.holding('aisle'))) {
        this.phase = 'idle'
        this.message = '접촉이 끊어졌습니다. 기록을 다시 재생하세요.'
      }
    }
  }

  private eject(slot: Slot) {
    if (!this.has(slot)) return this.fail('데크가 비어 있습니다.')
    if (this.room === 3 && this.opened) return this.fail('관찰실 데크에서 기록을 분리하세요.')
    if (this.finalCall || this.responded) return this.fail('점검이 끝났습니다.')
    if (!this.inserted(slot)) {
      if (this.room !== 4) return this.rewind('discard')
      this.ejected.delete(slot)
    } else {
      const hand = this.grip(slot)
      this.ejected.add(slot)
      if (this.phase === 'armed') {
        if (hand === 'window') {
          this.phase = 'windowOut'
          this.message = '창가 해제 · 통로를 분리하세요.'
        } else {
          this.phase = 'idle'
          this.message = '순서 오류 · 테이프를 다시 끼우고 창가부터 분리하세요.'
        }
      } else if (this.phase === 'windowOut' && hand === 'aisle') {
        this.phase = 'call'
        this.message = '재실 2명 · 상대를 호출하세요.'
      }
    }
    this.updateContacts()
    this.revision++
    return true
  }

  interact(id: Device) {
    this.message = ''
    if (this.ending || this.expired) return false
    if (this.held) {
      if (this.held !== id) return this.fail('먼저 손을 놓으세요.')
      this.release()
      return true
    }
    if (id === 'exit') {
      if (!this.doorOpen) return this.fail('문이 잠겨 있습니다.')
      if (this.room === 5) this.finish('exit')
      else this.advance()
      return true
    }
    if (id === 'ejectA' || id === 'ejectB') return this.eject(id === 'ejectA' ? 'A' : 'B')
    if (id === 'call') {
      if (this.room === 1 || this.phase === 'call' || this.phase === 'answer') return true
      if (this.room === 4) return this.count === 0 || this.fail('두 기록을 먼저 꺼내세요.')
      return this.fail('호출기가 연결되지 않았습니다.')
    }
    if (id === 'receiver') return this.powered || this.fail('수신기 전원이 꺼져 있습니다.')
    if (id === 'document') {
      if (!this.responded) return this.fail('차폐판이 닫혀 있습니다. 호출기로 신호를 보내세요.')
      this.opened = true
      this.revision++
      return true
    }
    if (!contacts[this.room].includes(id) || this.opened) return false
    if (this.finalCall && id !== 'stop') return this.fail('비상 정지 절차를 진행하세요.')
    if (id === 'wheel' && !this.locked) return this.fail('압력을 먼저 고정하세요.')
    if (id === 'prepare' && (this.phase !== 'idle' || !this.holding('window') || !this.holding('aisle')))
      return this.fail('창가와 통로 양쪽 접점을 연결하세요.')
    if (id === 'stop' && this.phase !== 'ready') return this.fail('상호 호출이 필요합니다.')
    if ((id === 'window' || id === 'aisle') && this.phase !== 'idle')
      return this.fail('데크에서 테이프를 순서대로 꺼내세요.')
    this.setHand(id)
    this.updateContacts()
    return true
  }

  send(n: number) {
    this.reply = 0
    this.message = ''
    if (this.held || this.ending || this.expired || !Number.isInteger(n) || n < 1 || n > 4) return false
    if (this.room === 2 || this.phase === 'answer') {
      if (this.room === 2 && !this.powered) return this.fail('수신기 전원이 꺼져 있습니다.')
      if (n !== this.signal + 1) return this.fail('응답 불일치 · 같은 신호를 다시 듣고 답하세요.')
      if (this.phase === 'answer') this.phase = 'ready'
      else if (++this.index === calls.length) {
        this.opened = true
        this.reply = this.firstCall + 1
      }
    } else {
      if (n > 3) return this.fail('호출은 1~3회만 가능합니다.')
      if (!this.interact('call')) return false
      if (this.room === 1) this.firstCall = n
      if (this.room === 4) this.responded = true
      if (this.room === 5) this.phase = 'answer'
      this.reply = n + 1
    }
    this.revision++
    return true
  }

  private finish(ending: Ending) {
    this.held = null
    this.ending = ending
    this.revision++
  }

  private advance() {
    const next = new Simulation((this.room + 1) as Room)
    next.firstCall = this.firstCall
    next.assist = this.assist
    next.revision = this.revision + 1
    // The inspection console is wired to the previous room, not a new pair of tapes.
    if (this.room === 3) {
      next.deck = this.deck
      next.time = this.time
      next.jogTime = this.time
    }
    Object.assign(this, next)
  }

  rewind(slot: Slot | 'discard') {
    if (!this.canRewind) return false
    if (slot !== 'discard') {
      sample(this.recording.frames, this.time, this.pose, true)
      this.deck[slot] = this.recording
    }
    this.pose = this.recording.frames[0] ?? this.pose
    this.recording = { frames: [], grips: [] }
    this.ejected.clear()
    this.time = 0
    this.message = ''
    this.phase = 'idle'
    this.held = null
    this.progress = 0
    this.reply = 0
    this.airStart = -1
    this.previousPull = null
    this.locked = false
    this.pressureHint = ''
    this.updateContacts()
    this.revision++
    return true
  }

  // Advance to the next discrete transition, including both tapes' simultaneous
  // changes, before evaluating pressure and the continuity of a timed action.
  step(dt: number, pose: Pose) {
    this.pose = { x: pose.x, z: pose.z, yaw: pose.yaw, pitch: pose.pitch }
    if (this.ending || this.expired || !Number.isFinite(dt) || dt < 0) return
    if (this.held === 'stop') {
      // The room clock stopped at the second ejection. The final gesture uses
      // real play time so pausing the game still pauses this gesture.
      this.progress = Math.min(1, this.progress + dt / seconds.stop)
      if (this.progress + eps >= 1) this.finish('stop')
      return
    }
    if (!this.canRewind) return
    if (!this.recording.frames.length) sample(this.recording.frames, this.time, this.pose)
    const end = this.time + dt >= duration - eps ? duration : this.time + dt
    while (this.time < end) {
      const hand = this.held
      const timed = hand === 'wheel' || hand === 'prepare' || hand === 'swap' ? hand : null
      const finish = timed ? this.time + seconds[timed] * (1 - this.progress) : Infinity
      const t = Math.min(end, finish, this.next('A') ?? end, this.next('B') ?? end)
      if (timed) this.progress += (t - this.time) / seconds[timed]
      this.time = t
      if (timed && finish <= t + eps) {
        this.setHand(null)
        if (timed === 'swap') {
          this.finish('swap')
          return
        }
        if (timed === 'wheel') {
          this.opened = true
          this.revision++
          return
        }
        this.phase = 'armed'
        this.revision++
      }
      this.updateContacts()
    }
    sample(this.recording.frames, this.time, this.pose)
  }

  // Store committed tapes and completed checks only. Loading restarts an active
  // trial at zero. The sealed bulkhead and the inspection deck keep the exact
  // frame on which the fourth occupant was detected.
  snapshot(): string {
    if (this.ending) {
      const replay = new Simulation(5)
      replay.firstCall = this.firstCall
      replay.assist = this.assist
      return replay.snapshot()
    }
    return JSON.stringify({
      version: 1, room: this.room, firstCall: this.firstCall, assist: this.assist,
      deck: this.deck, ejected: [...this.ejected], index: this.index, opened: this.opened,
      phase: this.phase, responded: this.responded, time: this.time, jogTime: this.jogTime,
      airStart: this.airStart,
    })
  }

  static restore(text: string | null) {
    if (!text || text.length > 8_000_000) return null
    try {
      const data = JSON.parse(text)
      if (data?.version !== 1 || ![1, 2, 3, 4, 5].includes(data.room) ||
        ![1, 2, 3].includes(data.firstCall) || !Array.isArray(data.ejected) ||
        !Number.isFinite(data.time) || data.time < 0 || data.time > duration) return null
      const sim = new Simulation(data.room)
      sim.assist = data.assist === true
      sim.firstCall = data.firstCall
      for (const slot of slots) {
        const tape = data.deck[slot]
        if (tape !== null && !validTape(tape, sim.room === 4 ? 3 : sim.room)) return null
        sim.deck[slot] = tape
        if (tape && data.ejected.includes(slot)) sim.ejected.add(slot)
      }
      if (sim.room === 2) {
        if (![0, 1, 2, 3].includes(data.index)) return null
        sim.index = data.index
        sim.opened = sim.index === calls.length
      } else if (sim.room === 3 && data.opened) {
        if (sim.count !== 2 || !Number.isFinite(data.airStart)) return null
        sim.opened = true
        sim.locked = true
        sim.airStart = data.airStart
      } else if (sim.room === 4) {
        sim.jogTime = sim.time = data.time
        sim.jog(data.jogTime)
        sim.responded = sim.count === 0 && data.responded === true
        sim.opened = sim.responded && data.opened === true
      } else if (sim.room === 5) {
        if (!['idle', 'armed', 'windowOut', 'call', 'answer', 'ready'].includes(data.phase)) return null
        sim.phase = data.phase
        if (sim.finalCall && sim.count !== 0) return null
      }
      if (sim.opened || sim.phase !== 'idle') sim.time = data.time
      sim.updateContacts()
      return sim
    } catch {
      return null
    }
  }
}
