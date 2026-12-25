'use client'

import { useEffect, useRef, useState, type PointerEvent } from 'react'

type Props = {
  rows: { date: string; value: number }[]
  color: string
  selected: number
  onSelect: (index: number) => void
}

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 })
const exact = new Intl.NumberFormat('en-US')
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })

function axis(maximum: number) {
  if (!maximum) return { top: 1, ticks: [0] }
  const target = Math.max(1, maximum / 4)
  const unit = 10 ** Math.floor(Math.log10(target))
  const candidates = [1, 2, 2.5, 5, 10].map(factor => Math.ceil(factor * unit))
  const step = candidates.reduce((a, b) => Math.abs(b - target) < Math.abs(a - target) ? b : a)
  const intervals = Math.ceil(maximum / step)
  return { top: intervals * step, ticks: Array.from({ length: intervals + 1 }, (_, i) => step * i) }
}

export default function DailyTokenChart({ rows, color, selected, onSelect }: Props) {
  const plot = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [showTooltip, setInspecting] = useState(false)
  const length = rows.length
  useEffect(() => {
    if (!plot.current) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(plot.current)
    return () => observer.disconnect()
  }, [length])

  if (!length) return null
  const limit = (i: number) => Math.max(0, Math.min(i, length - 1))
  const inRange = selected >= 0 && selected < length
  const current = inRange ? selected : length - 1
  const inspecting = inRange && showTooltip
  const row = rows[current]
  const date = fullDate.format(Date.parse(row.date))
  const value = `${exact.format(row.value)} ${row.value === 1 ? 'token' : 'tokens'}`
  const maximum = Math.max(...rows.map(row => row.value))
  const { top, ticks } = axis(maximum)
  const x = (i: number) => (i + 0.5) / length * 100
  const height = (n: number) => n / top * 100
  const labels = Math.min(length, Math.max(2, Math.floor(width / 70)), length > 30 ? 10 : 7)
  // Keep every daily sample, even when a column would be less than a pixel wide.
  const line = length > 90
    ? rows.map(({ value }, i) => `${i ? 'L' : 'M'}${x(i).toFixed(3)} ${(100 - height(value)).toFixed(3)}`).join(' ')
    : ''

  function inspect(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const index = limit(Math.floor((event.clientX - box.left) / box.width * length))
    if (index !== selected) onSelect(index)
    setInspecting(true)
  }

  return (
    <div style={{
      padding: '12px 5px 34px 48px', fontFamily: 'var(--font-geist-mono), monospace',
      fontSize: '.67rem', color: 'var(--text-faint)', lineHeight: 1.4,
    }}>
      <div ref={plot} role="slider" tabIndex={0} aria-label="Daily tokens by date"
        aria-valuemin={1} aria-valuemax={length} aria-valuenow={current + 1} aria-valuetext={`${date}, ${value}`}
        onPointerEnter={event => { if (event.pointerType !== 'touch') inspect(event) }}
        onPointerDown={event => {
          event.currentTarget.focus({ preventScroll: true })
          inspect(event)
        }}
        onPointerMove={inspect}
        onPointerLeave={event => { if (event.pointerType !== 'touch') setInspecting(false) }}
        onPointerCancel={() => setInspecting(false)}
        onFocus={() => {
          if (!inRange) onSelect(current)
          setInspecting(true)
        }}
        onBlur={() => setInspecting(false)}
        onKeyDown={event => {
          if (event.key === 'Escape') return setInspecting(false)
          const shifts: Record<string, number> = {
            ArrowLeft: -1, ArrowRight: 1, ArrowUp: 1, ArrowDown: -1, Home: -length, End: length,
            PageUp: 7, PageDown: -7,
          }
          if (!(event.key in shifts)) return
          event.preventDefault()
          onSelect(limit(current + shifts[event.key]))
          setInspecting(true)
        }}
        style={{
          position: 'relative', height: 'clamp(196px, 23vw, 240px)', cursor: 'crosshair',
          userSelect: 'none', touchAction: 'pan-y pinch-zoom', outlineOffset: 5,
        }}>
        <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          {ticks.map(tick => (
            <div key={tick} style={{
              position: 'absolute', bottom: `${height(tick)}%`, width: '100%',
              borderTop: tick ? '1px dashed var(--link-border)' : '1px solid var(--link-border-hover)',
            }}>
              <span style={{ position: 'absolute', right: 'calc(100% + 10px)', transform: 'translateY(-50%)' }}>
                {compact.format(tick)}
              </span>
            </div>
          ))}
          {Array.from({ length: labels }, (_, n) => {
            const i = labels === 1 ? 0 : Math.round(n * (length - 1) / (labels - 1))
            return (
              <span key={i} style={{
                position: 'absolute', top: 'calc(100% + 12px)', whiteSpace: 'nowrap', transform: 'translateX(-50%)',
                left: `clamp(22px, ${x(i)}%, 100% - 22px)`,
              }}>
                {shortDate.format(Date.parse(rows[i].date))}
              </span>
            )
          })}

          {!maximum ? (
            <span style={{
              position: 'absolute', inset: 0, display: 'grid', placeItems: 'center',
              font: '400 .82rem var(--font-geist-sans), sans-serif', color: 'var(--text-muted)',
            }}>No tokens recorded</span>
          ) : line ? (
            <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
              <path d={`${line} L100 100 H0 Z`} fill={color} fillOpacity={0.16} />
              <path d={line} stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke"
                strokeLinejoin="round" fill="none" />
            </svg>
          ) : rows.map(({ value, date }, i) => value > 0 && (
            <span key={date} style={{
              position: 'absolute', bottom: 0, left: `${x(i)}%`, transform: 'translateX(-50%)',
              width: `min(64px, ${72 / length}%)`, height: `${height(value)}%`, minHeight: 2,
              background: color, borderRadius: '3px 3px 0 0', opacity: i === selected ? 1 : inspecting ? 0.5 : 0.78,
            }} />
          ))}

          {inspecting && (
            <span style={{
              position: 'absolute', top: 0, bottom: 0, left: `${x(current)}%`,
              borderLeft: '1px dashed var(--link-border-hover)',
            }} />
          )}
          {((line && inRange && maximum > 0) || inspecting) && (
            <span style={{
              position: 'absolute', left: `${x(current)}%`, bottom: `${height(row.value)}%`,
              width: 9, height: 9, transform: 'translate(-50%, 50%)', borderRadius: '50%',
              background: color, border: '2px solid var(--nav-mobile-bg)',
            }} />
          )}
        </div>
        {inspecting && (
          <div role="tooltip" style={{
            position: 'absolute', top: 6, left: `clamp(0px, ${x(current)}% - 98px, 100% - 196px)`,
            pointerEvents: 'none', width: 'min(196px, 100%)', borderRadius: 6, padding: '9px 12px',
            background: 'var(--nav-mobile-bg)', border: '1px solid var(--link-border)',
            boxShadow: '0 3px 12px #0002', backdropFilter: 'blur(10px)', overflowWrap: 'anywhere',
          }}>
            <div style={{ color: 'var(--text-muted)' }}>{date}</div>
            <strong style={{ display: 'block', marginTop: 3, color, fontSize: '.74rem', fontWeight: 550 }}>
              {value}
            </strong>
          </div>
        )}
      </div>
    </div>
  )
}
