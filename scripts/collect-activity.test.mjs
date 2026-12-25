import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mergeActivity } from './collect-activity.mjs'

const now = new Date('2026-03-08T17:02:00Z')
const reports = {
  claude: [
    { date: '2026-03-08', totalTokens: 120, cacheReadTokens: 60, modelsUsed: ['private'] },
    { date: '2026-03-07', totalTokens: 42, project: 'private' },
  ],
  codex: [{ date: '2026-03-08', totalTokens: 80, reasoningOutputTokens: 30 }],
  antigravity: [{ date: '2026-03-07', totalTokens: 5 }],
}

test('publishes only sorted tool totals, keeping the provider-reported counts intact', () => {
  const result = mergeActivity(undefined, reports, now)
  assert.deepEqual(result, {
    version: 2,
    timezone: 'America/Los_Angeles',
    updatedAt: now.toISOString(),
    days: [
      { date: '2026-03-07', claude: 42, codex: 0, antigravity: 5 },
      { date: '2026-03-08', claude: 120, codex: 80, antigravity: 0 },
    ],
  })
})

test('local log rotation retains totals, while account corrections replace Codex estimates', () => {
  const first = mergeActivity(undefined, reports, now)
  assert.deepEqual(mergeActivity(first, reports, now), first)
  const second = mergeActivity(first, {
    claude: [],
    codex: [{ date: '2026-03-08', totalTokens: 35 }],
    antigravity: [{ date: '2026-03-08', totalTokens: 8 }, { date: '2026-03-07', totalTokens: 15 }],
  }, now)
  assert.deepEqual(second.days, [
    { date: '2026-03-07', claude: 42, codex: 0, antigravity: 15 },
    { date: '2026-03-08', claude: 120, codex: 35, antigravity: 8 },
  ])
})

test('rejects malformed dates, counts and incompatible local history', () => {
  for (const row of [
    { date: '2026-02-30', totalTokens: 5 },
    { date: '2026-03-08T00:00:00Z', totalTokens: 1 },
    { date: '2026-03-08', totalTokens: -2 },
    { date: '2026-03-08', totalTokens: '4' },
    { date: '2026-03-08', totalTokens: Number.MAX_SAFE_INTEGER + 1 },
  ]) {
    assert.throws(() => mergeActivity(undefined, { ...reports, codex: [row] }), /Invalid daily total/)
  }
  assert.throws(() => mergeActivity({ version: 1, timezone: 'UTC', days: [] }, reports), /timezone/)
})

test('v1 migration removes local Codex values, including dates outside the account report', () => {
  const local = { version: 1, timezone: 'America/Los_Angeles', days: [
    { date: '2026-03-01', claude: 45, codex: 9999, antigravity: 7 },
    { date: '2026-03-02', claude: 0, codex: 22, antigravity: 0 },
    { date: '2026-03-08', claude: 0, codex: 100, antigravity: 0 },
  ] }
  const snapshot = mergeActivity(local, reports, now)
  assert.equal(snapshot.days.reduce((sum, row) => sum + row.codex, 0), 80)
  assert.deepEqual(snapshot.days[0], { date: '2026-03-01', claude: 45, codex: 0, antigravity: 7 })
  assert.ok(!snapshot.days.some(day => day.date === '2026-03-02'))
  assert.deepEqual(mergeActivity(snapshot, reports, now), snapshot)
})

test('archived request totals are authoritative even after cross-host deduplication', () => {
  const sshUpdatedAt = '2026-03-08T17:00:00Z'
  const merged = mergeActivity(undefined, { ...reports, sshUpdatedAt }, now)
  const update = mergeActivity(merged, {
    ...reports, sshUpdatedAt, claude: [{ date: '2026-03-08', totalTokens: 89 }],
  }, now)
  assert.equal(update.sshUpdatedAt, sshUpdatedAt)
  assert.equal(update.days[0].claude, 0)
  assert.equal(update.days[1].claude, 89)
  assert.throws(() => mergeActivity(merged, reports, now), /SSH history/)
  assert.throws(() => mergeActivity(merged, { ...reports, sshUpdatedAt: 'private' }, now), /SSH sync/)
})
