'use client'

import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  CircleDot,
  Cog,
  FlagTriangleRight,
  Mail,
  Map as MapIcon,
  Navigation2,
  Star,
  Ticket,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { drawDiagram } from '@/dreamfall/diagram'
import { stageNames, total } from '@/dreamfall/levels'
import {
  adjacent,
  atlas,
  checkpoints,
  edgeAt,
  gateS,
  initial,
  isDream,
  pathAt,
  space,
  streetPose,
  type Face,
  type Fixture,
  type Path,
  type Point,
  type Space,
  type State,
  type Station,
} from '@/dreamfall/puzzle'
import css from './route-map.module.css'

type Props = { p: State; ko: boolean; touch: boolean; onClose: () => void }

const color = { D: '#84ead2', R: '#ffbb74', U: '#ff9089', L: '#b3b6ff' }
const faceName = {
  D: ['바닥', 'Floor'],
  R: ['오른쪽 벽', 'Right wall'],
  U: ['천장', 'Ceiling'],
  L: ['왼쪽 벽', 'Left wall'],
}
const devices = {
  wheel: { icon: Cog, text: ['손잡이', 'Wheel'] },
  card: { icon: Mail, text: ['엽서', 'Postcard'] },
  fixed: { icon: Mail, text: ['벽 엽서', 'Wall card'] },
  stamp: { icon: Ticket, text: ['우표', 'Stamp'] },
  lift: { icon: ArrowUpDown, text: ['승강기', 'Lift'] },
}
const paper = '#fff5df',
  gold = '#ffda89',
  cyan = '#67eaff',
  night = '#0e2636',
  muted = '#a0b7c3'
const deviceColor = (type: Station) => (type === 'wheel' ? cyan : gold)
const same = (a: Point, b: Point) => a.face === b.face && Math.abs(a.s - b.s) < 0.01
const contains = (q: Path, at: Point) => q.face === at.face && q.start <= at.s && q.end >= at.s

function plan(state: State, live: Space): Space {
  if (!isDream(state)) return atlas(state)
  if (state.layer !== 1 || (state.stage !== 8 && state.stage !== 9)) return live
  // Show both possible bridge positions, including the side that currently has a gap.
  const left = space({ ...state, bridge: -1 }),
    right = space({ ...state, bridge: 1 })
  return {
    ...live,
    paths: [...left.paths, ...right.paths.filter((q) => !left.paths.some((r) => r.face === q.face))],
    edges: [...left.edges, ...right.edges],
  }
}

// A lane may still be drawn by the game even when an unpowered transfer
// isolates it. Follow only working links from the player, in either direction.
function connected(p: State, live: Space) {
  // At a shared endpoint only the actual deck is underfoot. A lift can be
  // at this address on a different floor.
  const found = new Set([pathAt(p, live)])
  for (const current of found) {
    const links = live.edges.filter((e) => contains(current, e))
    for (const other of live.paths) {
      if (found.has(other) || current.x !== other.x || current.y !== other.y) continue
      const joined = current.face === other.face && current.end >= other.start && current.start <= other.end
      const transfer = links.some((e) => contains(other, { face: adjacent(e.face, e.dir), s: e.s }))
      if (joined || transfer) found.add(other)
    }
  }
  return [...found]
}

function drawing(p: State) {
  const live = space(p)
  const full = plan(p, live)
  const paths = connected(p, live)
  const chosen = edgeAt(p, live)
  const links = full.edges
    .filter((e) => !e.back)
    .map((e) => ({
      s: e.s,
      from: e.face,
      to: adjacent(e.face, e.dir),
      open: paths.some((path) => contains(path, e)) && live.edges.some((f) => same(e, f) && e.dir === f.dir),
      selected:
        chosen?.s === e.s &&
        ((chosen.face === e.face && chosen.dir === e.dir) ||
          (chosen.face === adjacent(e.face, e.dir) && chosen.dir === -e.dir)),
    }))
  // Unroll the passage at its least-used seam. If all four pairs occur,
  // the same number at the two margins is one uninterrupted connection.
  const ring: Face[] = ['L', 'D', 'R', 'U']
  const count = (seam: Face) =>
    links.filter(
      (e) =>
        (e.from === seam && e.to === adjacent(seam, -1)) || (e.to === seam && e.from === adjacent(seam, -1)),
    ).length
  const seam = ring.reduce((best, f) => (count(f) < count(best) ? f : best))
  const rows = [0, 1, 2, 3].map((i) => adjacent(seam, i)).filter((f) => full.paths.some((q) => q.face === f))
  const items = [...full.fixtures]
  for (const f of live.fixtures) if (!items.some((q) => same(q, f) && q.type === f.type)) items.push(f)
  const fixtures = items.map((f) => ({
    ...f,
    active:
      paths.some((path) => contains(path, f)) && live.fixtures.some((q) => same(q, f) && q.type === f.type),
  }))
  const marks = isDream(p) ? [] : checkpoints(p)
  return { live, full, paths, links, rows, fixtures, marks, wrap: count(seam) > 0 && rows.length > 2 }
}

type Drawing = ReturnType<typeof drawing>
function Device({ p, ko }: { p: State; ko: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current?.getContext('2d')
    if (c) drawDiagram(c, p, ko)
  }, [p, ko])
  return (
    <canvas
      ref={ref}
      className={css.device}
      width={600}
      height={360}
      aria-label={ko ? '장치 상태' : 'Device status'}
    />
  )
}

function FixturePin({ f, x, y, r }: { f: Fixture & { active: boolean }; x: number; y: number; r: number }) {
  const Icon = devices[f.type].icon
  return (
    <g transform={`translate(${x},${y})`} opacity={f.active ? 1 : 0.62}>
      <rect
        x={-r}
        y={-r}
        width={2 * r}
        height={2 * r}
        rx={r * 0.28}
        fill={f.active ? deviceColor(f.type) : night}
        stroke={f.active ? night : '#a5bbc5'}
        strokeWidth={1.7}
      />
      <Icon
        x={-0.7 * r}
        y={-0.7 * r}
        width={1.4 * r}
        height={1.4 * r}
        strokeWidth={2.3}
        color={f.active ? night : '#d9e6ee'}
      />
    </g>
  )
}

export function MiniRoute({ p, ko }: { p: State; ko: boolean }) {
  return <Chart p={p} ko={ko} model={drawing(p)} away={false} mini />
}

function Chart({
  p,
  ko,
  model,
  away,
  mini = false,
  zoom = false,
}: {
  p: State
  ko: boolean
  model: Drawing
  away: boolean
  mini?: boolean
  zoom?: boolean
}) {
  const container = useRef<HTMLDivElement>(null)
  const rail = useRef<HTMLDivElement>(null)
  const [{ width, height }, measure] = useState({ width: 780, height: 300 })
  useEffect(() => {
    const ro = new ResizeObserver(([entry]) => measure(entry.contentRect))
    ro.observe(container.current!)
    return () => ro.disconnect()
  }, [])
  const { rows, links, paths, fixtures, marks, wrap, live, full } = model
  const dream = isDream(p)
  const tight = width < 550
  const left = mini ? 19 : tight ? 47 : ko ? 78 : 88
  const inset = mini ? 8 : tight ? 12 : 19
  const start = dream ? 0 : -2,
    end = dream ? 11 : gateS(p) + 1
  // Keep the whole district visible when opening the map. For long streets the
  // HUD follows a window around the player, with an overview strip below.
  const visible = Math.max(1, width - left)
  const span = Math.max(
    visible - 2 * inset,
    mini ? (end - start) * 6 : zoom ? Math.max(visible * 1.75, (end - start) * 11) : 0,
  )
  const extent = span + 2 * inset
  const x = (s: number) => inset + (span * (s - start)) / (end - start)
  const pos = x(p.s)
  const center = Math.min(Math.max(pos - visible / 2, 0), extent - visible)
  const windowed = mini && extent > visible
  useEffect(() => {
    if (mini || !rail.current) return
    rail.current.scrollLeft = zoom ? center : 0
    if (zoom) rail.current.focus({ preventScroll: true })
  }, [zoom, center, mini])
  const axis = !mini && !dream
  const top = mini ? (wrap ? 12 : 3) : wrap ? 29 : 9
  const baseline = height - (axis ? 23 : windowed ? 8 : 0)
  const step = Math.max(1, (baseline - 2 * top) / rows.length)
  const y = (f: Face) => top + (rows.indexOf(f) + 0.5) * step
  const scale = span / (end - start)
  const size = mini
    ? Math.max(3.8, Math.min(6, step * 0.18))
    : Math.max(5.5, Math.min(tight ? 9 : 13, step * 0.19, scale * 2.1))
  const lane = size * 1.1
  const offset = Math.min(31, step * 0.3)
  const row = y(p.face)
  const label = ko ? '배달로와 내 위치' : 'Passage and position'
  let connection = 0
  const strips = (list: Path[], open: boolean) =>
    list.map((q, i) => {
      const narrow = dream && p.layer === 1 && (p.stage === 8 || p.stage === 9)
      const a = x(narrow ? 3.7 : q.start),
        b = x(narrow ? 6.8 : q.end)
      return (
        <g key={i} transform={`translate(0,${y(q.face)})`}>
          <path
            d={`M${a} 0H${b}`}
            stroke={open ? color[q.face] : '#708895'}
            strokeWidth={lane}
            opacity={open ? 0.94 : 0.36}
          />
          <path
            d={`M${a} 0H${b}`}
            stroke={open ? night : '#a1b9c3'}
            strokeWidth={open ? 1.6 : 2}
            strokeDasharray={open ? '2 6' : '5 5'}
            opacity={open ? 0.54 : 0.76}
          />
        </g>
      )
    })
  const cap = mini ? 7 : 14
  // The ruler repeats the distances on the 3D plaques. On narrow screens
  // keep all grid lines, thinning labels only until the map is enlarged.
  const ticks = axis ? [...new Set(links.map((e) => e.s))].sort((a, b) => a - b) : []
  let lastTick = -Infinity
  return (
    <div
      className={mini ? css.mini : css.chart}
      ref={container}
      style={{ '--rows': rows.length } as React.CSSProperties}
    >
      <svg width={left} height="100%" aria-hidden>
        {rows.map((f) => (
          <g key={f} transform={`translate(0,${y(f)})`}>
            {p.face === f && (
              <rect width={left} y={-step * 0.39} height={step * 0.78} fill={color[f]} opacity={0.12} />
            )}
            <text
              x={left - (mini || tight ? 3 : 10)}
              y={4}
              fill={color[f]}
              textAnchor="end"
              fontSize={mini ? 13 : tight ? 11 : 14}
              fontWeight={p.face === f ? 700 : 500}
            >
              {mini
                ? { L: '←', D: '↓', R: '→', U: '↑' }[f]
                : tight
                  ? ko
                    ? { L: '왼벽', D: '바닥', R: '오른벽', U: '천장' }[f]
                    : { L: 'Left', D: 'Floor', R: 'Right', U: 'Ceiling' }[f]
                  : faceName[f][ko ? 0 : 1]}
            </text>
          </g>
        ))}
        {axis && (
          <text x={left - 10} y={height - 6} fill={muted} textAnchor="end" fontSize={12}>
            m
          </text>
        )}
      </svg>
      <div className={css.rails} data-zoom={zoom} ref={rail} tabIndex={zoom ? 0 : undefined}>
        <svg
          width={mini ? visible : extent}
          height={height}
          viewBox={`${windowed ? center : 0} 0 ${mini ? visible : extent} ${height}`}
          aria-label={label}
          role="img"
        >
          <rect
            width={extent}
            y={row - step * 0.39}
            height={step * 0.78}
            fill={color[p.face]}
            opacity={0.08}
          />
          {ticks.map((s) => {
            const display = x(s) - lastTick >= 20
            if (display) lastTick = x(s)
            return (
              <g key={s} transform={`translate(${x(s)},0)`}>
                <path d={`M0 0V${baseline}`} stroke="#c6ecff27" strokeDasharray="2 4" />
                <path d={`M0 ${baseline}v4`} stroke={muted} />
                {display && (
                  <text y={height - 6} fill={muted} textAnchor="middle" fontSize={tight ? 10 : 12}>
                    {Math.round(s)}
                  </text>
                )}
              </g>
            )
          })}
          {axis && (
            <g transform={`translate(${pos},0)`} fill={paper}>
              <path d={`M0 0V${baseline}`} stroke={paper} opacity={0.28} />
              <path d={`M0 ${baseline + 1}l-5 -6h10Z`} />
            </g>
          )}
          {strips(full.paths, false)}
          {strips(paths, true)}
          {links.map(({ s, from, to, open, selected }, i) => {
            const outside = Math.abs(rows.indexOf(to) - rows.indexOf(from)) > 1
            const paint = selected ? gold : open ? paper : '#8ea1af'
            const lab = outside ? String(++connection) : ''
            const line = {
              stroke: paint,
              strokeWidth: mini ? (selected ? 3 : 1.5) : selected ? 5 : open ? 3 : 2,
              strokeDasharray: open ? undefined : '4 4',
            }
            return (
              <g key={i}>
                {outside ? (
                  [from, to].map((f) => {
                    const cy = y(f) === y(rows[0]) ? cap : baseline - cap
                    return (
                      <g key={f}>
                        <line x1={x(s)} y1={y(f)} x2={x(s)} y2={cy} {...line} />
                        <circle
                          cx={x(s)}
                          cy={cy}
                          r={mini ? 6 : Math.min(size, 11)}
                          fill={night}
                          stroke={paint}
                          strokeWidth={1.6}
                        />
                        <text
                          x={x(s)}
                          y={cy + (mini ? 3 : 4)}
                          textAnchor="middle"
                          fontWeight="700"
                          fontSize={mini ? 9 : Math.min(size + 3, 12)}
                          fill={paint}
                        >
                          {lab}
                        </text>
                      </g>
                    )
                  })
                ) : (
                  <line x1={x(s)} x2={x(s)} y1={y(from)} y2={y(to)} {...line} />
                )}
                {[from, to].map((f) => (
                  <circle
                    key={f}
                    cx={x(s)}
                    cy={y(f)}
                    r={size * 0.53}
                    fill={selected ? gold : night}
                    stroke={open ? color[f] : muted}
                    strokeWidth={mini ? 1.3 : 2.4}
                  />
                ))}
              </g>
            )
          })}
          {!dream && (
            <>
              {!mini && (
                <g transform={`translate(${x(initial(p.level).s)},${y('D')})`}>
                  <path stroke={paper} strokeWidth="1.6" d={`M0 0v${-offset}`} />
                  <FlagTriangleRight
                    x={-size * 0.34}
                    y={-offset - size * 0.65}
                    width={size * 1.6}
                    height={size * 1.6}
                    fill={paper}
                    color={paper}
                  />
                </g>
              )}
              <g transform={`translate(${x(gateS(p))},${y('D')})`} opacity={live.exit ? 1 : 0.72}>
                <circle r={size * 1.25} fill={night} stroke={live.exit ? gold : muted} strokeWidth={2} />
                <Star
                  x={-size * 0.86}
                  y={-size * 0.86}
                  width={size * 1.72}
                  height={size * 1.72}
                  color={live.exit ? gold : muted}
                  fill={live.exit ? gold : night}
                />
              </g>
            </>
          )}
          {fixtures.map((f, i) => {
            const fy = y(f.face)
            return (
              <g key={i}>
                <path
                  d={`M${x(f.s)} ${fy}v${offset}`}
                  stroke={f.active ? deviceColor(f.type) : muted}
                  strokeWidth={2}
                />
                <FixturePin
                  f={f}
                  x={x(f.s)}
                  y={fy + offset}
                  r={p.stage === 7 ? Math.min(size, scale * 1.6) : size}
                />
              </g>
            )
          })}
          {marks.map((m, i) => {
            const got = !!(p.marks & (1 << i))
            return (
              <g key={i} transform={`translate(${x(m.s)},${y(m.face) - offset})`}>
                <path d={`M0 0V${offset}`} stroke={got ? color.D : gold} strokeWidth={2} />
                <circle
                  r={size}
                  fill={got ? color.D : night}
                  stroke={got ? night : gold}
                  strokeWidth={got ? 1.5 : mini ? 2 : 2.5}
                />
                {got ? (
                  <Check
                    x={-size * 0.73}
                    y={-size * 0.73}
                    width={size * 1.46}
                    height={size * 1.46}
                    color={night}
                    strokeWidth={3.6}
                  />
                ) : (
                  <circle r={size * 0.44} fill={gold} />
                )}
              </g>
            )
          })}
          <g
            transform={`translate(${pos},${row + (lane * p.u) / 12}) rotate(${90 + (p.yaw * 180) / Math.PI})`}
          >
            <circle r={size * 1.8} fill={paper} opacity={0.2} />
            <circle
              r={size * 1.42}
              fill={night}
              stroke={paper}
              strokeWidth="1.5"
              strokeDasharray={away ? '3 3' : undefined}
            />
            <path
              d={`M0 ${-size * 1.14}L${size * 0.8} ${size * 0.81} 0 ${size * 0.48} ${-size * 0.8} ${size * 0.81}Z`}
              fill={paper}
            />
          </g>
          {windowed && (
            <g transform={`translate(${center},${height - 4}) scale(${visible / extent},1)`}>
              <rect y={-1} width={extent} height={2} fill="#517081" />
              <rect x={center} y={-2} width={visible} height={4} fill={color[p.face]} />
              <rect
                x={pos - (1.5 * extent) / visible}
                y={-3.5}
                width={(3 * extent) / visible}
                height={7}
                fill={paper}
              />
            </g>
          )}
        </svg>
      </div>
    </div>
  )
}

export default function RouteMap({ p, ko, touch, onClose }: Props) {
  const l = (k: string, e: string) => (ko ? k : e)
  const [outside, setOutside] = useState(false)
  const [enlarged, setEnlarged] = useState(false)
  const away = outside && p.layer > 0
  const state: State = away ? { ...p, ...streetPose(p), layer: 0 } : p
  const model = drawing(state)
  const { rows, live, marks, links, wrap, fixtures } = model
  const dream = isDream(state)
  const count = marks.filter((_, i) => p.marks & (1 << i)).length
  const types = [...new Set<Station>(fixtures.map((f) => f.type))]
  const toggle = p.layer > 0
  const zoom = enlarged && !dream
  const zoomLabel = zoom ? l('전체 경로 보기', 'Fit entire route') : l('현재 위치 확대', 'Zoom to position')
  const location = away ? l('복귀 지점', 'Return point') : l('내 위치', 'You')
  const dreamName =
    p.layer === 2 ? l('우표', 'Stamp') : p.stage === 10 ? l('마지막 꿈', 'Last dream') : l('엽서', 'Postcard')
  const region = l('수평동', 'Supyeong')
  const step = touch ? l('딛기', 'Step') : 'F'
  const info = zoom
    ? touch
      ? l('지도를 좌우로 밀어서 살펴보세요.', 'Swipe across the map to explore.')
      : l('← → 방향키로 지도를 살펴보세요.', 'Pan the map with the ← → keys.')
    : wrap
      ? l('맨 위와 아래의 같은 번호는 서로 연결됩니다.', 'Matching numbers connect the top and bottom rows.')
      : dream
        ? l('꿈에서는 옆으로 이동해 발밑을 바꿉니다.', 'Move sideways to change the surface underfoot.')
        : links.length
          ? l(
              '세로선이 있는 곳에서 다른 면으로 이동할 수 있습니다.',
              'Vertical links let you step between surfaces.',
            )
          : l('밝은 선은 지금 걸어갈 수 있는 길입니다.', 'Bright lines show where you can walk now.')
  return (
    <div
      className={css.veil}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <section
        className={css.panel}
        role="dialog"
        aria-modal="true"
        aria-label={l('배달 지도', 'Delivery map')}
        onKeyDown={(event) => {
          // Tab closes the map. Keep Shift+Tab available to cycle its controls.
          if (event.key !== 'Tab' || !event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return
          const controls = event.currentTarget.querySelectorAll<HTMLElement>('button, [tabindex="0"]')
          if (event.target === controls[0]) {
            event.preventDefault()
            controls[controls.length - 1].focus()
          }
        }}
      >
        <header className={css.header}>
          <div>
            <div className={css.kicker}>
              <MapIcon size={16} />
              {l('배달 지도', 'Delivery map')}
              <span>
                {String(p.level).padStart(2, '0')} / {total}
              </span>
            </div>
            <h2>{stageNames[p.level - 1][ko ? 0 : 1]}</h2>
          </div>
          {marks.length > 0 && (
            <span className={css.markCount} data-complete={count === marks.length}>
              {count === marks.length ? <Check size={18} /> : <CircleDot size={18} />}
              {l('표식', 'Marks')} {count} / {marks.length}
            </span>
          )}
          <button
            type="button"
            className={css.close}
            onClick={onClose}
            autoFocus
            aria-label={l('닫기', 'Close map')}
            aria-keyshortcuts="Tab Escape"
          >
            <X size={23} />
          </button>
        </header>
        <div className={css.body}>
          <div className={css.bar}>
            {toggle ? (
              <div className={css.tabs} role="group" aria-label={l('지도 선택', 'Map view')}>
                <button type="button" onClick={() => setOutside(true)} aria-pressed={away}>
                  {region}
                </button>
                <button type="button" onClick={() => setOutside(false)} aria-pressed={!away}>
                  {dreamName}
                </button>
              </div>
            ) : (
              <span>{dream ? dreamName : region}</span>
            )}
            <span className={css.position} style={{ color: color[state.face] }}>
              <Navigation2
                size={14}
                fill="currentColor"
                style={{ transform: 'rotate(' + (90 + (state.yaw * 180) / Math.PI) + 'deg)' }}
              />{' '}
              {faceName[state.face][ko ? 0 : 1]}
              {!dream && <span>{Math.round(state.s)} m</span>}
            </span>
            {!dream && (
              <button
                type="button"
                className={css.zoom}
                onClick={() => setEnlarged(!enlarged)}
                aria-label={zoomLabel}
                title={zoomLabel}
              >
                {zoom ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
              </button>
            )}
          </div>
          <div className={css.plot} data-preview={dream}>
            <Chart p={state} ko={ko} model={model} away={away} zoom={zoom} />
            {dream && <Device p={state} ko={ko} />}
          </div>
          <ul className={css.legend}>
            <li>
              <Navigation2 size={16} fill={paper} />
              {location}
            </li>
            {!dream && (
              <li>
                <FlagTriangleRight size={16} />
                {l('출발', 'Start')}
              </li>
            )}
            {!dream && (
              <li>
                <span className={css.walkable} />
                {l('이동 가능', 'Reachable')}
              </li>
            )}
            {links.length > 0 && (
              <li>
                <svg width="16" height="16" aria-hidden>
                  <path d="M8 3v10" stroke={paper} strokeWidth={2} />
                  <circle cx={8} cy={3} r={2.2} stroke={color.R} strokeWidth={1.6} fill={night} />
                  <circle cx={8} cy={13} r={2.2} stroke={color.D} strokeWidth={1.6} fill={night} />
                </svg>
                {l('면 전환', 'Transfer')}
              </li>
            )}
            {marks.length > 0 && (
              <>
                <li>
                  <CircleDot size={16} color={gold} />
                  {l('남은 표식', 'To collect')}
                </li>
                <li>
                  <Check size={16} color={color.D} />
                  {l('수집 완료', 'Collected')}
                </li>
              </>
            )}
            {types.map((type) => {
              const { icon: Icon, text } = devices[type]
              return (
                <li key={type}>
                  <Icon size={16} color={deviceColor(type)} />
                  {text[ko ? 0 : 1]}
                </li>
              )
            })}
            {!dream && (
              <li>
                <Star size={16} color={live.exit ? gold : muted} fill={live.exit ? gold : night} />
                {live.exit
                  ? p.stage === 10
                    ? l('마지막 엽서', 'Last postcard')
                    : l('별 문 열림', 'Gate open')
                  : l('별 문 잠김', 'Gate locked')}
              </li>
            )}
            {((!live.exit && !dream) || links.some((e) => !e.open)) && (
              <li>
                <span className={css.locked} />
                {l('아직 닫힘', 'Locked')}
              </li>
            )}
          </ul>
        </div>
        <footer className={css.footer}>
          {!dream && (
            <span className={css.directions}>
              {!touch && <kbd>S</kbd>}
              {touch ? l('아래로 밀어 후진', 'Drag down to go back') : l('후진', 'Back')}
            </span>
          )}
          {rows.length > 1 && (
            <span className={css.directions}>
              <ArrowUp size={15} />
              <kbd>{touch ? l('왼쪽', 'Left') : 'A'}</kbd>
              <ArrowDown size={15} />
              <kbd>{touch ? l('오른쪽', 'Right') : 'D'}</kbd>
              <span>→</span>
              <kbd>{step}</kbd>
              {!touch && l('딛기', 'Step')}
            </span>
          )}
          <span>{info}</span>
          {!touch && (
            <span className={css.shortcut}>
              <kbd>Tab</kbd>
              {l('닫기', 'Close')}
            </span>
          )}
        </footer>
      </section>
    </div>
  )
}
