import { strict as assert } from 'node:assert'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { test } from 'node:test'
import { readCodexAccount } from './codex-account.mjs'

// No real CLI or account access. Simulate the app-server over paired streams.
function simulate(reply, timeoutMs = 500) {
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(), stdout: new PassThrough(), exitCode: null, signalCode: null,
    kill(signal = 'SIGTERM') {
      this.signalCode = signal
      this.stdout.end()
      queueMicrotask(() => this.emit('close'))
    },
  })
  const sent = [], warnings = []
  const respond = message => child.stdout.write(JSON.stringify(message) + '\n')
  child.stdin.on('data', chunk => {
    const request = JSON.parse(chunk.toString())
    sent.push(request)
    if (request.method === 'initialize') {
      respond({ method: 'notification', params: { ignored: 'private' } })
      respond({ id: 1, result: {} })
    }
    if (request.method === 'account/usage/read') reply(respond, child)
  })
  const usage = readCodexAccount({ spawn: () => child, timeoutMs, warn: message => warnings.push(message) })
  return { child, sent, usage, warnings }
}

const day = { startDate: '2026-12-24', tokens: 5_000_000_000, ignored: 'private' }

test('reads only account usage, strips extra fields and retains original dates and zeroes', async () => {
  const { usage, sent, child, warnings } = simulate(send => send({
    id: 2, result: {
      summary: { lifetimeTokens: 6_000_000_000, private: true },
      dailyUsageBuckets: [day, { startDate: '2026-12-23', tokens: 0 }],
    },
  }))
  assert.deepEqual(await usage, {
    daily: [
      { date: '2026-12-23', totalTokens: 0 },
      { date: '2026-12-24', totalTokens: 5_000_000_000 },
    ],
    lifetimeTokens: 6_000_000_000,
  })
  assert.deepEqual(sent.map(r => r.method), ['initialize', 'initialized', 'account/usage/read'])
  assert.equal(sent[0].params.capabilities.experimentalApi, true)
  assert.equal(child.signalCode, 'SIGTERM')
  assert.ok(child.stdin.writableEnded)
  assert.deepEqual(warnings, ['Codex daily totals differ from the lifetime summary. Using reported dates only.'])
})

test('matching account and daily usage needs no warning', async () => {
  const { usage, warnings } = simulate(send => send({
    id: 2, result: { summary: { lifetimeTokens: day.tokens }, dailyUsageBuckets: [day] },
  }))
  await usage
  assert.deepEqual(warnings, [])
})

test('the lifetime summary is optional', async () => {
  const { usage } = simulate(send => send({ id: 2, result: { dailyUsageBuckets: [day] } }))
  assert.equal((await usage).lifetimeTokens, null)
})

test('rejects duplicate or impossible dates, missing or unsafe values and empty data', async () => {
  for (const rows of [
    undefined, [], [null], [day, day], [{ ...day, tokens: 0 }],
    [{ ...day, startDate: '2026-02-29' }], [{ ...day, startDate: '2026-12-24T00:00:00Z' }],
    ...[-1, 0.5, Number.MAX_SAFE_INTEGER + 1, '1', null].map(tokens => [{ ...day, tokens }]),
  ]) {
    const { usage, child } = simulate(send => send({ id: 2, result: { dailyUsageBuckets: rows } }))
    await assert.rejects(usage, /invalid or empty/)
    assert.equal(child.signalCode, 'SIGTERM')
  }
  const badSummary = { dailyUsageBuckets: [day], summary: { lifetimeTokens: -1 } }
  await assert.rejects(simulate(send => send({ id: 2, result: badSummary })).usage, /invalid or empty/)
})

test('sanitizes CLI failures, timeouts, malformed responses and unexpected exits', async () => {
  const unavailable = { message: 'Codex account usage is unavailable.' }
  await assert.rejects(readCodexAccount({ spawn: () => { throw new Error('private') } }), unavailable)
  await assert.rejects(simulate(send => send({ id: 2, error: { message: 'private' } })).usage, unavailable)
  await assert.rejects(simulate((_, child) => child.stdout.write('private\n')).usage, unavailable)
  await assert.rejects(simulate((_, child) => child.stdout.end()).usage, /exited before responding/)
  const timeout = simulate(() => {}, 15)
  await assert.rejects(timeout.usage, /timed out/)
  assert.equal(timeout.child.signalCode, 'SIGTERM')
})
