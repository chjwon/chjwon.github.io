import { spawn as spawnProcess } from 'node:child_process'
import { createInterface } from 'node:readline'

function validCount(n) {
  return Number.isSafeInteger(n) && n >= 0
}

// The service already assigns calendar dates. Shifting these to another
// timezone would move usage between days without knowing the request times.
function parseUsage(result, warn) {
  const lifetimeTokens = result?.summary?.lifetimeTokens ?? null
  if (!Array.isArray(result?.dailyUsageBuckets) ||
      (lifetimeTokens !== null && !validCount(lifetimeTokens))) return null

  const daily = []
  const dates = new Set()
  let sum = 0
  for (const row of result.dailyUsageBuckets) {
    const date = row?.startDate
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date ||
        dates.has(date) || !validCount(row.tokens)) return null
    dates.add(date)
    sum += row.tokens
    daily.push({ date, totalTokens: row.tokens })
  }
  if (!Number.isSafeInteger(sum) || !sum) return null
  // The service may return a shorter history than its account summary.
  // Keep the dated entries and never assign a missing balance to an arbitrary day.
  if (lifetimeTokens !== null && sum !== lifetimeTokens) {
    warn('Codex daily totals differ from the lifetime summary. Using reported dates only.')
  }
  daily.sort((a, b) => a.date.localeCompare(b.date))
  return { daily, lifetimeTokens }
}

// Use the local CLI's existing login. Neither account identifiers, raw server
// replies nor diagnostics should be included in the activity file or logs.
export async function readCodexAccount({ spawn = spawnProcess, timeoutMs = 30_000, warn = console.warn } = {}) {
  const unavailable = 'Codex account usage is unavailable.'
  let server
  try {
    server = spawn('codex', ['app-server', '--listen', 'stdio://'], { stdio: ['pipe', 'pipe', 'ignore'] })
  } catch {
    throw new Error(unavailable)
  }
  const input = createInterface({ input: server.stdout })
  let timer
  try {
    return await new Promise((resolve, reject) => {
      const fail = () => reject(new Error(unavailable))
      timer = setTimeout(() => reject(new Error('Codex account usage timed out.')), timeoutMs)
      server.on('error', fail)
      server.stdin.on('error', fail)
      input.on('error', fail)
      input.once('close', () => reject(new Error('Codex account reader exited before responding.')))

      const send = message => server.stdin.write(JSON.stringify(message) + '\n')
      let expected = 1
      input.on('line', line => {
        if (!line.trim()) return
        let message
        try {
          message = JSON.parse(line)
        } catch {
          return fail()
        }
        if (message?.id !== expected || message.method) return
        if (message.error || !message.result) return fail()
        if (expected === 1) {
          expected = 2
          send({ method: 'initialized' })
          send({ method: 'account/usage/read', id: 2 })
          return
        }
        const usage = parseUsage(message.result, warn)
        if (!usage) return reject(new Error('Codex returned invalid or empty usage data.'))
        resolve(usage)
      })
      send({
        method: 'initialize', id: 1,
        params: {
          clientInfo: { name: 'portfolio_usage', title: 'Portfolio activity', version: '1.0.0' },
          capabilities: { experimentalApi: true },
        },
      })
    })
  } finally {
    clearTimeout(timer)
    input.close()
    server.stdin.end()
    if (server.exitCode === null && server.signalCode === null) {
      server.kill()
      const force = setTimeout(() => server.kill('SIGKILL'), 1000)
      force.unref()
      server.once('close', () => clearTimeout(force))
    }
  }
}
