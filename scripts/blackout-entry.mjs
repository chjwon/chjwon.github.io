// Exercise the exported game, including the chapter picker, canvas and input
// handlers. Use a local static server so requests still use the browser cache.
import { chromium, firefox } from 'playwright-core'
import assert from 'node:assert/strict'

const origin = new URL(process.env.BLACKOUT_ORIGIN ?? 'http://127.0.0.1:8000')
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname))
const pageURL = new URL('/games/seoul-blackout/', origin)
// Opt in to controlled timing on both sides of the first 3D frame.
// Narrow benchmarks keep 24 subsequent intervals to include the coach
// passenger and reflected wrecks that arrive after the opening models.
const route = process.env.BLACKOUT_ENTRY_ROUTE ?? 'all'
const device = process.env.BLACKOUT_ENTRY_INPUT ?? 'keyboard'
assert.ok(['all', 'direct', 'saved', 'dwell'].includes(route))
assert.ok(['keyboard', 'mouse', 'touch'].includes(device))
const frames = route === 'all' ? 8 : 24
const split = route !== 'all' || process.env.BLACKOUT_ENTRY_PHASES === '1'
const trace = process.env.BLACKOUT_ENTRY_TRACE === '1'
// Firefox reports uninitialized render-target reads even when the shader
// would skip that branch, e.g. during the first unarmed frame of a cut.
const engine = process.env.BLACKOUT_ENTRY_BROWSER ?? 'chrome'
assert.ok(['chrome', 'firefox'].includes(engine))
const browser = engine === 'firefox'
  ? await firefox.launch()
  : await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })

// Record the HUD write, not a Playwright round trip or an estimate of display latency.
function observeEntry({ trace, phase, device, frames, route }) {
  if (route === 'saved') {
    localStorage.setItem('sb-briefing-v1', '1')
    localStorage.setItem('sb-settings-v1', JSON.stringify({
      campaign: 2, chapter: 4, ko: true, muted: false, sensitivity: 1, difficulty: 'standard', quality: 'auto',
    }))
  }
  const context = CanvasRenderingContext2D.prototype
  const fill = context.fillText
  let started = 0
  let firstDraw = 0
  // An intro attribute alone does not mean the first frame has drawn.
  // Observe the submit to the default framebuffer, not an offscreen pass.
  if (phase) {
    const gl = WebGL2RenderingContext.prototype
    const targets = new WeakMap()
    const bind = gl.bindFramebuffer
    gl.bindFramebuffer = function (target, buffer) {
      const result = bind.call(this, target, buffer)
      if (target !== this.READ_FRAMEBUFFER) targets.set(this, buffer)
      return result
    }
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
      const draw = gl[name]
      gl[name] = function (...args) {
        const result = draw.apply(this, args)
        if (started && !firstDraw && !targets.get(this) && this.canvas.closest?.('main[data-playing=true]')) {
          firstDraw = performance.now()
          if (phase === 'after') queueMicrotask(() => window.skipAndFire())
        }
        return result
      }
    }
    if (phase === 'before') {
      new MutationObserver(() => {
        if (started && !window.entry && document.querySelector('main[data-playing=true] canvas[data-intro]'))
          window.skipAndFire()
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-intro', 'data-playing'] })
    }
  }
  // CPU time inside selected WebGL calls. A driver can block on an earlier
  // command here. Do not attribute the wait to shader compilation alone.
  if (trace) {
    const gl = WebGL2RenderingContext.prototype
    for (const name of [
      'shaderSource', 'compileShader', 'linkProgram', 'getProgramInfoLog', 'getShaderInfoLog',
      'getProgramParameter', 'getActiveUniform', 'getActiveAttrib', 'getUniformLocation', 'getAttribLocation',
      'bufferData', 'texImage2D', 'texSubImage2D', 'drawElements', 'drawArrays', 'drawElementsInstanced',
    ]) {
      const call = gl[name]
      gl[name] = function (...args) {
        const sample = window.entry
        if (!sample || sample.hud) return call.apply(this, args)
        const start = performance.now()
        const result = call.apply(this, args)
        const elapsed = performance.now() - start
        const stats = (sample.webgl[name] ??= { calls: 0, total: 0, longest: 0 })
        stats.calls++
        stats.total += elapsed
        stats.longest = Math.max(stats.longest, elapsed)
        return result
      }
    }
  }
  window.addEventListener('click', (event) => {
    const label = event.target.closest('button')?.innerText
    if (label === '임무 시작' || label === '작전 투입') {
      firstDraw = 0
      started = performance.now()
      window.entry = undefined
    }
  }, true)
  context.fillText = function (text, ...args) {
    const sample = window.entry
    if (sample && this.textAlign === 'right' && this.canvas.closest('main[data-playing=true]')) {
      if (text === '28') sample.extra = true
      if (text === '29' && !sample.hud) {
        sample.hud = performance.now()
        if (phase) sample.firstDraw = firstDraw
        requestAnimationFrame(() => {
          let last = performance.now()
          sample.next = last
          const frame = () => {
            const now = performance.now()
            sample.intervals.push(now - last)
            last = now
            if (sample.intervals.length < frames) requestAnimationFrame(frame)
          }
          requestAnimationFrame(frame)
        })
      }
    }
    return fill.call(this, text, ...args)
  }
  window.skipAndFire = () => {
    if (window.entry) throw new Error('Duplicate skip and fire')
    window.entry = { started, trigger: performance.now(), intervals: [], extra: false }
    if (trace) window.entry.webgl = {}
    // Two separate presses. The first skips the film and the second
    // must fire exactly once, even if both precede the first animation.
    if (device === 'touch') {
      const button = document.querySelector('button[data-action="fire"]')
      for (const pointerId of [8, 9]) {
        for (const type of ['pointerdown', 'pointerup'])
          button.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', pointerId }))
      }
      return
    }
    if (device === 'mouse') {
      const canvas = document.querySelector('main canvas')
      for (let press = 0; press < 2; press++) {
        for (const type of ['mousedown', 'mouseup'])
          canvas.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0 }))
      }
      return
    }
    for (const [code, key] of [['Space', ' '], ['KeyF', 'f']]) {
      for (const type of ['keydown', 'keyup'])
        document.dispatchEvent(new KeyboardEvent(type, { code, key, bubbles: true, cancelable: true }))
    }
  }
}

async function measure(delay, phase) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: device === 'touch', locale: 'ko-KR' })
  const failures = []
  page.on('pageerror', (error) => failures.push(error.message))
  page.on('console', (message) => {
    const text = message.text()
    if (message.type() === 'error' || /Could not load |INVALID_|WebGL warning: .*lazy initialization/i.test(text))
      failures.push(text)
  })
  page.on('response', (response) => {
    if (response.status() >= 400) failures.push(response.url())
  })
  page.setDefaultTimeout(20000)
  await page.addInitScript(observeEntry, { trace, phase, device, frames, route })
  await page.goto(pageURL.href)
  const button = (name) => page.getByRole('button', { name, exact: true }).last()
  await button('임무 시작').waitFor()
  const chapters = route === 'saved' ? [4] : route === 'direct' ? [1, 4] : [1, 2, 3, 4, 5]
  for (const chapter of chapters) {
    if (route !== 'saved') await page.getByLabel('챕터 선택').locator('button').nth(chapter - 1).click()
    if (route === 'dwell' && chapter === 4) await page.waitForTimeout(250)
    await button('임무 시작').click()
    if (chapter === 1) await button('작전 투입').click()
    if (!phase) {
      await page.waitForFunction(() => document.querySelector('canvas[data-intro]') !== null)
      if (delay) await page.waitForTimeout(delay)
      await page.evaluate(() => window.skipAndFire())
    }
    await page.waitForFunction((count) => window.entry?.intervals.length === count, frames)
    const { trigger, hud, next, started, intervals, extra, webgl, firstDraw } = await page.evaluate(() => window.entry)
    assert.ok(started > 0 && started <= trigger && trigger <= hud && next >= hud)
    if (phase) {
      assert.ok(firstDraw >= started && firstDraw <= hud)
      assert.ok(phase === 'before' ? trigger < firstDraw : trigger >= firstDraw)
    }
    assert.ok(!extra, 'One press must use only one round')
    assert.deepEqual(failures, [])
    const ms = (time) => Math.round(time * 10) / 10
    if (trace) {
      assert.ok(webgl.drawElements || webgl.drawArrays, 'First shot should submit a frame')
      for (const stats of Object.values(webgl)) {
        stats.total = ms(stats.total)
        stats.longest = ms(stats.longest)
      }
    }
    console.log(JSON.stringify({
      [engine]: browser.version(), chapter, delay, phase, route, device,
      startToFirstDraw: phase ? ms(firstDraw - started) : undefined,
      startToSkip: ms(trigger - started),
      triggerToHUD: ms(hud - trigger), startToHUD: ms(hud - started),
      nextFrame: ms(next - trigger), intervals: intervals.map(ms), webgl,
    }))
    await page.keyboard.press('p')
    await button('타이틀로 돌아가기').click()
  }
  await page.close()
  assert.deepEqual(failures, [])
}

try {
  if (split) {
    await measure(0, 'before')
    if (route === 'all') await measure(0, 'after')
  } else {
    await measure(0)
    await measure(1250)
  }
} finally {
  await browser.close()
}
