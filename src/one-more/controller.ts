import { Reel, type Sequence } from './film'
import { Simulation, type Slot, type Pose } from './simulation'
import type { Focus, Point } from './rooms'
import { LabAudio } from './audio'
import type { Quality, Stage } from './stage'
import { deviceName } from './brief'

export const saveKey = 'one-more:trial:1'
export const configKey = 'one-more:settings'
export type Options = {
  volume: number
  quality: Quality
  steady: boolean
  assist: boolean
  guide: boolean
  sensitivity: number
}
export const defaults: Options = {
  volume: 0.62,
  quality: 'auto',
  steady: false,
  assist: false,
  guide: true,
  sensitivity: 1,
}
export type Layer =
  | 'play'
  | 'pause'
  | 'notes'
  | 'rewind'
  | 'deck'
  | 'signal'
  | 'file'
  | 'film'
  | 'archive'
  | 'final'
  | 'confirm'
  | 'options'
  | 'intro'
  | 'guide'
type Marker = { id: Focus; x: number; y: number; d: number; aim: number }
const sq = (n: number) => n * n
const difference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
export class Controller {
  layer: Layer = 'play'
  sticks = { x: 0, z: 0 }
  private keys = new Set<string>()
  private drag: { pointer: number; x: number; y: number } | null = null
  private auto: Point | null = null
  private turns: { x: number; z: number }[] = []
  private blocked = 0
  private clock = 0
  private lastFrame = 0
  private lastUpdate = 0
  private frame = 0
  private closed = false
  private saved = -1
  private knockTimer = 0
  private lastFocus = 0
  private lastClick = 0
  private warned = 31
  private lastRoom = 0
  private listening = false
  private heardWall = false
  private automaticReply = -1
  markers: Marker[] = []
  focus: Focus | null = null
  toast = ''
  until = 0
  flash = 0
  reel: Reel | null = null
  private reelWorld?: Simulation
  private bookmark?: Pose
  private firstFrame = true
  private archiveReturn: 'intro' | 'pause' = 'pause'
  knocks = 0
  answer = ''
  error = ''
  confirmation: Focus | null = null
  overwrite: Slot | null = null
  progressSaved = true
  pulse = 0
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly stage: Stage,
    public sim: Simulation,
    public options: Options,
    private notify: () => void,
    resume = false,
    readonly audio = new LabAudio(),
  ) {
    this.audio.volume = options.volume
    this.sim.assist = options.assist
    this.lastRoom = sim.room
    this.layer = sim.room === 4 && sim.doorOpen ? 'file' : 'intro'
    this.audio.unlock()
    this.bind()
    if (!resume) this.project(sim.room)
    this.save()
    this.frame = requestAnimationFrame(this.tick)
  }
  private bind() {
    window.addEventListener('keydown', this.down)
    window.addEventListener('keyup', this.up)
    window.addEventListener('blur', this.blur)
    document.addEventListener('visibilitychange', this.visibility)
    this.canvas.addEventListener('pointerdown', this.startLook)
    this.canvas.addEventListener('pointermove', this.look)
    this.canvas.addEventListener('pointerup', this.endLook)
    this.canvas.addEventListener('pointercancel', this.endLook)
  }
  dispose() {
    this.closed = true
    cancelAnimationFrame(this.frame)
    window.clearTimeout(this.knockTimer)
    window.removeEventListener('keydown', this.down)
    window.removeEventListener('keyup', this.up)
    window.removeEventListener('blur', this.blur)
    document.removeEventListener('visibilitychange', this.visibility)
    this.canvas.removeEventListener('pointerdown', this.startLook)
    this.canvas.removeEventListener('pointermove', this.look)
    this.canvas.removeEventListener('pointerup', this.endLook)
    this.canvas.removeEventListener('pointercancel', this.endLook)
    this.stage.dispose()
    this.audio.dispose()
  }
  private save() {
    if (this.saved === this.sim.revision) return
    this.saved = this.sim.revision
    try {
      localStorage.setItem(saveKey, this.sim.snapshot())
      this.progressSaved = true
    } catch {
      this.progressSaved = false
    }
  }
  configure(value: Options) {
    this.options = value
    this.audio.volume = value.volume
    this.sim.assist = value.assist
  }
  private visibility = () => {
    if (document.hidden) this.blur()
    this.audio.pause(
      document.hidden || !!this.reel?.paused || ['pause', 'options', 'archive'].includes(this.layer),
    )
  }
  private blur = () => {
    this.clearMove()
    if (this.layer === 'play') this.show('pause')
    else if (this.reel && !this.reel.paused) this.pauseFilm()
  }
  private startLook = (e: PointerEvent) => {
    if (this.layer !== 'play' || this.drag) return
    this.canvas.setPointerCapture(e.pointerId)
    this.drag = { pointer: e.pointerId, x: e.clientX, y: e.clientY }
    this.audio.unlock()
    this.auto = null
    this.lastClick = performance.now()
  }
  private look = (e: PointerEvent) => {
    if (this.layer !== 'play' || e.pointerId !== this.drag?.pointer) return
    const f = this.options.sensitivity * (e.pointerType === 'mouse' ? 0.0038 : 0.006)
    const p = this.stage.pose
    p.yaw -= (e.clientX - this.drag.x) * f
    p.pitch = Math.max(-1.25, Math.min(1.19, p.pitch - (e.clientY - this.drag.y) * f))
    if (Math.abs(e.clientX - this.drag.x) + Math.abs(e.clientY - this.drag.y) > 1) this.lastClick = 0
    this.drag.x = e.clientX
    this.drag.y = e.clientY
  }
  private endLook = (e: PointerEvent) => {
    if (e.pointerId !== this.drag?.pointer) return
    this.drag = null
    if (e.type === 'pointerup' && performance.now() - this.lastClick < 240) {
      const x = e.clientX / this.canvas.clientWidth,
        y = e.clientY / this.canvas.clientHeight
      const target = this.markers.find(
        (m) => sq((m.x - x) * this.canvas.clientWidth) + sq((m.y - y) * this.canvas.clientHeight) < 54 ** 2,
      )
      if (target) this.use(target.id)
      else if (this.sim.held) this.use(this.sim.held)
    }
  }
  private up = (e: KeyboardEvent) => {
    this.keys.delete(e.code)
  }
  private down = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return
    if (
      (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) &&
      e.code !== 'Escape'
    )
      return
    if (this.reel) {
      if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return
      if (['Space', 'Enter', 'ArrowRight', 'Escape', 'KeyP'].includes(e.code)) e.preventDefault()
      if (e.code === 'Escape') this.endFilm()
      else if (e.code === 'Space' || e.code === 'KeyP') this.pauseFilm()
      else if (e.code === 'Enter' || e.code === 'ArrowRight') this.nextShot()
      return
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault()
      this.back()
      return
    }
    if (e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return
    if (this.layer === 'play') {
      if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code))
        e.preventDefault()
      this.keys.add(e.code)
      if (e.code === 'KeyE' || e.code === 'Space') this.use()
      if (e.code === 'KeyR') this.rewindMenu()
      if (e.code === 'KeyF') this.skip()
      if (e.code === 'KeyH' || e.code === 'Tab') this.show('notes')
      if (e.code === 'KeyC') this.center()
    } else if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault()
      if (this.layer === 'intro' || this.layer === 'file') this.next()
      else if (this.layer === 'signal') this.send()
    } else if (this.layer === 'rewind') {
      if (e.code === 'KeyA') this.rewind('A')
      if (e.code === 'KeyB') this.rewind('B')
    }
  }
  show(layer: Layer) {
    this.clearMove()
    this.layer = layer
    this.audio.pause(layer === 'pause' || layer === 'options' || layer === 'archive')
    this.overwrite = null
    this.answer = ''
    this.error = ''
    this.knocks = 0
    this.save()
    this.notify()
  }
  archive() {
    this.archiveReturn = this.layer === 'intro' ? 'intro' : 'pause'
    this.show('archive')
  }
  project(scene: Sequence) {
    if (this.layer === 'archive') {
      this.bookmark = { ...this.stage.pose }
      this.reelWorld = new Simulation(typeof scene === 'number' ? scene : 4)
      this.reelWorld.firstCall = this.sim.firstCall
    }
    this.reel = new Reel(scene, this.sim.firstCall)
    this.prepareShot(this.reel)
    this.show('film')
  }
  private prepareShot(reel: Reel) {
    this.firstFrame = true
    this.audio.cut(reel.shot, reel.shots[reel.index + 1])
  }
  pauseFilm() {
    if (!this.reel) return
    this.reel.paused = !this.reel.paused
    this.audio.pause(this.reel.paused)
    this.notify()
  }
  nextShot() {
    if (!this.reel) return
    if (!this.reel.advance()) return this.endFilm()
    this.prepareShot(this.reel)
    this.notify()
  }
  endFilm() {
    if (!this.reel) return
    const { scene } = this.reel
    this.reel = null
    this.audio.cut()
    if (this.bookmark) {
      this.stage.reset(this.sim.room)
      Object.assign(this.stage.pose, this.bookmark)
      this.bookmark = undefined
      this.reelWorld = undefined
      return this.show('archive')
    }
    if (scene === 'intercom') {
      this.sim.interact('exit')
      return this.changeRoom()
    }
    this.show(this.sim.ending ? 'final' : 'intro')
  }
  private screen(dt: number) {
    const reel = this.reel!
    const world = this.reelWorld || this.sim
    const before = reel.elapsed
    // Show the first frame before starting playback. Compiling a new room's
    // shaders can take longer than the lead-in on a slower device.
    if (!reel.paused && !this.firstFrame) {
      reel.elapsed = this.audio.shotElapsed(reel.shot, this.sim.firstCall, before, dt)
      if (reel.elapsed >= reel.shot.seconds) {
        this.nextShot()
        return
      }
      if (Math.floor(12 * before) !== Math.floor(12 * reel.elapsed)) this.notify()
      this.audio.update(world, this.stage.pose, 0)
    }
    const step = Math.min(0.3, reel.elapsed - before)
    this.stage.draw(world, step, 0, this.options.quality, this.options.steady, reel.frame)
    this.firstFrame = false
  }
  back() {
    if (this.layer === 'archive') return this.show(this.archiveReturn)
    if (this.layer === 'play') return this.show('pause')
    if (this.layer === 'intro' || this.layer === 'file') return this.next()
    if (this.layer === 'final' || (this.layer === 'rewind' && this.sim.expired)) return
    this.show(this.layer === 'options' || this.layer === 'guide' ? 'pause' : 'play')
  }
  next() {
    this.audio.unlock()
    this.audio.cue('click')
    if (this.layer === 'intro') {
      this.show('play')
      if (this.sim.room === 1 && !this.sim.count) this.say('인계실까지 가려면 먼저 철문을 열어야 한다.', 3.8)
      if (this.sim.room === 5 && this.sim.phase === 'idle')
        this.say('“은서가 기다리니까. 난 조금 더 서 있어도 돼.”', 5)
    } else if (this.layer === 'file') {
      this.sim.interact('document')
      this.stage.reset(4)
      this.project('intercom')
    }
  }
  private clearMove() {
    this.keys.clear()
    this.drag = null
    this.auto = null
    this.sticks = { x: 0, z: 0 }
    this.blocked = 0
  }
  private changeRoom(replay = false) {
    this.automaticReply = -1
    this.stage.reset(this.sim.room)
    this.lastRoom = this.sim.room
    this.markers = []
    this.focus = null
    this.toast = ''
    this.warned = 31
    if (replay) this.show('intro')
    else this.project(this.sim.room)
  }
  private say(text: string, seconds = 3) {
    this.toast = text
    this.until = this.clock + seconds
    this.notify()
  }
  private replay() {
    this.stage.reset(this.sim.room)
    this.sim.step(0, this.stage.pose)
    this.warned = 31
    this.flash++
    this.audio.cue('rewind')
    this.show('play')
  }
  rewindMenu() {
    if (this.sim.canRewind) this.show('rewind')
    else if (this.sim.room >= 4) this.show('deck')
  }
  rewind(slot: Slot | 'discard') {
    if (slot !== 'discard' && this.sim.has(slot) && this.overwrite !== slot) {
      this.overwrite = slot
      this.notify()
      return
    }
    if (this.sim.rewind(slot)) {
      this.replay()
      this.say(slot === 'discard' ? '두 기록을 유지하고 처음으로 돌아왔습니다.' : '기록 ' + slot + ' 재생 중')
    }
  }
  skip() {
    if (this.sim.skip()) {
      this.audio.cue('click')
      this.say('다음 동작까지 감았습니다.', 1.25)
    }
  }
  eject(slot: Slot) {
    const active = this.sim.inserted(slot)
    if (this.sim.interact(slot === 'A' ? 'ejectA' : 'ejectB')) {
      this.audio.cue('eject')
      if (!active && this.sim.room === 5) return this.replay()
      if (this.sim.count === 0) {
        this.show('play')
        this.say('재생  0      /      재실  2', 3)
        if (this.sim.room === 4) this.audio.cue('cough')
        return
      }
      this.save()
    } else this.audio.cue('error')
    this.error = this.sim.message
    this.notify()
  }
  use(id: Focus | null = this.focus, confirmed = false) {
    const s = this.sim
    if (this.layer !== 'play' && !confirmed) return
    this.audio.unlock()
    if (s.held) {
      s.release()
      this.audio.cue('button')
      this.toast = ''
      this.notify()
      return
    }
    if (!id) return this.say('장치에 다가가거나 표시된 지점을 누르세요.', 2)
    const d = this.stage.devices.find((v) => v.id === id)
    if (!d) return
    const atDesk = s.room === 4 && this.distance(d) < 0.78
    if (!confirmed && !atDesk && this.distance(d) > 0.25) {
      this.auto = d
      this.turns = this.stage.path(this.stage.pose, d)
      this.blocked = 0
      this.toast = ''
      return
    }
    this.auto = null
    if (id === 'notes') return this.show('notes')
    if (id === 'jog') return this.show('deck')
    if (id === 'document' && s.responded) return this.show('file')
    if (!confirmed && s.room === 5 && (id === 'swap' || id === 'exit') && s.doorOpen) {
      this.confirmation = id
      return this.show('confirm')
    }
    if (confirmed) this.show('play')
    s.step(0, this.stage.pose)
    if (!s.interact(id)) {
      this.audio.cue('error')
      this.say(s.message || '점검이 완료된 장치입니다.')
      return
    }
    if (s.room !== this.lastRoom) return this.changeRoom()
    if (s.ending) return this.finish()
    this.audio.cue('button')
    if (id === 'receiver' || id === 'call') {
      if (s.room === 1) {
        this.heardWall = true
        this.automaticReply = -1
      }
      this.show('signal')
      if (s.signal) this.signalSound(s.signal)
      return
    }
    if (s.held) {
      const p = this.stage.pose
      p.yaw += difference(Math.atan2(p.x - d.position.x, p.z - d.position.z), p.yaw)
      p.pitch = Math.atan2(d.position.y - 1.574, Math.hypot(p.x - d.position.x, p.z - d.position.z))
    }
    if (id === 'lock' && s.pressureHint) this.say(s.pressureHint)
    else if (s.held && ['button', 'lever', 'air', 'window', 'aisle'].includes(id))
      this.say(deviceName[id] + ' 유지 중  ·  손을 놓지 말고 되감으세요.')
    this.notify()
  }
  private distance(d: Point) {
    const p = this.stage.pose
    return Math.hypot(p.x - d.stand.x, p.z - d.stand.z)
  }
  private signalSound(n: number, late = false) {
    this.pulse++
    this.audio.knock(n, late)
  }
  hit() {
    const max = this.sim.signal ? 4 : 3
    if (this.knocks < max) {
      this.knocks++
      this.audio.cue('button')
      this.error = ''
    }
    this.notify()
  }
  clearSignal() {
    this.knocks = 0
    this.error = ''
    if (this.sim.signal) this.signalSound(this.sim.signal)
    this.notify()
  }
  send() {
    const s = this.sim
    if (!this.knocks || this.listening) return
    if (!s.send(this.knocks)) {
      this.audio.cue('error')
      this.error = s.message
      this.knocks = 0
      if (s.signal) this.signalSound(s.signal)
      this.notify()
      return
    }
    this.knocks = 0
    this.error = ''
    this.answer = s.reply ? '벽 너머에서 ' + s.reply + '번 두드렸다.' : '응답 일치'
    if (s.reply) this.signalSound(s.reply, true)
    else this.audio.cue('click')
    this.save()
    this.notify()
    this.listening = true
    this.knockTimer = window.setTimeout(
      () => {
        this.listening = false
        if (this.closed || this.layer !== 'signal') return
        if (s.signal) {
          this.answer = ''
          this.signalSound(s.signal)
          this.notify()
        } else {
          this.show('play')
          if (s.room === 2) this.audio.cue('door')
          if (s.room === 4) this.say('“거기, 내 이름 옆에 적힌 시각 좀 봐.”', 4)
        }
      },
      s.reply ? 2110 : 520,
    )
  }
  center() {
    const p = this.stage.pose
    const exit = this.sim.room < 4 && this.sim.doorOpen && this.stage.devices.find((d) => d.id === 'exit')
    p.pitch = exit
      ? Math.atan2(exit.position.y - 1.574, Math.hypot(p.x - exit.position.x, p.z - exit.position.z))
      : -0.09
    p.yaw = exit ? Math.atan2(p.x - exit.position.x, p.z - exit.position.z) : 0
    this.auto = null
  }
  private finish() {
    this.audio.update(this.sim, this.stage.pose, 0)
    this.audio.cue('end')
    if (this.sim.ending) this.project(this.sim.ending)
  }
  again() {
    const sim = new Simulation(5)
    sim.firstCall = this.sim.firstCall
    sim.assist = this.options.assist
    this.sim = sim
    this.saved = -1
    this.changeRoom(true)
  }
  private travel(dt: number) {
    const p = this.stage.pose
    const key = (code: string) => Number(this.keys.has(code))
    const side = key('KeyD') - key('KeyA') + this.sticks.x
    const forward = key('KeyW') - key('KeyS') + this.sticks.z
    const turn = key('ArrowLeft') - key('ArrowRight')
    const pitch = key('ArrowUp') - key('ArrowDown')
    if (side || forward || turn || pitch) this.auto = null
    p.yaw += turn * dt * 1.95
    p.pitch = Math.max(-1.25, Math.min(1.19, p.pitch + pitch * dt * 1.35))
    if (this.sim.held) return 0
    const oldX = p.x,
      oldZ = p.z
    const a = this.auto
    if (a) {
      const next = this.turns[0] ?? a.stand
      const dx = next.x - p.x,
        dz = next.z - p.z
      const dist = Math.hypot(dx, dz)
      const yaw = Math.atan2(p.x - a.position.x, p.z - a.position.z)
      const pitch = Math.atan2(a.position.y - 1.574, Math.hypot(p.x - a.position.x, p.z - a.position.z))
      p.yaw += difference(yaw, p.yaw) * Math.min(1, dt * 6)
      p.pitch += (Math.max(-0.65, pitch) - p.pitch) * Math.min(1, dt * 6)
      if (this.turns.length && dist < 0.036) {
        this.turns.shift()
        return 0
      }
      if (!this.turns.length && dist < 0.03) {
        this.use(a.id)
        return 0
      }
      const k = Math.min(1, (dt * 2.79) / dist)
      this.stage.move(p, dx * k, dz * k)
      if (Math.hypot(p.x - next.x, p.z - next.z) > dist - 0.002) this.blocked += dt
      else this.blocked = 0
      if (this.blocked > 0.25) {
        this.auto = null
        this.say('앞이 막혀 있습니다. 조금 옆으로 이동해 보세요.')
      }
    } else {
      const k = (dt * 2.38) / Math.max(1, Math.hypot(side, forward))
      const c = Math.cos(p.yaw),
        s = Math.sin(p.yaw)
      this.stage.move(p, (side * c - forward * s) * k, (-side * s - forward * c) * k)
    }
    return Math.hypot(oldX - p.x, oldZ - p.z) / Math.max(dt, 0.001)
  }
  private locate() {
    const s = this.sim
    const cleared = (s.room === 2 || s.room === 3) && s.doorOpen
    const required = cleared
      ? 'exit'
      : s.phase === 'ready'
        ? 'stop'
        : s.phase === 'call' || s.phase === 'answer'
          ? 'call'
          : null
    const markers: Marker[] = []
    for (const point of this.stage.devices) {
      if (required && point.id !== required) continue
      if (point.id === 'stop' && s.phase !== 'ready') continue
      if (point.id === 'call' && s.room === 5 && !required) continue
      const pos = this.stage.visible(point)
      if (pos) markers.push({ ...pos, id: point.id })
    }
    this.markers = markers.sort((a, b) => a.aim - b.aim)
    const aimed = (markers[0]?.aim ?? 1) < 0.48 ? markers[0].id : null
    this.focus = s.held || this.auto?.id || (this.options.guide && required) || aimed
  }
  private tick = (now: number) => {
    if (this.closed) return
    this.frame = requestAnimationFrame(this.tick)
    const dt = Math.max(0, Math.min(this.reel ? 0.3 : 0.098, (now - (this.lastFrame || now - 16)) * 0.001))
    this.lastFrame = now
    if (this.reel) {
      if (document.hidden || (this.reel.paused && now - this.lastFocus < 150)) return
      this.lastFocus = now
      this.screen(dt)
      return
    }
    const s = this.sim,
      active = this.layer === 'play'
    let speed = 0
    if (active) {
      this.clock += dt
      if (this.clock > this.until) this.toast = ''
      const old = s.phase,
        opened = s.doorOpen
      speed = this.travel(dt)
      if (this.layer !== 'play') return
      s.step(dt, this.stage.pose)
      if (s.room === 1 && !this.heardWall && (s.time > 6 || (s.doorOpen && !s.held))) {
        this.heardWall = true
        this.automaticReply = this.clock + 1.75
        this.audio.knock(s.firstCall)
        this.say('[자동 점검 신호가 ' + s.firstCall + '번 울린다.]', 1.6)
      }
      if (this.automaticReply > 0 && this.clock >= this.automaticReply) {
        this.automaticReply = -1
        this.audio.knock(s.firstCall + 1, true)
        this.say('[벽 너머에서 ' + (s.firstCall + 1) + '번 두드리는 소리]', 2.7)
      }
      if (s.expired) return this.show('rewind')
      if (s.ending) return this.finish()
      if (old !== s.phase && s.phase === 'armed') this.say('걸쇠 고정  ·  창가의 기록을 먼저 꺼내세요.')
      if (opened !== s.doorOpen) {
        this.audio.cue('door')
        if (s.room === 3 && s.doorOpen) {
          this.audio.cue('cough')
          this.say('[유리 너머에서 마른기침이 들린다.]', 4)
        }
      }
      const left = 300 - s.time
      if ((left <= 30 && this.warned === 31) || (left <= 10 && this.warned === 30)) {
        this.warned = left <= 10 ? 10 : 30
        this.say('되감기까지 ' + this.warned + '초')
      }
      this.audio.update(s, this.stage.pose, speed)
      this.save()
    }
    if (!active && now - this.lastFocus < 90) return
    this.lastFocus = now
    this.stage.draw(s, active ? dt : 0, speed, this.options.quality, this.options.steady)
    if (active && now - this.lastUpdate > 45) {
      this.lastUpdate = now
      this.locate()
      this.notify()
    }
  }
}
