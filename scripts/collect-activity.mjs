import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readCodexAccount } from './codex-account.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const activityFile = join(root, '.local/ai-activity.json')
const timezone = 'America/Los_Angeles'
const localTools = ['claude', 'antigravity']

function readHistory() {
  const result = spawnSync('python3', ['-I', '-B', join(root, 'scripts/usage_history.py')], {
    cwd: root, encoding: 'utf8', timeout: 780_000, maxBuffer: 16 * 1024 * 1024,
  })
  if (result.status !== 0) {
    throw new Error('Usage history unavailable. Check Python 3.9+, SSH connectivity and log access.')
  }
  if (result.stderr.trim()) console.warn('Reader warning. Some recent requests may still be pending.')
  const report = JSON.parse(result.stdout)
  if (!localTools.every(k => Array.isArray(report[k]))) throw new Error('Missing usage history.')
  if (report.sshCached) console.warn('Using the last saved SSH counts from', report.sshUpdatedAt)
  for (const tool of localTools) {
    const { mac, ssh, overlap, unique } = report.audit[tool]
    console.log(tool, 'requests on Mac', mac, 'on SSH', ssh, 'overlapping', overlap, 'distinct', unique)
  }
  return report
}

export function mergeActivity(previous, reports, now = new Date()) {
  if (previous !== undefined && (![1, 2].includes(previous?.version) || previous.timezone !== timezone || !Array.isArray(previous.days))) {
    throw new Error('Existing activity history has an incompatible version or timezone.')
  }

  const days = new Map()
  function record(date, source, count) {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date ||
        !Number.isSafeInteger(count) || count < 0) {
      throw new Error(`Invalid daily total for ${source}.`)
    }
    if (!count) return
    const day = days.get(date) ?? { date, claude: 0, codex: 0, antigravity: 0 }
    day[source] = Math.max(day[source], count)
    days.set(date, day)
  }
  // Once request IDs are archived, re-aggregate from the ledger. A day-level
  // maximum could otherwise keep an earlier partial request on the wrong day.
  if (reports.sshUpdatedAt !== undefined &&
      (typeof reports.sshUpdatedAt !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(reports.sshUpdatedAt) ||
       !Number.isFinite(Date.parse(reports.sshUpdatedAt)))) throw new Error('Invalid SSH sync time.')
  if (previous?.sshUpdatedAt && !reports.sshUpdatedAt) throw new Error('Missing saved SSH history.')
  for (const source of localTools) {
    if (!reports.sshUpdatedAt) {
      for (const day of previous?.days ?? []) record(day.date, source, day[source])
    }
    // totalTokens already handles each tool's cache and reasoning conventions.
    for (const { date, totalTokens } of reports[source]) record(date, source, totalTokens)
  }
  // The account is authoritative for Codex, including corrections to older days.
  // Never add local usage or take the maximum with v1 local estimates.
  for (const { date, totalTokens } of reports.codex) record(date, 'codex', totalTokens)
  return {
    version: 2,
    timezone,
    updatedAt: now.toISOString(),
    ...(reports.sshUpdatedAt && { sshUpdatedAt: reports.sshUpdatedAt }),
    days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
  }
}

export async function collectActivity() {
  let previous
  try {
    previous = JSON.parse(readFileSync(activityFile, 'utf8'))
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error('Could not read the saved activity history.')
  }
  // Archive both readers even when the account service is temporarily down.
  const history = readHistory()
  const { daily } = await readCodexAccount()
  const reports = { ...history, codex: daily }
  const activity = mergeActivity(previous, reports)
  if (!activity.days.length) throw new Error('No recorded activity found. Check local log access.')

  mkdirSync(dirname(activityFile), { recursive: true, mode: 0o700 })
  const temporary = `${activityFile}.${process.pid}.tmp`
  writeFileSync(temporary, JSON.stringify(activity) + '\n', { mode: 0o600 })
  renameSync(temporary, activityFile)
  return activity
}

if (existsSync(process.argv[1]) && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const { days } = await collectActivity()
  for (const source of [...localTools, 'codex']) {
    console.log(`${source}: ${days.filter(day => day[source] > 0).length} active days`)
  }
}
