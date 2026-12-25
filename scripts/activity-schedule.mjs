import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const mode = process.argv[2]
if (process.platform !== 'darwin' || !['local', 'publish', 'remove'].includes(mode)) {
  throw new Error('On macOS use npm run activity:schedule -- local, publish, or remove.')
}
const label = 'io.github.chjwon.ai-activity'
const domain = 'gui/' + process.getuid()
const folder = join(homedir(), 'Library/LaunchAgents')
const plist = join(folder, label + '.plist')
const root = fileURLToPath(new URL('../', import.meta.url))
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const args = [process.execPath, join(root, 'scripts/activity.mjs')]
if (mode === 'publish') args.push('--publish')
const log = escape(join(root, '.local/activity.log'))

if (spawnSync('launchctl', ['print', domain + '/' + label]).status === 0) {
  execFileSync('launchctl', ['bootout', domain + '/' + label])
}
if (mode === 'remove') {
  rmSync(plist, { force: true })
  console.log('Activity schedule removed.')
} else {
  mkdirSync(folder, { recursive: true })
  mkdirSync(join(root, '.local'), { recursive: true, mode: 0o700 })
  writeFileSync(plist, `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>Label</key><string>${label}</string>
  <key>ProgramArguments</key>
  <array>${args.map(arg => '<string>' + escape(arg) + '</string>').join('')}</array>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string></dict>
  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>9</integer><key>Minute</key><integer>15</integer></dict>
  <key>StandardOutPath</key><string>${log}</string>
  <key>StandardErrorPath</key><string>${log}</string>
</dict>
</plist>\n`, { mode: 0o600 })
  execFileSync('plutil', ['-lint', plist])
  execFileSync('launchctl', ['bootstrap', domain, plist])
  console.log('Activity schedule installed at 09:15 Mac local time. Mode:', mode)
}
