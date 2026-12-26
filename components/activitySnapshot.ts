export const toolIds = ['claude', 'codex', 'antigravity'] as const
export type Tool = typeof toolIds[number]
export type Day = { date: string } & Record<Tool, number>
export type Snapshot = { updatedAt: string; sshUpdatedAt?: string; days: Day[] }

const bundled = '/ai-activity.json'
const contents = 'https://api.github.com/repos/chjwon/chjwon.github.io/contents/ai-activity.json?ref=activity-data'
const raw = 'https://raw.githubusercontent.com/chjwon/chjwon.github.io/activity-data/ai-activity.json'

async function read(url: string, signal: AbortSignal): Promise<Snapshot> {
  const controller = new AbortController()
  const abort = () => controller.abort()
  const timer = setTimeout(abort, 5_000)
  signal.addEventListener('abort', abort, { once: true })
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: url === contents ? { Accept: 'application/vnd.github.raw+json' } : undefined,
      cache: url === bundled ? 'no-store' : 'default',
    })
    if (!response.ok) throw new Error('Activity unavailable')
    const data = await response.json()
    if (data.version !== 2 || data.timezone !== 'America/Los_Angeles' ||
      (data.sshUpdatedAt !== undefined && !Number.isFinite(Date.parse(data.sshUpdatedAt))) ||
      !Number.isFinite(Date.parse(data.updatedAt)) || !Array.isArray(data.days) || !data.days.length ||
      !data.days.every((day: Day) => /^\d{4}-\d\d-\d\d$/.test(day.date) &&
        toolIds.every(id => Number.isSafeInteger(day[id]) && day[id] >= 0))) {
      throw new Error('Invalid activity data')
    }
    return data
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', abort)
  }
}

// A late response from the deployed copy must never roll back a daily refresh.
export function newerSnapshot(current: Snapshot | null | undefined, next: Snapshot) {
  return current && Date.parse(current.updatedAt) >= Date.parse(next.updatedAt) ? current : next
}

export async function refreshActivity(published: boolean, signal: AbortSignal, show: (data: Snapshot) => void) {
  if (signal.aborted) return false
  const accept = (snapshot: Snapshot) => { if (!signal.aborted) show(snapshot) }
  // Previews read only the local file. Pages gets a copy from the public branch
  // at deploy time and checks for newer daily totals in parallel.
  const copy = read(bundled, signal).then(accept)
  if (!published) return copy.then(() => true, () => false)

  const live = read(contents, signal).catch(error => {
    if (signal.aborted) throw error
    return read(raw, signal)
  }).then(accept)
  const [, result] = await Promise.allSettled([copy, live])
  return result.status === 'fulfilled'
}
