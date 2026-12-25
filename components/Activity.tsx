'use client'

import { Eye } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { SectionLabel } from './Education'
import DailyTokenChart from './DailyTokenChart'

const tools = [
  { id: 'claude', label: 'Claude Code', color: 'var(--claude)' },
  { id: 'codex', label: 'Codex', color: 'var(--codex)' },
  { id: 'antigravity', label: 'Antigravity', color: 'var(--antigravity)' },
] as const

type Tool = typeof tools[number]['id']
type Filter = 'all' | Tool
type Day = { date: string } & Record<Tool, number>
type Snapshot = { updatedAt: string; sshUpdatedAt?: string; days: Day[] }

const remote = 'https://raw.githubusercontent.com/chjwon/chjwon.github.io/activity-data/ai-activity.json'
const dayMs = 86400000
const mono = 'var(--font-geist-mono), monospace'
const count = new Intl.NumberFormat('en-US')
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 })
const dateLabel = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
})
const month = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' })
const dayInLA = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Los_Angeles',
})
const syncLabel = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', dateStyle: 'medium', timeStyle: 'short',
})
const periods = [1, 7, 30, 90, 365] as const
type Period = typeof periods[number]
const filters = [{ id: 'all', label: 'All tools', color: 'var(--accent)' }, ...tools] as const

function TokenValue({ value, label, suffix = '' }: { value: number; label: string; suffix?: string }) {
  const [visible, setVisible] = useState(false)
  const id = useId()
  const container = useRef<HTMLSpanElement>(null)
  const openBeforePress = useRef(false)
  const exact = count.format(value)

  useEffect(() => {
    if (!visible) return
    function dismiss(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setVisible(false)
    }
    function cancel(event: KeyboardEvent) {
      if (event.key === 'Escape') setVisible(false)
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', cancel)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', cancel)
    }
  }, [visible])

  if (value < 1_000_000) return <span className="token-value">{exact}{suffix}</span>

  return (
    <span className="token-value" ref={container}
      onPointerLeave={event => { if (event.pointerType !== 'touch') setVisible(false) }}>
      {compact.format(value)}{suffix}
      <button type="button" className="token-eye" aria-label={`Exact token count for ${label}`}
        aria-describedby={visible ? id : undefined} aria-expanded={visible}
        onPointerEnter={event => { if (event.pointerType !== 'touch') setVisible(true) }}
        onPointerDown={() => { openBeforePress.current = visible }}
        onFocus={() => setVisible(true)}
        onBlur={() => setVisible(false)}
        onClick={event => setVisible(event.detail === 0 ? !visible : !openBeforePress.current)}>
        <Eye size={16} strokeWidth={1.7} aria-hidden />
      </button>
      {visible && (
        <span id={id} role="tooltip" className="token-tooltip"
          ref={element => {
            if (!element) return
            // Tool totals can wrap against either edge on narrow screens.
            const { left, right } = element.getBoundingClientRect()
            const shift = Math.max(10 - left, Math.min(0, window.innerWidth - right - 10))
            if (shift) element.style.translate = `${shift}px`
          }}>
          {exact} tokens
        </span>
      )}
    </span>
  )
}

function total(day: Day, filter: Filter) {
  return filter === 'all' ? day.claude + day.codex + day.antigravity : day[filter]
}

function loadSnapshot(signal: AbortSignal): Promise<Snapshot> {
  const local = window.location.hostname !== 'chjwon.github.io'
  return fetch(local ? '/ai-activity.json' : remote, { signal, cache: 'no-store' })
    .then(async response => {
      if (!response.ok) throw new Error('Activity unavailable')
      const data = await response.json()
      if (data.version !== 2 || data.timezone !== 'America/Los_Angeles' ||
        (data.sshUpdatedAt !== undefined && !Number.isFinite(Date.parse(data.sshUpdatedAt))) ||
        !Number.isFinite(Date.parse(data.updatedAt)) || !Array.isArray(data.days) ||
        !data.days.every((day: Day) => /^\d{4}-\d\d-\d\d$/.test(day.date) &&
          tools.every(({ id }) => Number.isSafeInteger(day[id]) && day[id] >= 0))) {
        throw new Error('Invalid activity data')
      }
      return data
    })
}

export default function Activity() {
  const [data, setData] = useState<Snapshot | null>()
  const [retry, setRetry] = useState(0)
  const [today, setToday] = useState(() => dayInLA.format(new Date()))
  useEffect(() => {
    const controller = new AbortController()
    const load = () => loadSnapshot(controller.signal).then(setData).catch(() => {
      if (!controller.signal.aborted) setData(previous => previous ?? null)
    })
    load()
    const timer = window.setInterval(load, 3600000)
    const clock = window.setInterval(() => setToday(dayInLA.format(new Date())), 60_000)
    return () => { controller.abort(); clearInterval(timer); clearInterval(clock) }
  }, [retry])
  return (
    <section id="activity" style={{ background: 'var(--bg)', padding: '100px 32px', maxWidth: 1120, margin: '0 auto' }}>
      <SectionLabel index="06" title="AI Activity" />
      <div style={{ minHeight: 720 }}>
        {data ? <Calendar data={data} today={today} /> : (
          <div role="status" style={{ borderBlock: '1px solid var(--border)', paddingBlock: 28, color: 'var(--text-muted)' }}>
            {data === undefined ? 'Loading activity…' : <>Activity is unavailable.{' '}
              <button onClick={() => { setData(undefined); setRetry(n => n + 1) }}
                style={{ color: 'var(--accent)', background: 'none', border: 0, font: 'inherit', cursor: 'pointer' }}>Try again</button>
            </>}
          </div>
        )}
      </div>
    </section>
  )
}

function Calendar({ data, today }: { data: Snapshot; today: string }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [period, setPeriod] = useState<Period>(365)
  const [selected, setSelected] = useState<string | null>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const end = Date.parse(today)
  const start = end - 364 * dayMs
  const synced = Date.parse(dayInLA.format(new Date(data.updatedAt)))
  const sources = data.sshUpdatedAt ? 'Mac and SSH records' : 'local Mac records'
  const sshDelayed = data.sshUpdatedAt && Date.parse(data.updatedAt) - Date.parse(data.sshUpdatedAt) > 60_000
  const color = filters.find(item => item.id === filter)!.color
  const offset = new Date(start).getUTCDay()
  const first = 365 - period
  const rangeLabel = period === 1 ? 'Today' : `${period} days`
  // Keep every calendar day, including gaps. A stale snapshot never counts as today's use.
  const { days, thresholds } = useMemo(() => {
    const records = new Map(data.days.map(row => [row.date, row]))
    const days = Array.from({ length: 365 }, (_, i) => {
      const time = start + i * dayMs
      const date = new Date(time).toISOString().slice(0, 10)
      const day = records.get(date) ?? { date, claude: 0, codex: 0, antigravity: 0 }
      const value = total(day, filter)
      // A provider can already report a new date before midnight in LA.
      const partial = time > synced
      const pending = partial && !value
      return { ...day, value, partial, pending, label: dateLabel.format(time) }
    })
    const positive = days.map(d => d.value).filter(n => n > 0).sort((a, b) => a - b)
    const thresholds = [0.25, 0.50, 0.75].map(q => positive[Math.floor((positive.length - 1) * q)])
    return { days, thresholds }
  }, [data, filter, start, synced])
  const columns = Math.ceil((offset + days.length) / 7)
  const shade = (level: number) => level === 0 ? 'var(--empty-day)' :
    `color-mix(in srgb, ${color} ${[0, 26, 49, 73, 100][level]}%, var(--empty-day))`
  const { rows, sum, active, longest, latest } = useMemo(() => {
    const rows = days.slice(first).filter(day => !day.pending)
    let sum = 0, active = 0, run = 0, longest = 0
    let latest = rows.at(-1) ?? days[364]
    for (const row of rows) {
      const { value } = row
      sum += value
      if (value > 0) {
        active++
        latest = row
        longest = Math.max(longest, ++run)
      } else run = 0
    }
    return { rows, sum, active, longest, latest }
  }, [days, first])

  // The full calendar stays available as context for shorter ranges.
  const day = days.find(row => row.date === selected) ?? latest
  const index = days.indexOf(day)
  const summary = [
    [<TokenValue key={filter + period} value={sum} label={period === 1 ? 'today' : `the last ${rangeLabel}`} />, `Recorded tokens · ${rangeLabel}`],
    [active, 'Active days'],
    [longest, 'Longest streak (days)'],
  ] as const

  useEffect(() => {
    const container = scroll.current
    if (!container) return
    const showRecent = () => {
      const cell = container.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')
      if (cell) container.scrollLeft = cell.offsetLeft - container.clientWidth / 2
    }
    const observer = new ResizeObserver(showRecent)
    observer.observe(container)
    showRecent()
    return () => observer.disconnect()
  }, [end, filter, period])

  return (
    <>
      <div className="activity-controls">
        <div role="group" aria-label="Filter activity" className="activity-filters">
          {filters.map(item => (
            <button key={item.id} onClick={() => { setFilter(item.id); setSelected(null) }} aria-pressed={filter === item.id}
              style={{
                display: 'inline-flex', gap: 8, alignItems: 'center', background: 'none', cursor: 'pointer',
                color: filter === item.id ? 'var(--text-primary)' : 'var(--text-faint)',
                fontSize: '.82rem', fontWeight: 500, fontFamily: 'inherit', padding: '8px 0', border: 0,
                borderBottom: `2px solid ${filter === item.id ? item.color : 'transparent'}`,
              }}>
              {item.id !== 'all' && <span style={{ width: 8, height: 8, background: item.color, borderRadius: 2 }} />}
              {item.label}
            </button>
          ))}
        </div>
        <div className="activity-period" role="group" aria-label="Usage period">
          {periods.map(size => (
            <button key={size} type="button" aria-pressed={period === size}
              aria-label={size === 1 ? 'Today' : `Last ${size} days`}
              onClick={() => { setPeriod(size); setSelected(null) }}>
              {size === 1 ? 'Today' : `${size}D`}
            </button>
          ))}
        </div>
      </div>
      <dl className="activity-stats" aria-live="polite" style={{ padding: '28px 0 16px', borderTop: '1px solid var(--border)' }}>
        {summary.map(([n, label]) => (
          <div key={label} style={{ display: 'flex', flexDirection: 'column-reverse', gap: 6 }}>
            <dt style={{ fontFamily: mono, fontSize: '.68rem', letterSpacing: '.05em', textTransform: 'uppercase', color: 'var(--text-faint)' }}>{label}</dt>
            <dd style={{ fontSize: 'clamp(1.4rem, 3vw, 2rem)', lineHeight: 1.1, fontWeight: 550, letterSpacing: '-.035em', color: 'var(--text-primary)' }}>{rows.length ? n : '—'}</dd>
          </div>
        ))}
      </dl>
      <p style={{ fontSize: '.79rem', color: 'var(--text-muted)', paddingBottom: 14 }}>
        {filter === 'codex' ? 'Codex account usage by date, as reported by OpenAI.'
          : filter === 'all' ? `Codex uses account data. Claude Code and Antigravity use ${sources}, counted once per request.`
            : `Based on ${sources}. Each request counts once. Other devices and deleted logs may be missing.`}
        {filter !== 'codex' && sshDelayed && data.sshUpdatedAt && (
          <span role="status" style={{ display: 'block', marginTop: 6, color: 'var(--award-color)' }}>
            SSH data was last synced {syncLabel.format(new Date(data.sshUpdatedAt))} PT.
          </span>
        )}
      </p>
      <div className="activity-heading">
        <h3>Daily usage</h3>
        <span>{period > 1 && `${days[first].label} – `}{days[364].label} · PT</span>
      </div>
      {rows.length < period && (
        <p role="status" style={{ fontSize: '.8rem', color: 'var(--text-muted)', marginBottom: 12 }}>
          {rows.length ? `Showing records through ${rows[rows.length - 1].label}.` : 'Waiting for the next daily sync.'}
        </p>
      )}
      {filter === 'all' && rows.some(row => row.partial) && (
        <p role="status" style={{ fontSize: '.8rem', color: 'var(--text-muted)', marginBottom: 12 }}>
          The latest date includes Codex only. Local records are awaiting the next sync.
        </p>
      )}
      <DailyTokenChart key={filter + period} rows={rows} color={color}
        selected={rows.findIndex(row => row.date === day.date)}
        onSelect={i => setSelected(rows[i].date)} />
      <div className="activity-heading">
        <h3>Activity calendar</h3>
        <span>Last 365 days</span>
      </div>
      <div ref={scroll} style={{ position: 'relative', overflowX: 'auto', padding: '4px 4px 10px', fontFamily: mono, fontSize: '.67rem', color: 'var(--text-faint)' }}>
        <div role="group" aria-label="Daily token counts. Use arrow keys to explore." style={{
          display: 'grid', gridTemplateColumns: `30px repeat(${columns}, 1fr)`,
          gridTemplateRows: '22px repeat(7, auto)', gap: 3, minWidth: 756,
        }}>
          {['Mon', 'Wed', 'Fri'].map((name, i) => (
            <span key={name} style={{ gridColumn: 1, gridRow: i * 2 + 3, alignSelf: 'center', lineHeight: 1 }}>{name}</span>
          ))}
          {days.map(({ date }, i) => {
            const col = Math.floor((offset + i) / 7)
            if (!date.endsWith('-01') || col > columns - 3) return null
            return <span key={date} style={{ gridRow: 1, gridColumn: `${col + 2} / span 3` }}>{month.format(Date.parse(date))}</span>
          })}
          {days.map(({ date, value: n, label: formatted, pending }, i) => {
            const level = n ? 1 + thresholds.filter(t => n >= t).length : 0
            const label = `${formatted} · ${pending ? 'Sync pending' : count.format(n) + ' tokens'}`
            return (
              <button key={date} aria-label={label} tabIndex={i === index ? 0 : -1} aria-pressed={i === index}
                onMouseEnter={() => setSelected(date)} onFocus={() => setSelected(date)} onClick={() => setSelected(date)}
                onKeyDown={event => {
                  const shifts: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7, Home: -i, End: 364 - i }
                  if (!(event.key in shifts)) return
                  event.preventDefault()
                  const next = Math.max(0, Math.min(days.length - 1, i + shifts[event.key]))
                  event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus()
                }}
                style={{
                  gridRow: (offset + i) % 7 + 2, gridColumn: Math.floor((offset + i) / 7) + 2,
                  aspectRatio: 1, width: '100%', border: 'none', borderRadius: 2.5,
                  background: shade(level), cursor: 'pointer', opacity: i < first && i !== index ? .4 : 1,
                  outline: i === index ? '1px solid var(--text)' : undefined, outlineOffset: 1,
                }} />
            )
          })}
        </div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px 20px', alignItems: 'baseline', justifyContent: 'space-between', padding: '12px 0 20px' }}>
        <div aria-live="polite" style={{ fontSize: '.83rem', color: 'var(--text-muted)' }}>
          {day.label} ·{' '}
          <strong style={{ color: 'var(--text-primary)', fontWeight: 550 }}>
            {day.pending ? 'Sync pending' : <TokenValue key={day.date} value={day.value} label={day.label} suffix=" tokens" />}
          </strong>
        </div>
        <div aria-hidden style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: '.68rem', color: 'var(--text-faint)' }}>
          Less {[0, 1, 2, 3, 4].map(level => <span key={level} style={{ width: 12, height: 12, borderRadius: 2, background: shade(level) }} />)} More
        </div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 24px', paddingTop: 16, borderTop: '1px solid var(--border)', alignItems: 'center', fontSize: '.76rem' }}>
        {tools.map(({ id, label, color }) => (
          <span key={id} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: 'var(--text-muted)' }}>
            <span style={{ background: color, width: 7, height: 7, borderRadius: 2 }} />
            {label} <span style={{ color: 'var(--text)', fontFamily: mono }}>
              {day.partial && !day[id] ? '—' : <TokenValue key={day.date} value={day[id]} label={label} />}
            </span>
          </span>
        ))}
      </div>
      <p style={{ color: 'var(--text-faint)', fontSize: '.74rem', marginTop: 20 }}>
        {filter !== 'codex' && 'Claude Code and Antigravity include reported cache reads. '}
        Updated {syncLabel.format(new Date(data.updatedAt))} PT.
      </p>
    </>
  )
}
