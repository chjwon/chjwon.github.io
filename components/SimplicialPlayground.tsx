'use client'

import { useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { CircleDot, Eraser, Minus, Plus, RotateCcw, Trash2, Triangle, Undo2, type LucideIcon } from 'lucide-react'

type Point = { x: number; y: number }
type Edge = [number, number]
type Face = [number, number, number]
type Complex = { points: Record<number, Point>; edges: Edge[]; faces: Face[] }
type Tool = 'Vertex' | 'Edge' | 'Face' | 'Erase'

const minimumVertices = { Vertex: 0, Edge: 2, Face: 3, Erase: 1 }
const empty: Complex = { points: {}, edges: [], faces: [] }
const accent = 'var(--accent)'
const mono = 'var(--font-geist-mono), monospace'
const row: CSSProperties = { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }
const node: CSSProperties = {
  position: 'absolute', transform: 'translate(-50%, -50%)', width: 30, height: 30,
  borderRadius: '50%', display: 'grid', placeItems: 'center', font: `500 12px ${mono}`,
}

const label = (id: number) => id < 26 ? String.fromCharCode(65 + id) : String(id + 1)
const key = (simplex: number[]) => simplex.join('-')
const boundary = ([a, b, c]: Face): Edge[] => [[a, b], [a, c], [b, c]]

// Every simplex includes its boundary. Store each edge and face in ascending vertex order.
function insert(complex: Complex, simplex: Edge | Face): Complex {
  const { edges, faces } = complex
  const sides = simplex.length === 2 ? [simplex] : boundary(simplex)
  const added = sides.filter(side => !edges.some(edge => key(edge) === key(side)))
  if (simplex.length === 3 && !faces.some(face => key(face) === key(simplex))) {
    return { ...complex, edges: [...edges, ...added], faces: [...faces, simplex] }
  }
  return added.length ? { ...complex, edges: [...edges, ...added] } : complex
}

function remove(complex: Complex, simplex: number[]): Complex {
  const points = { ...complex.points }
  if (simplex.length === 1) delete points[simplex[0]]
  const keep = (item: number[]) => !simplex.every(id => item.includes(id))
  return { points, edges: complex.edges.filter(keep), faces: complex.faces.filter(keep) }
}

const demoFaces: Face[] = [[0, 1, 2], [1, 2, 3], [3, 4, 5], [4, 5, 6]]
const demo = demoFaces.reduce<Complex>(insert, {
  ...empty,
  edges: [[2, 4]],
  points: {
    0: { x: 5, y: 59 }, 1: { x: 20, y: 18 }, 2: { x: 32, y: 81 }, 3: { x: 49, y: 27 },
    4: { x: 64, y: 74 }, 5: { x: 78, y: 15 }, 6: { x: 95, y: 54 },
  },
})

// Reduce sparse boundary columns over F₂. Counting faces alone misses closed surfaces.
function rank(columns: string[][]) {
  const pivots = new Map<string, Set<string>>()
  for (const column of columns) {
    const remaining = new Set(column)
    while (remaining.size) {
      const pivot = [...remaining].sort().pop()!
      const basis = pivots.get(pivot)
      if (!basis) {
        pivots.set(pivot, remaining)
        break
      }
      for (const term of basis) {
        if (remaining.has(term)) remaining.delete(term)
        else remaining.add(term)
      }
    }
  }
  return pivots.size
}

function summarize({ points, edges, faces }: Complex) {
  const vertices = Object.keys(points).length
  const r1 = rank(edges.map(edge => edge.map(String)))
  const r2 = rank(faces.map(face => boundary(face).map(key)))
  return [
    ['Vertices', vertices], ['Edges', edges.length], ['Faces', faces.length],
    ['Components β₀', vertices - r1], ['Loops β₁', edges.length - r1 - r2], ['Shells β₂', faces.length - r2],
  ] as const
}

// Offer one-click filling for every three-edge cycle without its triangle.
function openTriangles({ edges, faces }: Complex) {
  const edgeKeys = new Set(edges.map(key))
  const filled = new Set(faces.map(key))
  const triangles: Face[] = []
  for (const [a, b] of edges) {
    for (const [start, c] of edges) {
      if (start === b && edgeKeys.has(key([a, c])) && !filled.has(key([a, b, c]))) {
        triangles.push([a, b, c])
      }
    }
  }
  return triangles
}

function action(title: string, Icon: LucideIcon, run: () => void, active?: boolean, disabled = false) {
  return (
    <button type="button" onClick={run} disabled={disabled} aria-pressed={active} style={{
      ...row, padding: '8px clamp(4px, 1.2vw, 10px)', minHeight: 36, fontSize: '0.78rem', borderRadius: 4,
      cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.45 : 1,
      color: active ? accent : 'var(--text)', border: `1px solid ${active ? accent : 'var(--link-border)'}`,
      background: active ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : 'transparent',
    }}>
      <Icon size={14} aria-hidden />{title}
    </button>
  )
}

const clamp = (n: number) => Math.min(100, Math.max(0, n))

export default function SimplicialPlayground() {
  const [history, setHistory] = useState<Complex[]>([demo])
  const [tool, setTool] = useState<Tool>('Face')
  const [picked, setPicked] = useState<number[]>([])
  const [drag, setDrag] = useState<{ id: number; point: Point } | null>(null)
  const start = useRef<Point | null>(null)
  const board = useRef<HTMLDivElement>(null)
  const current = history[history.length - 1]
  const points = drag ? { ...current.points, [drag.id]: drag.point } : current.points
  const vertices = Object.keys(points).map(Number)
  const stats = useMemo(() => summarize(current), [current])
  const gaps = useMemo(() => openTriangles(current), [current])
  const erasing = tool === 'Erase'
  const instructions = {
    Vertex: 'Tap the canvas to add a vertex. Drag a vertex or use the arrow keys to move it.',
    Edge: picked.length ? 'Select the other endpoint.' : 'Select two vertices to connect them.',
    Face: picked.length ? `Choose ${3 - picked.length} more ${picked.length === 1 ? 'vertices' : 'vertex'}.`
      : `${gaps.length ? 'Press + to fill a loop or select' : 'Select'} three vertices. Missing edges are added automatically.`,
    Erase: 'Select a face, edge or vertex to remove it and any simplex that contains it.',
  }

  function select(next: Tool) {
    setTool(next)
    setPicked([])
  }

  function commit(next: Complex) {
    if (next !== current) setHistory(prev => [...prev.slice(-50), next])
    if (Object.keys(next.points).length < minimumVertices[tool]) setTool('Vertex')
    setPicked([])
  }

  function pick(id: number) {
    if (erasing) return commit(remove(current, [id]))
    if (tool === 'Vertex') return
    if (picked.includes(id)) return setPicked(picked.filter(other => other !== id))
    const ids = [...picked, id].sort((a, b) => a - b)
    if (ids.length === (tool === 'Edge' ? 2 : 3)) commit(insert(current, ids as Edge | Face))
    else setPicked(ids)
  }

  function add(point?: Point) {
    let id = 0
    while (points[id]) id++
    // Keyboard activation places new vertices on a grid, then arrow keys move them.
    const position = point ?? { x: 10 + (id % 5) * 20, y: 10 + (Math.floor(id / 5) % 5) * 20 }
    commit({ ...current, points: { ...points, [id]: position } })
  }

  function move(id: number, point: Point) {
    commit({ ...current, points: { ...current.points, [id]: point } })
  }

  function preview(event: PointerEvent<HTMLButtonElement>, id: number) {
    if (!start.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return
    const dx = event.clientX - start.current.x
    const dy = event.clientY - start.current.y
    if (!drag && Math.hypot(dx, dy) < 4) return
    const { width, height } = board.current!.getBoundingClientRect()
    const { x, y } = current.points[id]
    setDrag({ id, point: { x: clamp(x + dx / width * 100), y: clamp(y + dy / height * 100) } })
  }

  function eraseProps(simplex: Edge | Face) {
    if (!erasing) return { pointerEvents: 'none' }
    const erase = () => commit(remove(current, simplex))
    return {
      role: 'button', tabIndex: 0, style: { cursor: 'pointer' },
      'aria-label': `Remove ${simplex.length === 2 ? 'edge' : 'face'} ${simplex.map(label).join(' ')}`,
      onClick: erase,
      onKeyDown: (event: React.KeyboardEvent) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          erase()
        }
      },
    }
  }

  return (
    <div onKeyDown={event => { if (event.key === 'Escape') setPicked([]) }}>
      <div style={{ ...row, justifyContent: 'space-between', gap: 10 }}>
        <div role="group" aria-label="Editing tools" style={row}>
          {action('Vertex', CircleDot, () => select('Vertex'), tool === 'Vertex')}
          {action('Edge', Minus, () => select('Edge'), tool === 'Edge', vertices.length < minimumVertices.Edge)}
          {action('Face', Triangle, () => select('Face'), tool === 'Face', vertices.length < minimumVertices.Face)}
          {action('Erase', Eraser, () => select('Erase'), erasing, !vertices.length)}
        </div>
        <div style={row}>
          {action('Undo', Undo2, () => {
            if (Object.keys(history[history.length - 2].points).length < minimumVertices[tool]) setTool('Vertex')
            setHistory(prev => prev.slice(0, -1))
            setPicked([])
          }, undefined, history.length < 2)}
          {action('Reset', RotateCcw, () => { commit(demo); select('Face') })}
          {action('Clear', Trash2, () => { commit(empty); select('Vertex') }, undefined, !vertices.length)}
        </div>
      </div>

      <p role="status" style={{ margin: '16px 0', fontSize: '0.83rem', lineHeight: 1.6, color: 'var(--text)' }}>
        {instructions[tool]}
        {picked.length > 0 && (
          <button type="button" onClick={() => setPicked([])} style={{
            marginLeft: 12, border: 'none', color: accent, background: 'transparent', cursor: 'pointer',
          }}>Cancel</button>
        )}
      </p>

      <div className="glass-card" style={{
        backgroundColor: 'var(--surface)', border: '1px solid var(--link-border)', borderRadius: 6,
      }}>
        <div style={{
          position: 'relative', height: 'clamp(285px, 38vw, 400px)', userSelect: 'none',
          backgroundImage: 'radial-gradient(circle, var(--link-border) 1px, transparent 1px)',
          backgroundSize: '20px 20px', backgroundPosition: 'center',
        }}>
          <div ref={board} style={{ position: 'absolute', inset: 20 }}>
            {tool === 'Vertex' && (
              <button type="button" aria-label="Add vertex" onClick={event => {
                if (!event.detail) return add()
                const box = event.currentTarget.getBoundingClientRect()
                add({ x: (event.clientX - box.left) / box.width * 100, y: (event.clientY - box.top) / box.height * 100 })
              }} style={{ position: 'absolute', inset: 0, background: 'transparent', border: 0, cursor: 'crosshair' }} />
            )}
            {!vertices.length && (
              <p style={{
                position: 'absolute', inset: 0, display: 'grid', placeItems: 'center',
                pointerEvents: 'none', color: 'var(--text-muted)', fontSize: '0.85rem',
              }}>Add a vertex to begin</p>
            )}
            <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none"
              style={{ position: 'absolute', inset: 0, pointerEvents: erasing ? 'auto' : 'none' }}>
              {current.faces.map((face, i) => (
                <polygon key={key(face)} points={face.map(id => `${points[id].x},${points[id].y}`).join(' ')}
                  fill={accent} fillOpacity={i % 2 ? 0.26 : 0.14} {...eraseProps(face)} />
              ))}
              {current.edges.map(edge => {
                const [a, b] = edge.map(id => points[id])
                const line = { x1: a.x, y1: a.y, x2: b.x, y2: b.y, vectorEffect: 'non-scaling-stroke' }
                return (
                  <g key={key(edge)} {...eraseProps(edge)}>
                    <line {...line} stroke={accent} strokeWidth={1.6} strokeOpacity={0.85} />
                    {erasing && <line {...line} stroke="transparent" strokeWidth={18} />}
                  </g>
                )
              })}
              {picked.length === 2 && (
                <line x1={points[picked[0]].x} y1={points[picked[0]].y} x2={points[picked[1]].x} y2={points[picked[1]].y}
                  stroke={accent} strokeWidth={2} strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
              )}
            </svg>

            {tool === 'Face' && !picked.length && !drag && gaps.map(face => {
              const center = (axis: keyof Point) => face.reduce((sum, id) => sum + points[id][axis], 0) / 3
              return (
                <button type="button" key={key(face)} aria-label={`Fill triangle ${face.map(label).join(' ')}`}
                  onClick={() => commit(insert(current, face))} style={{
                    ...node, left: `${center('x')}%`, top: `${center('y')}%`, cursor: 'pointer',
                    color: accent, border: '1px dashed currentColor', background: 'var(--surface)',
                  }}>
                  <Plus size={16} aria-hidden />
                </button>
              )
            })}

            {vertices.map(id => {
              const chosen = picked.includes(id)
              const { x, y } = points[id]
              return (
                <button key={id} type="button" aria-label={`${erasing ? 'Remove vertex' : 'Vertex'} ${label(id)}`}
                  aria-pressed={tool === 'Edge' || tool === 'Face' ? chosen : undefined}
                  onPointerDown={event => {
                    if (erasing || !event.isPrimary || event.button !== 0) return
                    event.currentTarget.setPointerCapture(event.pointerId)
                    start.current = { x: event.clientX, y: event.clientY }
                  }}
                  onPointerMove={event => preview(event, id)}
                  onPointerUp={event => {
                    if (!start.current || !event.isPrimary || event.button !== 0) return
                    start.current = null
                    if (drag) move(drag.id, drag.point)
                    else if (!erasing) pick(id)
                    setDrag(null)
                  }}
                  onPointerCancel={() => { start.current = null; setDrag(null) }}
                  onClick={event => { if (erasing || event.detail === 0) pick(id) }}
                  onKeyDown={event => {
                    const dx = event.key === 'ArrowLeft' ? -2 : event.key === 'ArrowRight' ? 2 : 0
                    const dy = event.key === 'ArrowUp' ? -2 : event.key === 'ArrowDown' ? 2 : 0
                    if (dx || dy) {
                      event.preventDefault()
                      move(id, { x: clamp(x + dx), y: clamp(y + dy) })
                    }
                  }}
                  style={{
                    ...node, left: `${x}%`, top: `${y}%`, touchAction: 'none',
                    cursor: erasing ? 'pointer' : drag ? 'grabbing' : 'grab',
                    border: `1.5px solid ${accent}`, background: chosen ? accent : 'var(--nav-mobile-bg)',
                    color: chosen ? 'var(--nav-mobile-bg)' : 'var(--text-primary)',
                    boxShadow: chosen ? '0 0 0 4px color-mix(in srgb, var(--accent) 20%, transparent)' : undefined,
                  }}>
                  {label(id)}
                </button>
              )
            })}
          </div>
        </div>

        <dl aria-live="polite" style={{
          display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(124px, 33.33%), 1fr))',
          borderTop: '1px solid var(--link-border)', padding: '8px 0',
        }}>
          {stats.map(([name, count], i) => (
            <div key={name} style={{ padding: '10px 0', textAlign: 'center' }}>
              <dt style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{name}</dt>
              <dd style={{ fontFamily: mono, fontSize: '1.16rem', color: i > 2 ? accent : 'var(--text-primary)' }}>
                {count}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <p style={{ marginTop: 14, fontSize: '0.78rem', lineHeight: 1.65, color: 'var(--text-muted)' }}>
        Drag vertices to rearrange the drawing. Crossing edges stay separate. The Betti numbers count
        connected components, independent loops and closed surfaces over ℤ₂.
      </p>
    </div>
  )
}
