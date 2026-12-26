# AI activity

Use Node 20 and Python 3.9+ with a time zone database. Run `npm ci` in
the project root. The readers use the Python standard library. Claude Code
and Antigravity are collected from request records on the Mac and an optional
SSH host. Codex uses the logged-in CLI's
[account/usage/read](https://learn.chatgpt.com/docs/app-server#7-token-usage-chatgpt)
and needs network access. The scripts never read login credentials.

## Preview

- `npm run activity` reads these sources and writes the daily totals to
  `.local/ai-activity.json` and a preview at `public/ai-activity.json`.
- `npm run dev` serves the preview at [AI Activity](http://localhost:3000/#activity).
- `npm run test:activity` tests aggregation and publishing using a temporary
  local Git repository. The tests use synthetic counts.

Both JSON files are ignored by Git. A local static build copies the preview
into `out/`, so review that directory before sharing a build. The public
GitHub Pages workflow builds from a clean checkout.

## Request history and SSH

To include one SSH machine, put its existing OpenSSH alias on a single line in
`.local/activity-ssh-host`. The machine needs Python 3.8+ and noninteractive
SSH with an already verified host key. Removing this file stops further SSH
reads and preserves the previously saved counts.

Each sync runs the readers from stdin on the host. They examine the current
user's Claude Code JSONL and Antigravity SQLite usage metadata. They return
hashed request identifiers, timestamps and counts. Nothing is installed on
the server. The implementation follows the accounting conventions of
[ccusage](https://github.com/ccusage/ccusage/tree/v20.1.4/rust/adapters).
Pending SQLite changes in an active write-ahead log can appear on a later sync.

The private `.local/usage-history.json.gz` stores those counts, opaque keys
and which sources reported a request. Each sync loads this archive first.
Keep it for later syncs, even if old session files have expired. Claude uses
the request and message ID pair. Antigravity merges records with a shared
response, provider or client message ID. Repeated cumulative snapshots of a
request count once, using the largest observed total. Two independent requests
on the same day with equal counts remain distinct.

Each sync also regenerates `.local/claude-90d.csv` and
`.local/claude-history.csv`. Both use Pacific dates, include today and fill days
with no recorded use with a zero. They summarize the available logs, including
reported cache reads. They are independent of Anthropic's organization spend
reports. Other computers, unrecorded requests or logs deleted before the first
sync can be missing. CSV files are exports. Reload the request archive to
preserve deduplication.

If the SSH host goes offline after a successful sync, the collector uses its
saved requests, records fresh local usage, and keeps the last successful SSH
timestamp in the chart. If the initial connection or local readers fail, the
website retains the previous snapshot. If the Codex service fails, the private
archive still refreshes. The website waits for the next successful sync.
Codex dates and totals come from its account report. A mismatch with its
lifetime total produces a warning. The service does not document the time
zone of its date labels.

Today, 7D, 30D, 90D and 365D end on the current Pacific calendar day, inclusive.
The summary and daily chart follow the selected period and tool. The calendar
always shows 365 days, with older days outside the selection dimmed. Intensity
uses quartiles of nonzero days for the selected tool. A blank day means no
recorded use. Dates after the last sync are marked pending, with Codex counts
shown separately if the account has already reported that date. Today only
includes usage available at the last sync. The page rechecks the date each
minute and refreshes the snapshot hourly without contacting any provider.

## Daily updates on macOS

Run one of these commands in the repository root. Each mode replaces the
same user LaunchAgent, `io.github.chjwon.ai-activity`. It runs at 09:15 in the
Mac's local time zone while signed in. Reinstall it if Node or the repository
moves. The local log is `.local/activity.log`.

| Command | Effect |
| --- | --- |
| `npm run activity:schedule -- local` | Refresh the preview on this Mac without publishing. |
| `npm run activity:schedule -- remove` | Uninstall the schedule and preserve local history. |
| `npm run activity:schedule -- publish` | Collect daily and publish the totals publicly. |

## Public mode

Enable this only when the daily counts are approved for publication. Run
`npm run activity -- --publish` for the first upload, then install the
`publish` schedule. Both need noninteractive SSH write access to the
portfolio repository. No provider API keys or hosted runners are required.

Public mode sends one file, `ai-activity.json`, to the separate
`activity-data` branch of `chjwon/chjwon.github.io`. The snapshot contains
version, timezone, update times and daily numbers for each tool. The publisher
builds an isolated tree, preserves local history and refuses unrelated files
or non-fast-forward updates. Each Pages build copies the already published
file from that branch into `out/ai-activity.json`. The Pages workflow never
reads the local preview.
The live site loads the deployed copy and checks the GitHub Contents API for
newer counts in parallel. If the API fails, it tries GitHub Raw. It keeps the
newest valid snapshot on screen during outages and retries after 15 seconds,
then after progressively longer intervals up to five minutes. A successful
refresh restores the hourly schedule. Daily updates still require no changes
to main or redeployment. Counts remain in public Git history after the
schedule is stopped.
