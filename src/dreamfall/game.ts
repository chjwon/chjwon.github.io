import { Ambience } from './audio'
import { dialogue, drawScene, durations, isMemory } from './cinema'
import { firstLesson, guidance } from './guide'
import { firstLevel, groupOf, milestones, restorationStart, total } from './levels'
import { drawRestoration, restorationDuration } from './restoration'
import { checkpoints, edgeAt, isDream, markCount, move, Puzzle, space, type State } from './puzzle'
import { World } from './world'
import { Fallback } from './fallback'
import type { Settings } from './interface'

type Mode = 'title' | 'play' | 'map' | 'story' | 'restore' | 'pause' | 'letter' | 'complete'
// Only the selector bypasses progression in the playtest. Saves keep real clears.
const testMode = true
interface Save extends Settings {
  completedLevels: number[]
  seenIntros: number[]
  current: number
  unlocked: number
  finished: boolean
  ending: boolean
  restoring: boolean
  stamped: boolean
}
export interface Display extends Save {
  testMode: boolean
  mode: Mode
  scene: number
  waiting: boolean
  replay: boolean
  touch: boolean
  p: State
  canUndo: boolean
  guide: ReturnType<typeof guidance>
  lesson: ReturnType<typeof firstLesson>
  notice: string
  fallback: boolean
  saved: boolean
}
const storage = 'dreamfall.delivery.v1'
function restore(): Save {
  const defaults: Save = {
    ko: navigator.language.startsWith('ko'),
    sound: true,
    voice: true,
    completedLevels: [],
    seenIntros: [],
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    quality: 'auto',
    current: 0,
    unlocked: 1,
    finished: false,
    ending: false,
    restoring: false,
    stamped: false,
  }
  try {
    const raw = JSON.parse(localStorage.getItem(storage) || '{}')
    for (const field of ['ko', 'sound', 'voice', 'reduced', 'finished', 'ending', 'stamped'] as const)
      if (typeof raw[field] === 'boolean') defaults[field] = raw[field]
    if (['low', 'high', 'auto'].includes(raw.quality)) defaults.quality = raw.quality
    if (Number.isInteger(raw.unlocked) && raw.unlocked >= 1 && raw.unlocked <= total)
      defaults.unlocked = raw.unlocked
    if (
      Number.isInteger(raw.current) &&
      raw.current >= 1 &&
      raw.current <= (testMode ? total : defaults.unlocked)
    )
      defaults.current = raw.current
    defaults.completedLevels = Array.isArray(raw.completedLevels)
      ? Array.from(
          new Set<number>(
            raw.completedLevels.filter((n: number) => Number.isInteger(n) && n >= 1 && n <= total),
          ),
        )
      : Array.from({ length: defaults.finished ? total : defaults.unlocked - 1 }, (_, i) => i + 1)
    if (Array.isArray(raw.seenIntros)) {
      defaults.seenIntros = milestones.map((_, i) => i).filter((i) => raw.seenIntros.includes(i))
    }
    defaults.ending = defaults.ending && defaults.current === total
    defaults.restoring =
      raw.restoring === true &&
      !defaults.ending &&
      milestones.includes(defaults.current) &&
      defaults.completedLevels.includes(defaults.current)
  } catch {}
  return defaults
}
type Renderer = Pick<World, 'draw' | 'trigger' | 'dispose'>
export function mount(
  canvas: HTMLCanvasElement,
  flat: HTMLCanvasElement,
  film: HTMLCanvasElement,
  update: (state: Display) => void,
) {
  const options = restore()
  let saved = true
  const sound = new Ambience()
  const filmCtx = film.getContext('2d')!
  let renderer: Renderer,
    fallback = false
  function activateFallback() {
    fallback = true
    canvas.hidden = true
    flat.hidden = false
    renderer = new Fallback(flat)
  }
  try {
    renderer = new World(canvas)
  } catch {
    activateFallback()
  }
  let puzzle = new Puzzle(options.current || 1)
  let mode: Mode = 'title',
    prior: Mode = 'play',
    returnTo: Mode = 'title'
  let touch = matchMedia('(pointer:coarse)').matches
  let scene = 0,
    elapsed = 0,
    replay = false,
    waiting = false,
    voiced = -1,
    submitting = false
  let resumeScene:
    | { scene: number; elapsed: number; waiting: boolean; voiced: number; submitting: boolean }
    | undefined
  let notice = '',
    noticeUntil = 0,
    freezeUntil = 0,
    clock = 0,
    lastWalk = 0,
    completed = 0
  const keys = new Set<string>()
  const points = new Map<number, { x: number; y: number; mx: number; my: number; walk: boolean }>()
  let axisX = 0,
    axisY = 0
  const ctrl = new AbortController(),
    signal = ctrl.signal
  const l = (ko: string, en: string) => (options.ko ? ko : en)
  function save() {
    try {
      localStorage.setItem(storage, JSON.stringify(options))
      saved = true
    } catch {
      saved = false
    }
  }
  function clearInput() {
    keys.clear()
    points.clear()
    axisX = axisY = 0
    if (document.pointerLockElement === canvas || document.pointerLockElement === flat)
      document.exitPointerLock()
  }
  let last = ''
  let mapSeen = false
  let lessonDismissed = false
  function send(force = false) {
    const p = puzzle.p
    const layout = space(p)
    const guide = guidance(p, options.ko, touch, layout)
    const lesson =
      mode === 'play' && !lessonDismissed ? firstLesson(p, puzzle.canUndo, mapSeen, layout) : null
    const id = [
      mode,
      lesson,
      scene,
      waiting,
      notice,
      guide.message,
      guide.action,
      guide.showMap,
      p.face,
      p.marks,
      Math.round(p.s * 5),
      Math.round(p.yaw * 10),
      guide.name,
      p.layer,
      p.level,
      p.dial,
      p.second,
      p.lift,
      p.x,
      p.y,
      p.part,
      p.bridge,
      p.riding,
      puzzle.canUndo,
      touch,
      guide.canStep,
    ].join('|')
    if (!force && id === last) return
    last = id
    update({
      ...options,
      testMode,
      mode,
      scene,
      waiting,
      replay,
      notice,
      guide,
      lesson,
      touch,
      canUndo: puzzle.canUndo,
      p: { ...p },
      fallback,
      saved,
    })
  }
  function speak() {
    if (!options.sound || !options.voice) return
    const lines = dialogue[scene]
    const row = lines.findIndex(([from, to]) => elapsed >= from && elapsed < to)
    if (row < 0 || row === voiced || isMemory(scene, row)) return
    if (sound.playLine(scene, row, elapsed - lines[row][0])) voiced = row
  }
  function switchTo(target: Mode) {
    if (mode === 'story') sound.stopLine()
    mode = target
    if (mode === 'story' && options.sound && options.voice) {
      voiced = -1
      sound.prepareDialogue(
        scene,
        dialogue[scene].map((_, i) => i).filter((i) => !isMemory(scene, i)),
      )
    }
    notice = ''
    clearInput()
    sound.set(
      options.sound,
      puzzle.p.layer,
      mode === 'pause' || mode === 'map' || mode === 'letter' || mode === 'title' || mode === 'complete',
    )
    send(true)
  }
  function cut(index: number, at = 0) {
    scene = index
    elapsed = at
    waiting = index === 10 && at === 9
    submitting = index === 10 && at > 9
    voiced = -1
    if (!replay && index < milestones.length && !options.seenIntros.includes(index)) {
      options.seenIntros.push(index)
      save()
    }
    if (!replay && index === 10) {
      options.ending = true
      save()
    }
    switchTo(index >= restorationStart ? 'restore' : 'story')
    sound.event(index >= restorationStart ? 'turn' : 'paper')
  }
  function enter(level: number, intro: boolean) {
    lessonDismissed = false
    mapSeen = false
    completed = 0
    freezeUntil = 0
    replay = false
    waiting = false
    puzzle = new Puzzle(level)
    options.current = level
    options.restoring = false
    options.ending = false
    options.stamped = false
    save()
    if (intro) cut(groupOf(level) - 1)
    else switchTo('play')
  }
  function finishScene() {
    if (replay) {
      replay = false
      if (resumeScene) {
        ;({ scene, elapsed, waiting, voiced, submitting } = resumeScene)
        resumeScene = undefined
      }
      switchTo(returnTo)
    } else if (scene >= restorationStart) {
      options.restoring = false
      if (puzzle.p.level === total) cut(10)
      else enter(puzzle.p.level + 1, true)
    } else if (scene === 10) {
      options.finished = true
      options.ending = false
      options.current = 0
      save()
      switchTo('complete')
    } else switchTo('play')
  }
  function skip() {
    if (scene === 10 && !submitting) {
      elapsed = 9
      waiting = true
      sound.stopLine()
      send(true)
    } else finishScene()
  }
  function display(text: string, duration = 1.2) {
    notice = text
    noticeUntil = clock + duration
  }
  function handle(name: string, value = 0) {
    if (options.sound || name === 'sound') sound.unlock()
    switch (name) {
      case 'voice':
        options.voice = !options.voice
        break
      case 'language':
        options.ko = !options.ko
        break
      case 'sound':
        options.sound = !options.sound
        break
      case 'reduced':
        options.reduced = !options.reduced
        break
      case 'quality':
        options.quality = (['auto', 'high', 'low'] as const)[value]
        break
      case 'new':
        return enter(1, true)
      case 'level':
        if (Number.isInteger(value) && value >= 1 && value <= (testMode ? total : options.unlocked))
          return enter(value, value === firstLevel(groupOf(value)))
        return
      case 'continue':
        if (options.restoring) {
          puzzle = new Puzzle(options.current)
          return cut(restorationStart + puzzle.p.stage - 1)
        }
        if (options.ending) {
          puzzle = new Puzzle(total)
          return cut(10, options.stamped ? 9.4 : 9)
        }
        return enter(options.current || 1, false)
      case 'restart':
        return enter(puzzle.p.level, false)
      case 'back':
        return switchTo(prior)
      case 'title':
        replay = false
        return switchTo('title')
      case 'replay':
        returnTo = mode
        if (mode === 'pause' && (prior === 'story' || prior === 'restore'))
          resumeScene = { scene, elapsed, waiting, voiced, submitting }
        replay = true
        return cut(value)
      case 'pause':
        if (replay) return finishScene()
        if (mode === 'letter' || mode === 'map') return switchTo('play')
        if (mode === 'play' || mode === 'story' || mode === 'restore') {
          prior = mode
          switchTo('pause')
        }
        return
      case 'dismissLesson':
        lessonDismissed = true
        send(true)
        return
      case 'map':
        if (mode === 'map') return switchTo('play')
        if (mode === 'play') {
          mapSeen = true
          switchTo('map')
        }
        return
      case 'letter':
        if (mode === 'letter') return switchTo('play')
        if (mode === 'play') switchTo('letter')
        return
      case 'skip':
        if (mode === 'story' || mode === 'restore') skip()
        return
      case 'stamp':
        if (mode === 'story' && waiting) {
          waiting = false
          submitting = true
          elapsed = 9.01
          sound.event('stamp')
          if (!replay) {
            options.stamped = true
            save()
          }
          send(true)
        }
        return
      case 'step':
      case 'use':
      case 'undo':
      case 'cancel': {
        if (mode !== 'play' || clock < freezeUntil || puzzle.p.done) return
        const event = puzzle.action(name)
        const p = puzzle.p
        if (event) {
          if (event === 'step') freezeUntil = clock + (options.reduced ? 0.13 : 0.36)
          else if (event !== 'blocked') freezeUntil = clock + 0.24
          renderer.trigger(event)
          sound.set(options.sound, p.layer, false)
          sound.event(event)
          notice = ''
          if (event === 'blocked')
            display(
              l('이쪽은 막혀 있어요. 다른 면을 디뎌 보세요.', 'Blocked. Try standing on another surface.'),
            )
          if (event === 'wake' && p.stage === 7 && p.part === 1 && p.lift === 2)
            display(l('승강기만 건너갔어요. 다시 불러오세요.', 'The lift went alone. Bring it back.'), 2.7)
          if (event === 'undo' || event === 'cancel')
            display(event === 'undo' ? l('한 수 전', 'Move undone') : l('꿈 취소', 'Dream cancelled'), 0.68)
          if ((event === 'connect' || event === 'wake') && space(p).exit)
            display(l('별 문 열림', 'Star gate open'), 1.6)
          else if (event === 'connect') display(l('배달로 연결', 'Route connected'), 0.85)
        } else if (name === 'step') {
          display(
            isDream(p)
              ? l('옆으로 움직여 딛을 벽을 선택하세요', 'Move sideways toward a connected wall')
              : l(
                  '발자국에서 옆으로 이동해 딛을 면을 고르세요.',
                  'At the footprints, move sideways to choose a surface.',
                ),
          )
        } else if (name === 'use') display(guidance(p, options.ko, touch).message)
        send(true)
        return
      }
      default:
        return
    }
    save()
    sound.set(options.sound, puzzle.p.layer, mode !== 'play' && mode !== 'story' && mode !== 'restore')
    send(true)
  }
  const keyboard = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const code = e.code
    if (code === 'Tab' && e.shiftKey) return
    if (mode === 'map') {
      if (code === 'Tab' || code === 'Escape') {
        e.preventDefault()
        if (!e.repeat) handle('map')
      }
      return
    }
    if (mode === 'letter') {
      if (code === 'KeyH' || code === 'Escape') {
        e.preventDefault()
        if (!e.repeat) handle('letter')
      }
      return
    }
    if (mode === 'story' || mode === 'restore') {
      if (e.repeat) return
      if (code === 'Space' || code === 'Enter' || code === 'KeyE' || code === 'Escape') {
        e.preventDefault()
        if (code === 'Escape') handle('pause')
        else if (waiting) {
          if (code !== 'Space') handle('stamp')
        } else if (code !== 'KeyE') handle('skip')
      }
      return
    }
    if (mode !== 'play') return
    const actions: Record<string, string> = {
      KeyF: 'step',
      KeyE: 'use',
      KeyQ: 'cancel',
      KeyZ: 'undo',
      Tab: 'map',
      KeyH: 'letter',
      Escape: 'pause',
    }
    if (actions[code]) {
      e.preventDefault()
      if (!e.repeat) handle(actions[code])
    } else if (/^Key[WASD]$|^Arrow/.test(code)) {
      keys.add(code)
      e.preventDefault()
    }
  }
  window.addEventListener('keydown', keyboard, { signal })
  window.addEventListener('keyup', (e) => keys.delete(e.code), { signal })
  function look(dx: number, dy: number, m = 1) {
    const p = puzzle.p
    p.yaw = (p.yaw + dx * 0.003 * m) % (2 * Math.PI)
    p.pitch = Math.max(-1.35, Math.min(1.35, p.pitch - dy * 0.003 * m))
  }
  for (const surface of [canvas, flat]) {
    surface.addEventListener(
      'pointerdown',
      (e) => {
        if (mode !== 'play') return
        if (e.pointerType === 'touch') touch = true
        const walk = e.pointerType === 'touch' && e.clientX < innerWidth * 0.42
        if (document.pointerLockElement === surface) {
          handle('step')
          return
        }
        points.set(e.pointerId, { x: e.clientX, y: e.clientY, mx: e.clientX, my: e.clientY, walk })
        surface.setPointerCapture(e.pointerId)
      },
      { signal },
    )
    surface.addEventListener(
      'pointermove',
      (e) => {
        if (mode !== 'play') return
        const a = points.get(e.pointerId)
        if (!a) return
        if (a.walk) {
          axisX = (e.clientX - a.x) / 42
          axisY = (a.y - e.clientY) / 42
        } else if (document.pointerLockElement !== surface)
          look(e.clientX - a.mx, e.clientY - a.my, e.pointerType === 'touch' ? 2 : 1.5)
        a.mx = e.clientX
        a.my = e.clientY
      },
      { signal },
    )
    function release(e: PointerEvent) {
      const a = points.get(e.pointerId)
      points.delete(e.pointerId)
      if (!a) return
      if (a.walk) {
        axisX = axisY = 0
        return
      }
      if (mode === 'play' && e.type === 'pointerup' && Math.hypot(a.x - e.clientX, a.y - e.clientY) < 7) {
        if (edgeAt(puzzle.p)) handle('step')
        else if (e.pointerType !== 'touch' && surface.requestPointerLock) {
          try {
            surface.requestPointerLock()?.catch(() => {})
          } catch {}
        }
      }
    }
    surface.addEventListener('pointerup', release, { signal })
    surface.addEventListener('pointercancel', release, { signal })
    surface.addEventListener('lostpointercapture', release, { signal })
  }
  document.addEventListener(
    'mousemove',
    (e) => {
      if (mode === 'play' && (document.pointerLockElement === canvas || document.pointerLockElement === flat))
        look(e.movementX, e.movementY)
    },
    { signal },
  )
  function blur() {
    clearInput()
    if (mode === 'play' || mode === 'story' || mode === 'restore') handle('pause')
  }
  window.addEventListener('blur', blur, { signal })
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) blur()
    },
    { signal },
  )
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault()
      if (!fallback) {
        clearInput()
        renderer.dispose()
        activateFallback()
        send(true)
      }
    },
    { signal },
  )
  let previous = performance.now(),
    request = 0,
    filmLast = -1,
    pausedFrame = ''
  function frame(now: number) {
    request = requestAnimationFrame(frame)
    const dt = Math.min(0.12, (now - previous) / 1000)
    previous = now
    if (document.hidden) return
    if (mode === 'play' || mode === 'story' || mode === 'restore') clock += dt
    if (mode === 'story' || mode === 'restore') {
      const before = elapsed
      if (!waiting) elapsed += dt
      if (scene === 0 && before < 4.8 && elapsed >= 4.8) sound.event('stamp')
      if (scene === 10 && elapsed >= 9 && !submitting && !waiting) {
        elapsed = 9
        waiting = true
        send(true)
      }
      if (mode === 'restore') {
        if (before < 1.15 && elapsed >= 1.15) sound.event('connect')
        if (before < 2.7 && elapsed >= 2.7) sound.event('clear')
        if (before < 3.8 && elapsed >= 3.8) sound.event('paper')
      }
      if (elapsed >= (mode === 'restore' ? restorationDuration : durations[scene])) {
        finishScene()
        return
      }
      if (mode === 'story') speak()
      const ratio = Math.min(devicePixelRatio, Math.sqrt(1850000 / (innerWidth * innerHeight)))
      const w = Math.round(innerWidth * ratio),
        h = Math.round(innerHeight * ratio)
      if (film.width !== w || film.height !== h) {
        film.width = w
        film.height = h
        filmLast = -1
      }
      if (filmLast !== elapsed) {
        if (mode === 'restore')
          drawRestoration(filmCtx, scene - restorationStart + 1, elapsed, options.ko, options.reduced)
        else drawScene(filmCtx, scene, elapsed, options.ko, options.reduced)
      }
      filmLast = elapsed
      return
    }
    filmLast = -1
    if (mode === 'play') {
      const p = puzzle.p
      if (p.done) {
        if (!completed) {
          if (!options.completedLevels.includes(p.level)) options.completedLevels.push(p.level)
          while (options.unlocked < total && options.completedLevels.includes(options.unlocked))
            options.unlocked++
          options.restoring = milestones.includes(p.level)
          save()
          sound.event('clear')
          completed = clock
          display(l('배달로 연결', 'Route connected'), 1)
          send(true)
        } else if (clock - completed > 0.8) {
          if (options.restoring) cut(restorationStart + p.stage - 1)
          else enter(p.level + 1, false)
          return
        }
      } else if (clock > freezeUntil) {
        const right =
          Number(keys.has('KeyD') || keys.has('ArrowRight')) -
          Number(keys.has('KeyA') || keys.has('ArrowLeft')) +
          axisX
        const forward =
          Number(keys.has('KeyW') || keys.has('ArrowUp')) -
          Number(keys.has('KeyS') || keys.has('ArrowDown')) +
          axisY
        if (right || forward) {
          const { s, u, marks } = p
          move(p, right, forward, dt)
          if (p.marks !== marks) {
            sound.event('connect')
            const n = markCount(p),
              total = checkpoints(p).length
            const count = l('표식 ', 'Marks ') + n + ' / ' + total
            if (n < total) display(l('표식 수집  ', 'Mark collected  ') + n + ' / ' + total, 1.15)
            else {
              const next = space(p)
              const status = next.exit
                ? p.stage === 10
                  ? l('마지막 엽서 도착', 'Last postcard ready')
                  : l('별 문 열림', 'Star gate open')
                : next.fixtures.some((f) => f.type === 'wheel')
                  ? l('손잡이 남음', 'Wheel pending')
                  : l('엽서 남음', 'Postcard pending')
              display(count + ' · ' + status, 1.8)
            }
          }
          if (Math.abs(p.s - s) + Math.abs(u - p.u) > 0.001 && clock - lastWalk > 0.42) {
            sound.event('walk')
            lastWalk = clock
          }
        }
      }
      if (clock > noticeUntil) notice = ''
      send()
    }
    const menu = mode === 'title' || mode === 'complete'
    if (mode === 'pause' || mode === 'map' || mode === 'letter') {
      const frameKey = [
        mode,
        options.ko,
        options.quality,
        options.reduced,
        innerWidth,
        innerHeight,
        fallback,
      ].join('/')
      if (frameKey === pausedFrame) return
      pausedFrame = frameKey
    } else pausedFrame = ''
    try {
      renderer.draw(menu ? null : puzzle.p, options, dt)
    } catch (error) {
      if (!fallback) {
        console.warn('Dreamfall · WebGL unavailable', error)
        clearInput()
        renderer.dispose()
        activateFallback()
        send(true)
      } else throw error
    }
  }
  send(true)
  request = requestAnimationFrame(frame)
  return {
    handle,
    dispose() {
      cancelAnimationFrame(request)
      ctrl.abort()
      clearInput()
      sound.stopLine()
      renderer.dispose()
      sound.dispose()
    },
  }
}
