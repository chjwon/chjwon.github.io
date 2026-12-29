import { preloadChapter as preloadModels } from './asset'
import { prepareStreetAtlas } from './boulevard-art'
import { signalOn, torchOn, shoulderSound } from './entry'
import { WebGLRenderer, type Material } from 'three'
import { createWorld } from './world'
import { crossingSeconds, introSeconds, openings, outroSeconds, reunion, reunionSeconds, shotSeconds, paneTouch } from './story'
import { createHud } from './hud'
import { fatalHit, type FatalHit } from './protection'
import {
  clamp,
  controls,
  pressJump,
  Mission,
  Checkpoints,
  weapons,
  type Gun,
  type Loadout,
  type Weapon,
  type Chapter,
  type Difficulty,
} from './mission'
import { Soundscape } from './audio'
import { crossesSweep } from './windscreen'

export type Settings = {
  largeCaptions?: boolean
  reducedFlashes?: boolean
  ko: boolean
  muted: boolean
  sensitivity: number
  quality: 'auto' | 'high' | 'low'
  chapter: Chapter
  difficulty: Difficulty
}
export type Summary = Pick<
  Mission,
  | 'time'
  | 'score'
  | 'frags'
  | 'accuracy'
  | 'recovered'
  | 'power'
  | 'difficulty'
  | 'chapter'
  | 'busHP'
  | 'hostageHP'
  | 'disarmed'
  | 'podLoss'
> & { checkpoint: boolean; fatalHit?: FatalHit }
export type Screen = 'menu' | 'paused' | 'playing' | 'range' | 'won' | 'lost' | 'recovering' | 'error'
export function createGame(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  show: (screen: Screen, result?: Summary) => void,
  initialChapter: Chapter = 1,
  onWeapon?: (weapon: Weapon) => void,
) {
  // The canvas keeps its WebGL context and pixel unpack state between chapters.
  // Keep one renderer for its lifetime and dispose only the outgoing scene.
  let screen: Screen = 'menu'
  function change(next: Screen, result?: Summary) {
    screen = next
    show(next, result)
  }
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.autoClear = false
  let world = createWorld(renderer, initialChapter)
  // Keep one generation of materials alive across a campaign transition.
  // Shared shader variants acquire their new owner during the first draw.
  // Only complete campaign equipment can travel with the player.
  const carry = new Set<Material>()
  function releasePrevious() {
    if (!carry.size) return
    for (const material of carry) material.dispose()
    carry.clear()
  }
  const hud = createHud(overlay)
  const audio = new Soundscape()
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const coarsePointer = matchMedia('(pointer: coarse)')
  let touch = coarsePointer.matches
  let settings: Settings
  let checkpoints = new Checkpoints()
  let m = new Mission('standard', initialChapter)
  let loadingUntil = 0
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
    meeting = false,
    intro = 0
  const i = controls()
  const keys = new Set<string>()
  const movement = new Set([
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'ArrowUp',
    'ArrowRight',
    'ArrowDown',
    'ArrowLeft',
    'ShiftLeft',
    'ShiftRight',
    'KeyC',
  ])
  let clickOrigin: { x: number; y: number } | null = null
  const abort = new AbortController()
  const opts = { signal: abort.signal }
  // Use separate idle slots while the title/briefing is visible. Neither
  // job draws a frame, starts sound or advances the campaign clock.
  function prepareTitle(initial: typeof world) {
    function onTitle(work: () => void) {
      const run = () => {
        if (!abort.signal.aborted && !running && screen === 'menu' && world === initial) work()
      }
      if (typeof requestIdleCallback === 'function') requestIdleCallback(run)
      else window.setTimeout(run, 40)
    }
    onTitle(() => audio.prepareWeather())
    if (initial.chapter === 4) onTitle(() => initial.prepareStreet())
    void initial.openingReady.then(() => onTitle(() => initial.primeOpening()))
    // The schoolbag and shift desk arrive after the first title pass.
    void initial.ready.then(() => onTitle(() => initial.primeFittings()))
  }
  prepareTitle(world)

  function resize() {
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight)
    world.resize(w, h, low)
    hud.resize(w, h)
  }
  function resetInput(keepMovement = false) {
    // Only continuous movement can span the bridge collapse. Keyup still
    // runs while the director owns the camera, so released keys stay up.
    if (keepMovement) keys.delete('KeyF')
    else keys.clear()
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
    releasePrevious()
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
    audio.start(m)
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
  function consumeSkip(weaponPress = false) {
    if (intro >= 1) return false
    // A separate trigger or aim press can follow the skip before the
    // next animation frame. Only an opening hands control to the player
    // immediately. Never queue fire through a reunion or a victory cut.
    if (weaponPress && skipIntro && !meeting && m.status === 'playing') return false
    skipIntro = true
    return true
  }
  function pressTrigger() {
    if (trigger) return
    trigger = true
    // A separate shot can follow the skip before the very first frame.
    // Submit that frame before the cached street models finish unpacking.
    // Leave ordinary fire and held input on the animation clock.
    if (m.chapter !== 4 || last || !skipIntro || meeting || m.status !== 'playing') return
    const pending = frame
    queueMicrotask(() => {
      // Pause, restart and context loss all cancel or replace this frame.
      if (!running || frame !== pending || !trigger || last || !skipIntro) return
      cancelAnimationFrame(pending)
      loop(performance.now())
      // Don't count the first GPU upload as a held trigger or movement.
      last = 0
    })
  }
  function finish() {
    stop()
    const { time, score, frags, accuracy, recovered, power, difficulty, chapter, busHP, hostageHP } = m
    afterAction = window.setTimeout(() => audio.pause(), 5000)
    change(m.status, {
      time,
      score,
      frags,
      accuracy,
      recovered,
      power,
      difficulty,
      chapter,
      busHP,
      hostageHP,
      disarmed: m.disarmed,
      podLoss: m.podLoss,
      fatalHit: fatalHit(m),
      checkpoint: checkpoints.available,
    })
  }
  function windscreenSound(before: number, now: number) {
    if (!world.wiping || !crossesSweep(before, now)) return
    const { position, matrixWorld } = world.camera
    const x = -position.x, z = m.busZ - 3.48 - position.z
    const distance = Math.hypot(x, 1.84 - position.y, z)
    if (distance >= 6.5) return
    const axes = matrixWorld.elements
    const pan = (x * axes[0] + z * axes[2]) / Math.max(0.5, distance)
    audio.play('wiper', pan, distance, false, false, 1, { gain: Math.min(1, (6.5 - distance) / 3.5) })
  }
  function playContacts(from: number) {
    for (let k = from; k < m.events.length; k++) {
      const event = m.events[k]
      if (event.type === 'sound') audio.contact(m, event)
    }
    return m.events.length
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
    // Hold the fade-in for the first hero assets. A skip or a slow
    // connection always gets the playable procedural scene immediately.
    if (intro === 0 && !meeting && !skipIntro && now < loadingUntil) {
      world.primeOpening()
      hud.intro(0, settings.ko, touch, m.chapter)
      frame = requestAnimationFrame(loop)
      return
    }
    if (meeting) {
      const prior = intro
      intro = skipIntro ? 1 : Math.min(1, intro + dt / reunionSeconds)
      if (skipIntro) audio.skipDialogue()
      else if (prior * reunionSeconds < 1.22 && intro * reunionSeconds >= 1.22) audio.play('umbrella', 0.22)
      if (prior < 0.5 && intro >= 0.5) hud.log.receive(m.time, reunion[1])
      if (intro < 1) {
        world.reunion(m, intro, dt)
        hud.intro(intro, settings.ko, touch, 2, false, true)
        frame = requestAnimationFrame(loop)
        return
      }
      meeting = false
      canvas.removeAttribute('data-intro')
      resetInput(true)
    }
    if (intro < 1 && m.status === 'won') {
      if (skipIntro && m.chapter === 1) audio.skipStation()
      if (skipIntro) audio.skipDialogue()
      const before = intro
      intro = skipIntro ? 1 : Math.min(1, intro + dt / outroSeconds(m.chapter))
      if (!skipIntro) {
        const length = outroSeconds(m.chapter)
        if (m.chapter === 5) {
          if (before === 0) audio.play('transfer', -0.28)
          if (before * length < shotSeconds && intro * length >= shotSeconds) audio.play('intake', -0.61)
        }
        if (m.chapter === 4 && before * length < 2.5 && intro * length >= 2.5) audio.play('pane', -0.15)
        if (world.touchingGlass() && before * length < paneTouch - 0.2 && intro * length >= paneTouch - 0.2)
          audio.play('touchGlass', -0.31)
        if (before * length < shotSeconds && intro * length >= shotSeconds && m.chapter !== 4) {
          // The driver is already inside 07. Keep the radio's squelch
          // below the steps on the metal ramp as the camera cuts in.
          audio.play('radio', 0, 0, false, false, 1, { gain: m.chapter === 3 ? 0.21 : 1 })
        }
        if (m.chapter === 5 && before * length < crossingSeconds && intro * length >= crossingSeconds) {
          audio.ward()
          audio.play('handset', 0.12)
        }
      }
      if (intro === 1) {
        hud.intro(1, settings.ko, touch, m.chapter, true)
        finish()
      } else {
        world.departure(m, intro, dt)
        if (m.chapter === 3) audio.boarding(before * crossingSeconds, intro * crossingSeconds, world.camera)
        if (world.steps?.length) audio.footfalls(world.steps, world.camera)
        hud.intro(intro, settings.ko, touch, m.chapter, true, false, world.windowShot(), m)
        frame = requestAnimationFrame(loop)
      }
      return
    }
    // With a completely cold skip, starting the report before the first
    // GL uploads could put the sound several frames ahead of the muzzle.
    const coldStart = m.time === 0 && (intro === 1 || (intro === 0 && skipIntro))
    if (intro < 1) {
      const skip = skipIntro
      const prev = intro
      intro = skip ? 1 : Math.min(1, intro + dt / introSeconds(m.chapter))
      const beat = openings[m.chapter].length
      if (m.chapter === 1) audio.stationIntro(prev * beat, intro * beat, skip)
      if (!skip) {
        if (prev * beat < 2.025 && intro * beat >= 2.025) audio.play('radio', 0, 0)
        const duration = introSeconds(m.chapter)
        const crosses = (seconds: number) => (1 - prev) * duration > seconds && (1 - intro) * duration <= seconds
        if (!reducedMotion.matches && (m.chapter === 1 || m.chapter === 5) && crosses(signalOn))
          audio.play('radio', -0.13, 0)
        if (m.chapter === 2 && crosses(torchOn)) audio.play('click', 0.12, 0)
        if (crosses(shoulderSound)) audio.play('ready', 0, 0)
      }
      if (intro < 1) {
        world.render(m, dt, 0, 0, intro, settings.ko)
        releasePrevious()
        if (m.chapter === 4) {
          const length = introSeconds(4)
          windscreenSound((prev - 1) * length, (intro - 1) * length)
        }
        hud.intro(intro, settings.ko, touch, m.chapter)
        frame = requestAnimationFrame(loop)
        return
      }
      canvas.removeAttribute('data-intro')
    }
    const priorTime = m.time
    const inCut = m.transforming
    const found = m.rescued
    const previousWeapon = m.weapon
    const fire = i.fire
    i.press = trigger
    i.fire = fire || trigger || keys.has('KeyF')
    trigger = false
    // Substep to keep ballistics and collision stable on slow displays.
    const n = Math.ceil(dt * 100)
    for (let step = 0; step < n; step++) m.tick(i, dt / n)
    i.fire = fire
    checkpoints.capture(m)
    if (inCut !== m.transforming) {
      canvas.toggleAttribute('data-intro', m.transforming)
      resetInput(true)
    }
    audio.flight(m, m.transforming ? world.camera : undefined)
    // After any intro frame, schedule even the very first confirmed shot
    // before submitting the scene. A skip by itself creates no shot.
    const played = coldStart ? 0 : playContacts(0)
    if (previousWeapon !== m.weapon) onWeapon?.(m.weapon)
    // At the shelter the reunion owns the first reply. Wait for control
    // to return before asking for walk-and-talk lines.
    const speech = m.chapter === 2 && found && m.status === 'playing' ? hud.dialogue(m) : undefined
    world.render(m, dt, swayX, swayY, 1, settings.ko, speech)
    // Skipping before the first boulevard draw can leave the rifle and
    // hands in transit. Keep their shared material programs until the
    // opening models arrive, bounded by the same cutscene deadline.
    if (m.chapter !== 4 || now >= loadingUntil) releasePrevious()
    if (world.steps?.length) audio.footfalls(world.steps, world.camera)
    if (m.chapter === 4) windscreenSound(priorTime, m.time)
    // Physical debris can also produce contact sounds during this frame.
    playContacts(played)
    if (m.chapter === 2 && !found && m.rescued && m.status === 'playing') {
      meeting = true
      intro = 0
      resetInput()
      canvas.setAttribute('data-intro', '')
      hud.log.receive(m.time, reunion[0])
      audio.play('shelter')
      hud.intro(0, settings.ko, touch, 2, false, true)
    } else hud.render(m, world.camera, settings.ko, touch, !locked && !touch)
    m.events.length = 0
    swayX *= Math.exp(-dt * 10)
    swayY *= Math.exp(-dt * 10)
    if (m.status === 'lost') return finish()
    // A victory shot, never a menu overlay on top of the last objective.
    if (m.status === 'won') {
      if (m.chapter === 3) prepareStreetAtlas(true)
      resetInput()
      intro = 0
      canvas.setAttribute('data-intro', '')
      audio.play(m.chapter === 1 ? 'train' : m.chapter === 2 ? 'knock' : 'radio', 0, 0)
    }
    frame = requestAnimationFrame(loop)
  }
  function start(
    value: Settings,
    resume: boolean,
    loadout: Loadout,
    rangeGun?: Gun,
    retry: boolean | 'checkpoint' = false,
  ) {
    if (running || screen === 'recovering') return
    clearTimeout(afterAction)
    cancelAnimationFrame(frame)
    settings = value
    if (!resume) {
      meeting = false
      intro = rangeGun || retry ? 1 : 0
      canvas.toggleAttribute('data-intro', intro < 1)
      const restored =
        retry === 'checkpoint' && !rangeGun ? checkpoints.restore(value.chapter, value.difficulty) : undefined
      if (!restored) checkpoints = new Checkpoints()
      m =
        restored ??
        (rangeGun
          ? new Mission('standard', 1, loadout, rangeGun)
          : new Mission(value.difficulty, value.chapter, loadout))
      hud.log.reset(restored?.time)
      onWeapon?.(m.weapon)
      if (m.chapter !== 4 || m.range) prepareStreetAtlas(false)
      if (world.chapter !== m.chapter || world.range !== !!m.range) {
        const kit = world.dispose(m.range || world.range ? undefined : carry, m.chapter)
        try {
          world = createWorld(renderer, m.chapter, !!m.range, kit)
        } catch (e) {
          releasePrevious()
          console.error(e)
          change('error')
          return
        }
      }
      world.clear()
      if (intro === 0) {
        loadingUntil = performance.now() + 1100
        const loadingWorld = world
        void world.openingReady.then(() => {
          if (loadingWorld === world && !retired && !abort.signal.aborted) {
            loadingUntil = 0
            if (intro === 0 && !skipIntro && running) world.primeFittings()
          }
        })
      }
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
    hud.setPreferences(!!value.largeCaptions, !!value.reducedFlashes)
    world.setReducedFlashes(!!value.reducedFlashes)
    resize()
    if (!resume && intro === 0) world.primeOpening()
    audio.mute(value.muted)
    audio.start(m, resume)
    if (resume && m.chapter === 5 && m.status === 'won' && intro * outroSeconds(5) >= crossingSeconds) audio.ward()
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
      if (!running || intro < 1 || m.transforming || touch || !e.deltaY || e.ctrlKey) return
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
      if (e.repeat) return
      if (movement.has(e.code)) {
        keys.add(e.code)
        return
      }
      if (m.transforming) return
      if (intro < 1) {
        if (!['Space', 'KeyF', 'KeyE'].includes(e.code) || consumeSkip(e.code === 'KeyF')) return
      }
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
          pressJump(i)
          break
        case 'KeyL':
          i.light = true
          break
        case 'KeyF':
          keys.add(e.code)
          pressTrigger()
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
        if (consumeSkip(true)) return
        if (locked) {
          i.fire = true
          pressTrigger()
        } else {
          // Embedded browsers can block pointer lock. Distinguish a single
          // shot on release from a left-button drag used to turn the camera.
          clickOrigin = { x: e.clientX, y: e.clientY }
        }
      }
      if (e.button === 2) {
        if (consumeSkip(true)) return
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
          pressTrigger()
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
      // The native pause button changes screens on click. Swapping the UI
      // on pointerdown can deliver that same tap to the next screen.
      if (e.target.dataset.action === 'pause' || m.transforming || consumeSkip(e.target.dataset.action === 'fire')) return
      switch (e.target.dataset.action) {
        case 'jump':
          pressJump(i)
          return
        case 'torch':
          i.light = true
          return
        case 'fire':
          fireId = e.pointerId
          fireX = e.clientX
          fireY = e.clientY
          i.fire = true
          pressTrigger()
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
  // The browser can evict a tab's GPU resources while switching apps.
  // Let Three rebuild the context, then recreate only the rendering side.
  // Simulation, cinematic time and the last checkpoint stay in memory.
  let returnScreen: Screen = 'menu'
  let recovery = 0
  let retired = false
  canvas.addEventListener(
    'webglcontextlost',
    (event) => {
      event.preventDefault()
      if (screen !== 'recovering') returnScreen = screen === 'playing' ? 'paused' : screen === 'range' ? 'menu' : screen
      stop()
      audio.pause()
      clearTimeout(recovery)
      change('recovering')
      // Release listeners while the old GL context is lost. After the
      // restore event these handles would belong to a different context.
      if (!retired) world.dispose()
      retired = true
    },
    opts,
  )
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      try {
        world = createWorld(renderer, m.chapter, !!m.range)
        world.setReducedFlashes(!!settings?.reducedFlashes)
        retired = false
        const rebuilding = world
        const finish = () => {
          if (
            abort.signal.aborted ||
            rebuilding !== world ||
            screen !== 'recovering' ||
            renderer.getContext().isContextLost()
          )
            return
          clearTimeout(recovery)
          loadingUntil = 0
          change(returnScreen)
        }
        // A stalled asset must not prevent resuming with fallback geometry.
        recovery = window.setTimeout(finish, 1800)
        void world.ready.then(finish, finish)
      } catch (error) {
        console.error(error)
        change('error')
      }
    },
    opts,
  )
  return {
    start,
    brief(active: boolean) {
      if (!active) audio.cancelBriefing()
      else if (!running && screen === 'menu') void audio.prepareBriefing()
    },
    preloadChapter(chapter: Chapter) {
      preloadModels(chapter)
      prepareStreetAtlas(chapter === 4 && (world.chapter !== 4 || world.range))
    },
    resetRange,
    transcript: () => hud.log.read(m, meeting ? 1 : intro),
    pausedCut: () => (intro < 1 ? hud.log.read(m, meeting ? 1 : intro)[0] : undefined),
    pause,
    title() {
      // Reopening chapter selection can leave less than one decode
      // interval before a street start. Use a low priority title request.
      const network = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
      prepareStreetAtlas(world.chapter !== 4 && !touch && !network?.saveData)
      screen = 'menu'
      checkpoints = new Checkpoints()
      stop()
      audio.dispose()
    },
    mute(value: boolean) {
      audio.mute(value, running ? m : undefined)
      if (!value && running && m.chapter === 5 && m.status === 'won' && intro * outroSeconds(5) >= crossingSeconds)
        audio.ward()
    },
    dispose() {
      stop()
      clearTimeout(recovery)
      abort.abort()
      prepareStreetAtlas(false)
      if (!retired) world.dispose()
      renderer.dispose()
      audio.dispose()
    },
  }
}
