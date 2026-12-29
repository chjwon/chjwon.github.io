// Exercise the exported game's actual input handlers. Observe the painted
// boot status without patching the game bundle or stepping the simulation.
import assert from 'node:assert/strict'
import { chromium, firefox, webkit } from 'playwright-core'

const origin = new URL(process.env.BLACKOUT_ORIGIN ?? 'http://127.0.0.1:8000')
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname))
const engine = process.env.BLACKOUT_ENTRY_BROWSER ?? 'chrome'
assert.ok(['chrome', 'firefox', 'webkit'].includes(engine))
const browser = engine === 'chrome'
  ? await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
  : await (engine === 'firefox' ? firefox : webkit).launch()

function observe({ touch }) {
  localStorage.setItem('sb-briefing-v1', '1')
  localStorage.setItem('sb-settings-v1', JSON.stringify({
    campaign: 2, chapter: 5, ko: true, muted: true, sensitivity: 1, difficulty: 'standard', quality: 'low',
  }))
  const labels = ['부츠 준비', '공중 점프 가능', '착지 시 충전']
  const events = window.footing = []
  const context = CanvasRenderingContext2D.prototype
  const original = context.fillText
  context.fillText = function (label, ...args) {
    const state = labels.indexOf(label)
    if (state >= 0 && events.at(-1) !== state) events.push(state)
    return original.call(this, label, ...args)
  }
  window.pair = (pause) => {
    // Same event-loop task, two separate down/up edges.
    for (const pointerId of [7, 8]) {
      if (touch) {
        const button = document.querySelector('button[data-action="jump"]')
        for (const type of ['pointerdown', 'pointerup'])
          button.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', pointerId }))
      } else {
        for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code: 'Space' }))
      }
    }
    if (pause) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }))
  }
}

try {
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      hasTouch: touch,
      viewport: touch ? { width: 844, height: 390 } : { width: 1280, height: 720 },
      reducedMotion: touch ? 'reduce' : 'no-preference',
      locale: 'ko-KR',
    })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.addInitScript(observe, { touch })
    await page.goto(new URL('/games/seoul-blackout/', origin).href)
    const button = name => page.getByRole('button', { name, exact: true }).last()
    await button('임무 시작').click()
    await page.waitForSelector('canvas[data-intro]')
    const jump = () => touch ? page.locator('button[data-action="jump"]').tap() : page.keyboard.press('Space')
    if (touch) await page.touchscreen.tap(340, 150)
    else await jump()
    await page.waitForFunction(() => window.footing[0] === 0)
    // Keyboard repeat cannot spend a boost. An ordinary single jump
    // must return to ready without ever displaying the spent status.
    if (touch) await jump()
    else {
      await page.keyboard.down('Space')
      await page.keyboard.down('Space')
      await page.keyboard.up('Space')
    }
    await page.waitForFunction(() => window.footing.length >= 3)
    assert.deepEqual(await page.evaluate(() => window.footing), [0, 1, 0])
    await page.evaluate(() => window.pair(false))
    await page.waitForFunction(() => window.footing.includes(2) && window.footing.at(-1) === 0)
    const sequence = await page.evaluate(() => window.footing)
    assert.deepEqual(sequence.slice(3).filter(x => x !== 1), [2, 0])
    await page.evaluate(() => window.pair(true))
    await button('계속하기').click()
    await page.waitForSelector('main[data-playing=true]')
    await page.evaluate(() => new Promise(resolve => {
      let left = 12
      const frame = () => --left ? requestAnimationFrame(frame) : resolve()
      requestAnimationFrame(frame)
    }))
    assert.deepEqual(await page.evaluate(() => window.footing), sequence)
    assert.deepEqual(errors, [])
    console.log(JSON.stringify({ engine, version: browser.version(), touch, sequence, cancelledOnPause: true }))
    await page.close()
  }
} finally {
  await browser.close()
}
