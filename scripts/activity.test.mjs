import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { publish } from './activity.mjs'

test('publish targets only the data branch, omits private fields and retains earlier totals', t => {
  const dir = mkdtempSync(join(tmpdir(), 'activity-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim()
  git('init', '--quiet', '--bare')
  const first = { date: '2026-03-02', claude: 12, codex: 5, antigravity: 0 }
  const second = { date: '2026-03-03', claude: 2, codex: 0, antigravity: 4 }
  const updatedAt = '2026-03-03T10:00:00.000Z'
  publish({ days: [{ ...first, project: 'secret' }], updatedAt }, dir)
  publish({ days: [{ ...second, id: 'secret' }], updatedAt, session: 'secret' }, dir)
  assert.equal(git('for-each-ref', '--format=%(refname)'), 'refs/heads/activity-data')
  assert.equal(git('ls-tree', '--name-only', 'activity-data'), 'ai-activity.json')
  assert.deepEqual(JSON.parse(git('show', 'activity-data:ai-activity.json')), {
    version: 2, timezone: 'America/Los_Angeles', updatedAt, days: [{ ...first, codex: 0 }, second],
  })
})
