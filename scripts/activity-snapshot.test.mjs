import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const source = await readFile(new URL('../components/activitySnapshot.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
})
const copy = '/ai-activity.json'
const api = 'https://api.github.com/repos/chjwon/chjwon.github.io/contents/ai-activity.json?ref=activity-data'
const raw = 'https://raw.githubusercontent.com/chjwon/chjwon.github.io/activity-data/ai-activity.json'
const saved = {
  version: 2, timezone: 'America/Los_Angeles', updatedAt: '2026-03-01T12:00:00Z',
  days: [{ date: '2026-03-01', claude: 4, codex: 2, antigravity: 0 }],
}
const fresh = { ...saved, updatedAt: '2026-03-02T12:00:00Z' }
const unavailable = { ok: false, status: 503 }
const ok = data => ({ ok: true, json: async () => data })
const pending = signal => new Promise((_, reject) => {
  signal.addEventListener('abort', () => reject(signal.reason), { once: true })
})

function load(responses, published = true) {
  const exports = {}, urls = [], shown = [], timers = new Set()
  const controller = new AbortController()
  runInNewContext(outputText, {
    exports, AbortController,
    setTimeout(fn) { timers.add(fn); return fn },
    clearTimeout(fn) { timers.delete(fn) },
    async fetch(url, { signal, headers }) {
      urls.push(url)
      if (url === api && headers?.Accept !== 'application/vnd.github.raw+json') return unavailable
      const response = responses[url]
      return typeof response === 'function' ? response(signal) : response
    },
  }, { filename: 'activitySnapshot.ts' })
  const done = exports.refreshActivity(published, controller.signal, data => {
    shown.push(exports.newerSnapshot(shown.at(-1), data))
  })
  return { done, urls, shown, controller, timers }
}

for (const [name, response] of [
  ['503', unavailable],
  ['invalid counts', ok({ ...fresh, days: [{ ...saved.days[0], claude: -1 }] })],
  ['timeout', pending],
]) {
  test(`activity falls back to Raw after API ${name}`, async () => {
    const { done, urls, shown, timers } = load({ [copy]: ok(saved), [api]: response, [raw]: ok(fresh) })
    await setImmediate()
    if (response === pending) {
      assert.deepEqual(shown, [saved])
      assert.equal(timers.size, 1)
      for (const expire of timers) expire()
    }
    assert.equal(await done, true)
    assert.deepEqual(urls, [copy, api, raw])
    assert.deepEqual(shown, [saved, fresh])
    assert.equal(timers.size, 0)
  })
}

test('a slow deployed copy cannot overwrite a newer API response', async () => {
  const later = async () => { await setImmediate(); return ok(saved) }
  const { done, urls, shown } = load({ [copy]: later, [api]: ok(fresh) })
  assert.equal(await done, true)
  assert.deepEqual(urls, [copy, api])
  assert.deepEqual(shown, [fresh, fresh])
})

test('failed live requests keep the deployed copy and signal a retry', async () => {
  const { done, shown } = load({ [copy]: ok(saved), [api]: unavailable, [raw]: unavailable })
  assert.equal(await done, false)
  assert.deepEqual(shown, [saved])
})

test('previews never contact GitHub, even without a local file', async () => {
  for (const response of [ok(saved), unavailable]) {
    const { done, urls, shown } = load({ [copy]: response }, false)
    assert.equal(await done, response.ok)
    assert.deepEqual(urls, [copy])
    assert.deepEqual(shown, response.ok ? [saved] : [])
  }
})

test('aborting the page cancels pending requests without starting a fallback', async () => {
  const { done, urls, shown, controller, timers } = load({ [copy]: pending, [api]: pending })
  controller.abort()
  assert.equal(await done, false)
  assert.deepEqual(urls, [copy, api])
  assert.deepEqual(shown, [])
  assert.equal(timers.size, 0)
})
