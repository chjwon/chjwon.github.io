import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const path = new URL('../src/app/games/dreamfall/mobileDisplay.ts', import.meta.url)
const { outputText } = ts.transpileModule(await readFile(path, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
})

function phone({ webkit = false, navigator = {}, enabled = true } = {}) {
  const api = {}
  const root = new EventTarget()
  const document = new EventTarget()
  const trace = []
  const screen = {
    orientation: {
      lock: async (direction) => trace.push(direction),
      unlock: () => trace.push('unlock'),
    },
  }
  const change = (element) => {
    document[webkit ? 'webkitFullscreenElement' : 'fullscreenElement'] = element
    document.dispatchEvent(new Event(webkit ? 'webkitfullscreenchange' : 'fullscreenchange'))
  }
  const request = () => {
    trace.push('request')
    change(root)
  }
  root[webkit ? 'webkitRequestFullscreen' : 'requestFullscreen'] = request
  document[webkit ? 'webkitExitFullscreen' : 'exitFullscreen'] = () => change(null)
  document[webkit ? 'webkitFullscreenEnabled' : 'fullscreenEnabled'] = enabled
  runInNewContext(outputText, {
    exports: api,
    document,
    screen,
    navigator,
    matchMedia: () => ({ matches: false }),
  })
  const display = api.mountMobileDisplay(root, (mode) => trace.push(mode))
  return { ...display, root, trace, screen, change, request }
}

test('each launch uses the tap immediately, then locks landscape only after entering fullscreen', () => {
  const { trace, handle, dispose } = phone()
  handle('sound')
  assert.deepEqual(trace, ['ready'])
  for (const action of ['new', 'continue', 'level', 'replay']) {
    trace.length = 0
    handle(action)
    handle('pause')
    handle('back')
    handle('title')
    assert.deepEqual(trace, ['request', 'active', 'landscape', 'ready', 'unlock'])
  }
  dispose()
})

test('system exit and manual exit release orientation and stay windowed until a manual retry', () => {
  const { handle, change, trace, dispose } = phone({ webkit: true })
  handle('level')
  change(null)
  handle('level')
  assert.deepEqual(trace, ['ready', 'request', 'active', 'landscape', 'ready', 'unlock'])
  handle('fullscreen')
  handle('fullscreen')
  handle('level')
  assert.deepEqual(trace.slice(6), ['request', 'active', 'landscape', 'ready', 'unlock'])
  dispose()
})

test('denied fullscreen can be retried and a rejected orientation lock does not exit fullscreen', async () => {
  const { root, handle, trace, screen, request, dispose } = phone()
  root.requestFullscreen = () => Promise.reject(new Error('Blocked'))
  handle('new')
  await setImmediate()
  assert.equal(trace.at(-1), 'blocked')
  root.requestFullscreen = request
  screen.orientation.lock = () => Promise.reject(new Error('Unavailable'))
  handle('fullscreen')
  assert.equal(trace.at(-1), 'active')
  dispose()
  assert.equal(trace.at(-1), 'unlock')
})

test('unsupported and home-screen browsers can start without requesting fullscreen', () => {
  const safari = phone({ enabled: false, navigator: { standalone: false } })
  safari.handle('new')
  assert.deepEqual(safari.trace, ['ios'])
  safari.dispose()
  const app = phone({ navigator: { standalone: true } })
  app.handle('continue')
  app.dispose()
  assert.deepEqual(app.trace, ['standalone', 'landscape', 'unlock'])
})
