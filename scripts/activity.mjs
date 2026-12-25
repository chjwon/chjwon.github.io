import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { collectActivity, mergeActivity } from './collect-activity.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const remote = 'git@github.com:chjwon/chjwon.github.io.git'
const ref = 'refs/heads/activity-data'
const filename = 'ai-activity.json'

// Build a one-file tree in an isolated repository. A daily update cannot include
// staged changes, local commits, a working directory or any other local files.
export function publish(snapshot, destination = remote) {
  const dir = mkdtempSync(join(tmpdir(), 'portfolio-activity-'))
  const git = (args, input) => execFileSync('git', args, {
    cwd: dir, input, encoding: 'utf8', timeout: 60000, stdio: 'pipe',
    env: {
      HOME: process.env.HOME, PATH: process.env.PATH, SSH_AUTH_SOCK: process.env.SSH_AUTH_SOCK,
      GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: 'ssh -o BatchMode=yes',
    },
  }).trim()
  try {
    git(['init', '--quiet', '--bare'])
    const parent = git(['ls-remote', '--heads', destination, ref]).split(/\s/)[0]
    let previous
    if (parent) {
      git(['fetch', '--no-tags', '--depth=1', destination, ref])
      if (git(['ls-tree', '--name-only', parent]) !== filename) {
        throw new Error('Unexpected contents on activity-data. Refusing to overwrite them.')
      }
      previous = JSON.parse(git(['show', parent + ':' + filename]))
    }
    // Rebuild using only valid dates and counts, including days lost to log rotation.
    const reports = Object.fromEntries(['claude', 'codex', 'antigravity'].map(id => [
      id, snapshot.days.map(day => ({ date: day.date, totalTokens: day[id] })),
    ]))
    reports.sshUpdatedAt = snapshot.sshUpdatedAt
    const data = mergeActivity(previous, reports, new Date(snapshot.updatedAt))
    if (!data.days.length) throw new Error('Refusing to publish an empty snapshot.')
    const blob = git(['hash-object', '-w', '--stdin'], JSON.stringify(data) + '\n')
    const tree = git(['mktree'], '100644 blob ' + blob + '\t' + filename + '\n')
    const commit = git([
      '-c', 'user.name=Portfolio Activity', '-c', 'user.email=activity@users.noreply.github.com',
      'commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', 'Refresh daily token counts',
    ])
    git(['push', destination, commit + ':' + ref])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const snapshot = await collectActivity()
  const preview = join(root, 'public', filename)
  const tmp = preview + '.' + process.pid + '.tmp'
  writeFileSync(tmp, JSON.stringify(snapshot) + '\n', { mode: 0o600 })
  renameSync(tmp, preview)
  // Keep a running static preview up to date without rebuilding Next.js.
  const localBuild = join(root, 'out', filename)
  if (existsSync(localBuild)) {
    const buildTmp = localBuild + '.' + process.pid + '.tmp'
    copyFileSync(preview, buildTmp)
    renameSync(buildTmp, localBuild)
  }
  console.log(snapshot.updatedAt, 'Updated local chart for', snapshot.days.length, 'active days.')
  if (process.argv[2] === '--publish') {
    publish(snapshot)
    console.log('Updated activity-data.')
  }
}
