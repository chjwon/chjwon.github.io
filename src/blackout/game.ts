import { WebGLRenderer } from 'three'
import { createWorld } from './world'
import { introSeconds, openings, outroSeconds } from './story'
import { createHud } from './hud'
import {
  clamp,
  controls,
  distance,
  Mission,
  weapons,
  type Gun,
  type Loadout,
  type Weapon,
  type Chapter,
  type Difficulty,
} from './mission'
import { Soundscape } from './audio'

export type Settings = {
  ko: boolean
  muted: boolean
  sensitivity: number
  quality: 'auto' | 'high' | 'low'
  chapter: Chapter
  difficulty: Difficulty
}
export type Summary = Pick<
  Mission,
  'time' | 'score' | 'frags' | 'accuracy' | 'recovered' | 'power' | 'difficulty' | 'chapter' | 'busHP' | 'hostageHP'
>
export type Screen = 'menu' | 'paused' | 'playing' | 'range' | 'won' | 'lost' | 'error'
export function createGame(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  change: (screen: Screen, result?: Summary) => void,
  initialChapter: Chapter = 1,
  onWeapon?: (weapon: Weapon) => void,
) {
  // The canvas keeps its WebGL context and pixel unpack state between chapters.
  // Keep one renderer for its lifetime and dispose only the outgoing scene.
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.autoClear = false
  let world = createWorld(renderer, initialChapter)
  const hud = createHud(overlay)
  const audio = new Soundscape()
  const coarsePointer = matchMedia('(pointer: coarse)')
  let touch = coarsePointer.matches
  let settings: Settings
  let m = new Mission('standard', initialChapter)
  let running = false,
    locked = false,
    low = false,
    frames = 0,
    seconds = 0
  let frame = 0,
    last = 0,
    swayX = 0,
    swayY = 0,
    trigger = false,
    skipIntro = false
  let afterAction = 0,
    intro = 0
  const i = controls()
  const keys = new Set<string>()
  let clickOrigin: { x: number; y: number } | null = null
  const abort = new AbortController()
  const opts = { signal: abort.signal }
  function resize() {
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight)
    world.resize(w, h, low)
    hud.resize(w, h)
  }
  function resetInput() {
    keys.clear()
    clickOrigin = null
    Object.assign(i, controls())
    trigger = skipIntro = false
    swayX = swayY = 0
    moveId = aimId = fireId = -1
    moveStick(0, 0)
  }
  function stop() {
    clearTimeout(afterAction)
    running = false
    cancelAnimationFrame(frame)
    resetInput()
    if (document.pointerLockElement === canvas) document.exitPointerLock()
    locked = false
  }
  function pause() {
    if (!running) return
    stop()
    audio.pause()
    change(m.range ? 'menu' : 'paused')
  }
  function resetRange() {
    if (!running || !m.range) return
    m = new Mission('standard', 1, m.loadout, m.weapon)
    resetInput()
    world.clear()
  }
  coarsePointer.addEventListener(
    'change',
    (e) => {
      touch = e.matches
      pause()
    },
    opts,
  )
  // Consume the press that skips the cutscene, even if held into gameplay.
  function consumeSkip() {
    if (intro >= 1) return false
    skipIntro = true
    return true
  }
  function finish() {
    stop()
    const { time, score, frags, accuracy, recovered, power, difficulty, chapter, busHP, hostageHP } = m
    afterAction = window.setTimeout(() => audio.pause(), 5000)
    change(m.status, { time, score, frags, accuracy, recovered, power, difficulty, chapter, busHP, hostageHP })
  }
  function loop(now: number) {
    if (!running) return
    const elapsed = last ? Math.max((now - last) / 1000, 0.001) : 1 / 60
    last = now
    const dt = Math.min(elapsed, 0.1)
    if (settings.quality === 'auto' && !low && m.time > 1) {
      frames++
      seconds += elapsed
      if (seconds >= 2.5) {
        if (frames / seconds < 38) {
          low = true
          resize()
        }
        frames = seconds = 0
      }
    }
    if (!touch) {
      const held = (a: string, b: string) => Number(keys.has(a) || keys.has(b))
      i.forward = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown')
      i.right = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft')
      i.sprint = !!held('ShiftLeft', 'ShiftRight')
      i.crouch = keys.has('KeyC')
    }
    if (intro < 1 && m.status === 'won') {
      const before = intro
      intro = skipIntro ? 1 : Math.min(1, intro + dt / outroSeconds(m.chapter))
      if (!skipIntro && before < 0.5 && intro >= 0.5) audio.play('radio', 0, 0)
      if (intro === 1) {
        hud.intro(1, settings.ko, touch, m.chapter, true)
        finish()
      } else {
        world.departure(m, intro, dt)
        hud.intro(intro, settings.ko, touch, m.chapter, true)
        frame = requestAnimationFrame(loop)
      }
      return
    }
    if (intro < 1) {
      const skip = skipIntro
      const prev = intro
      intro = skip ? 1 : Math.min(1, intro + dt / introSeconds(m.chapter))
      if (!skip) {
        const beat = openings[m.chapter].length
        if (m.chapter === 1 && prev * beat < 1.065 && intro * beat >= 1.065) audio.play('blackout', -0.31, 0)
        if (m.chapter === 1 && prev * beat < 1.237 && intro * beat >= 1.237) audio.play('fuse', -0.2, 4)
        if (m.chapter === 1 && prev * beat < 1.39 && intro * beat >= 1.39) audio.play('startup', 0.23, 3)
        if (m.chapter === 1 && prev * beat < 1.6 && intro * beat >= 1.6) audio.play('emergency', 0, 0)
        if (prev * beat < 2.025 && intro * beat >= 2.025) audio.play('radio', 0, 0)
        if (prev < 0.925 && intro >= 0.925) audio.play('ready', 0, 0)
      }
      if (intro < 1) {
        world.render(m, dt, 0, 0, intro)
        hud.intro(intro, settings.ko, touch, m.chapter)
        frame = requestAnimationFrame(loop)
        return
      }
      canvas.removeAttribute('data-intro')
    }
    const inCut = m.transforming
    const previousWeapon = m.weapon
    const fire = i.fire
    i.press = trigger
    i.fire = fire || trigger || keys.has('KeyF')
    trigger = false
    // Substep to keep ballistics and collision stable on slow displays.
    const n = Math.ceil(dt * 100)
    for (let step = 0; step < n; step++) m.tick(i, dt / n)
    i.fire = fire
    if (inCut !== m.transforming) {
      canvas.toggleAttribute('data-intro', m.transforming)
      resetInput()
    }
    audio.flight(m)
    if (previousWeapon !== m.weapon) onWeapon?.(m.weapon)
    // Preserve a one-frame light pulse even if a long frame contains the
    // entire flash envelope. Keep simulation timing independent of rendering.
    const decay = m.flash
    if (m.events.some((e) => e.type === 'tracer' && !e.hostile)) m.flash = Math.max(0.83 * m.stats.flash, decay)
    world.render(m, dt, swayX, swayY)
    m.flash = decay
    // Physical debris can also produce contact sounds during this frame.
    for (const e of m.events)
      if (e.type === 'sound') {
        const p = e.at
        const angle = p ? Math.atan2(p.x - m.player.x, m.player.z - p.z) - m.yaw : 0
        const suppressed = (e.name === 'rifle' || e.name === 'pistol') && m.parts.muzzle === 'suppressor'
        audio.play(e.name, Math.sin(angle), p ? distance(m.player, p) : 0, suppressed)
      }
    hud.render(m, world.camera, settings.ko, touch, !locked && !touch)
    m.events.length = 0
    swayX *= Math.exp(-dt * 10)
    swayY *= Math.exp(-dt * 10)
    if (m.status === 'lost') return finish()
    // A victory shot, never a menu overlay on top of the last objective.
    if (m.status === 'won') {
      resetInput()
      intro = 0
      canvas.setAttribute('data-intro', '')
      audio.play(m.chapter === 1 ? 'train' : m.chapter === 2 ? 'knock' : 'radio', 0, 0)
    }
    frame = requestAnimationFrame(loop)
  }
  function start(value: Settings, resume: boolean, loadout: Loadout, rangeGun?: Gun, retry = false) {
    if (running) return
    clearTimeout(afterAction)
    cancelAnimationFrame(frame)
    settings = value
    if (!resume) {
      intro = rangeGun || retry ? 1 : 0
      canvas.toggleAttribute('data-intro', intro < 1)
      m = rangeGun
        ? new Mission('standard', 1, loadout, rangeGun)
        : new Mission(value.difficulty, value.chapter, loadout)
      onWeapon?.(m.weapon)
      if (world.chapter !== m.chapter || world.range !== !!m.range) {
        world.dispose()
        try {
          world = createWorld(renderer, m.chapter, !!m.range)
        } catch (e) {
          console.error(e)
          change('error')
          return
        }
      }
      world.clear()
    }
    resetInput()
    running = true
    last = frames = seconds = 0
    low = value.quality === 'low' || (value.quality === 'auto' && (touch || (resume && low)))
    if (!touch && canvas.requestPointerLock) {
      try {
        canvas.requestPointerLock()?.catch(() => {
          locked = false
        })
      } catch {
        locked = false
      }
    }
    audio.mute(value.muted)
    audio.start(!!m.range)
    resize()
    change(m.range ? 'range' : 'playing')
    frame = requestAnimationFrame(loop)
  }
  function look(dx: number, dy: number) {
    if (intro < 1 || m.transforming) return
    const sensitivity = (touch ? 0.0044 : 0.0022) * settings.sensitivity * (1 - 0.58 * m.aim)
    m.yaw += dx * sensitivity
    m.pitch = clamp(m.pitch - dy * sensitivity, -1.45, 1.45)
    swayX = clamp(swayX + dx * 0.012, -1, 1)
    swayY = clamp(swayY + dy * 0.012, -1, 1)
  }
  document.addEventListener(
    'pointerlockchange',
    () => {
      if (document.pointerLockElement === canvas) {
        if (running) locked = true
        else document.exitPointerLock()
      } else if (locked) pause()
    },
    opts,
  )
  function select(weapon: Weapon) {
    if (touch) i.aim = false
    i.select = weapon
  }
  function cycle(direction = 1) {
    select(weapons[(weapons.indexOf(i.select ?? m.selected) + direction + weapons.length) % weapons.length])
  }
  let wheelTime = -Infinity
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!running || intro < 1 || touch || !e.deltaY || e.ctrlKey) return
      e.preventDefault()
      if (e.timeStamp - wheelTime > 160) cycle(Math.sign(e.deltaY))
      wheelTime = e.timeStamp
    },
    { ...opts, passive: false },
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (!running || e.metaKey || e.altKey || e.ctrlKey) return
      if (['Escape', 'KeyP'].includes(e.code)) {
        pause()
        return
      }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault()
      if (e.repeat || m.transforming) return
      if (intro < 1) {
        if (['Space', 'KeyF', 'KeyE'].includes(e.code)) consumeSkip()
        return
      }
      keys.add(e.code)
      switch (e.code) {
        case 'Digit1':
        case 'Digit2':
        case 'Digit3':
          select(weapons[Number(e.code.slice(-1)) - 1])
          break
        case 'KeyQ':
          cycle()
          break
        case 'KeyE':
          i.interact = true
          break
        case 'KeyR':
          i.reload = true
          break
        case 'KeyT':
          resetRange()
          break
        case 'KeyG':
          i.grenade = true
          break
        case 'Space':
          i.jump = true
          break
        case 'KeyL':
          i.light = true
          break
        case 'KeyF':
          trigger = true
          break
      }
    },
    opts,
  )
  window.addEventListener('keyup', (e) => keys.delete(e.code), opts)
  window.addEventListener(
    'mousemove',
    (e) => {
      if (!running || touch) return

      if (locked) return look(e.movementX, e.movementY)
      if (!(e.buttons & 1)) return
      if (clickOrigin) {
        const dx = e.clientX - clickOrigin.x
        const dy = e.clientY - clickOrigin.y
        if (Math.hypot(dx, dy) <= 4) return
        clickOrigin = null
        return look(dx, dy)
      }
      look(e.movementX, e.movementY)
    },
    opts,
  )
  canvas.addEventListener(
    'mousedown',
    (e) => {
      if (!running || touch) return
      if (m.transforming) return
      if (e.button === 0) {
        if (consumeSkip()) return
        if (locked) {
          i.fire = true
          trigger = true
        } else {
          // Embedded browsers can block pointer lock. Distinguish a single
          // shot on release from a left-button drag used to turn the camera.
          clickOrigin = { x: e.clientX, y: e.clientY }
        }
      }
      if (e.button === 2) {
        if (consumeSkip()) return
        if (m.selected === 'knife') i.thrust = true
        else i.aim = true
      }
    },
    opts,
  )
  window.addEventListener(
    'mouseup',
    (e) => {
      if (touch) return
      if (e.button === 0) {
        if (
          running &&
          clickOrigin &&
          e.target === canvas &&
          Math.hypot(e.clientX - clickOrigin.x, e.clientY - clickOrigin.y) <= 4
        )
          trigger = true
        clickOrigin = null
        i.fire = false
      }
      if (e.button === 2) i.aim = false
    },
    opts,
  )
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), opts)
  let moveId = -1,
    aimId = -1,
    fireId = -1,
    fireX = 0,
    fireY = 0,
    startX = 0,
    startY = 0,
    lastX = 0,
    lastY = 0
  const stick = canvas.parentElement!.querySelector<HTMLElement>('[data-stick]')
  const moveStick = (x: number, y: number) => {
    if (stick) stick.style.transform = 'translate(' + x + 'px,' + y + 'px)'
  }
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (!running || !touch || !(e.target instanceof HTMLElement)) return
      if (e.target.dataset.action !== 'pause' && (m.transforming || consumeSkip())) return
      switch (e.target.dataset.action) {
        case 'jump':
          i.jump = true
          return
        case 'torch':
          i.light = true
          return
        case 'fire':
          fireId = e.pointerId
          fireX = e.clientX
          fireY = e.clientY
          trigger = i.fire = true
          return
        case 'swap':
          cycle()
          return
        case 'aim':
          if (m.selected === 'knife') i.thrust = true
          else i.aim = !i.aim
          return
        case 'grenade':
          i.grenade = true
          return
        case 'reload':
          i.reload = true
          return
        case 'use':
          i.interact = true
          return
        case 'pause':
          pause()
          return
      }
      if (e.target !== canvas) return
      if (!m.range && e.clientX < canvas.clientWidth * 0.4 && moveId < 0) {
        moveId = e.pointerId
        startX = e.clientX
        startY = e.clientY
      } else if (aimId < 0) {
        aimId = e.pointerId
        lastX = e.clientX
        lastY = e.clientY
      }
    },
    opts,
  )
  window.addEventListener(
    'pointermove',
    (e) => {
      if (!running || !touch) return
      if (e.pointerId === moveId) {
        const dx = e.clientX - startX,
          dy = e.clientY - startY
        i.right = clamp(dx / 38, -1, 1)
        i.forward = clamp(-dy / 38, -1, 1)
        i.sprint = dy < -56
        moveStick(i.right * 29, -i.forward * 29)
      }
      if (e.pointerId === aimId) {
        look(e.clientX - lastX, e.clientY - lastY)
        lastX = e.clientX
        lastY = e.clientY
      } else if (e.pointerId === fireId) {
        look(e.clientX - fireX, e.clientY - fireY)
        fireX = e.clientX
        fireY = e.clientY
      }
    },
    opts,
  )
  function release(e: PointerEvent) {
    if (e.pointerId === moveId) {
      moveId = -1
      i.right = i.forward = 0
      i.sprint = false
      moveStick(0, 0)
    }
    if (e.pointerId === aimId) aimId = -1
    if (e.pointerId === fireId) {
      fireId = -1
      i.fire = false
    }
  }
  window.addEventListener('pointerup', release, opts)
  window.addEventListener('pointercancel', release, opts)
  window.addEventListener('blur', pause, opts)
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) pause()
    },
    opts,
  )
  window.addEventListener(
    'resize',
    () => {
      if (running) resize()
    },
    opts,
  )
  canvas.addEventListener(
    'webglcontextlost',
    () => {
      stop()
      audio.pause()
      change('error')
    },
    opts,
  )
  return {
    start,
    resetRange,
    pause,
    title() {
      stop()
      audio.dispose()
    },
    mute: (value: boolean) => audio.mute(value),
    dispose() {
      stop()
      abort.abort()
      world.dispose()
      renderer.dispose()
      audio.dispose()
    },
  }
}
