'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Download, Pause, Play } from 'lucide-react'
import PitCloud from './PitCloud'
import { alive, complexAt, cutoff, descriptor, h0, h1, landscapes, site } from './pitTopology'
import styles from './PitPlayground.module.css'

const paper = 'https://arxiv.org/pdf/2610.04850v3'
const csv = 'data:text/csv;charset=utf-8,' + encodeURIComponent([
  'index,homology,layer,scale_angstrom,value',
  ...descriptor.map((value,i) => {
    const d = Math.floor(i/150)
    return [i, 'H'+d, Math.floor(i/50)%3+1, landscapes[d].grid[i%50], value].join(',')
  }),
].join('\n'))
const noCycle: number[][] = []
const stops = [[0,0], [2,3.74], [4,3.88], [13,8], [16,20]]
// Slow down around the closely spaced component merges and loop events.
function scaleAt(seconds: number) {
  for (let i = 1; i < stops.length; i++) {
    const [t0,a] = stops[i-1], [t1,b] = stops[i]
    if (seconds <= t1) return a+(b-a)*(seconds-t0)/(t1-t0)
  }
  return cutoff
}
const round = (n: number) => Math.round(n*100)/100

type DiagramProps = {
  epsilon: number
  selected: number | null
  choose: (index: number | null) => void
}

function Diagram({ epsilon, selected, choose }: DiagramProps) {
  const x = (v: number) => 46+v*41
  const y = (v: number) => 186-(v-3.4)*35
  const active = selected == null ? null : h1[selected]
  const closing = active?.cycle[active.cycle.length-1]
  const position = Math.min(8.15,epsilon)
  const line = Math.max(3.4,position)
  const ticks = [4,5,6,7,8]
  return (
    <>
      <svg viewBox="0 0 390 224" className={styles.diagram} role="img"
        aria-label="Persistence diagram. Each point gives birth and death distances. Choose a loop with the controls below."
        onClick={e => {
          const point = new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
          if (point.x < 125 && point.y > 142) return choose(null)
          let nearest = -1, distance = 16
          h1.forEach(({ birth, death },i) => {
            const d = Math.hypot(point.x-x(birth), point.y-y(death))
            if (d < distance) { nearest = i; distance = d }
          })
          if (nearest >= 0) choose(nearest)
        }}>
        {ticks.map(v => <path key={v} d={`M46 ${y(v)}H380`} className={styles.grid}/>)}
        <path d="M46 16V186H380" fill="none" stroke="currentColor" opacity=".5"/>
        <path d={`M${x(3.4)} 186L380 19.8`} className={styles.diagonal}/>
        {epsilon < 8.15 && <>
          <rect x="46" y={y(8.15)} width={x(position)-46} height={y(line)-y(8.15)} fill="var(--accent)" opacity=".07"/>
          <path d={`M${x(position)} ${y(8.15)}V${y(line)}H46`} stroke="var(--accent)" strokeDasharray="4 3" fill="none"/>
        </>}
        {[0,2,4,6,8].map(v => <text key={v} x={x(v)} y="203" textAnchor="middle">{v}</text>)}
        {ticks.map(v => <text key={v} x="35" y={y(v)+4} textAnchor="end">{v}</text>)}
        <text x="214" y="222" textAnchor="middle">Birth (Å)</text>
        <text transform="translate(12 100) rotate(-90)" textAnchor="middle">Death (Å)</text>
        <g className={styles.selectable}>
          {h0.map((bar,i) => <circle key={i} cx={x(0)} cy={y(bar.death)} r="3.4" fill="var(--h0)" opacity={alive(bar,epsilon) ? 1 : .25}/>)}
          <text x="59" y="176" fill="var(--h0)">45 merges</text>
        </g>
        {h1.map((bar,i) => <circle key={i} cx={x(bar.birth)} cy={y(bar.death)}
          r="4" fill="var(--h1)" stroke="var(--bg)" strokeWidth=".7" className={styles.selectable}
          opacity={alive(bar,epsilon) ? 1 : .3}>
          <title>{`Loop ${i+1} · ${bar.birth.toFixed(3)}–${bar.death.toFixed(3)} Å`}</title>
        </circle>)}
        {active && <circle cx={x(active.birth)} cy={y(active.death)} r="8" stroke="var(--h1)" strokeWidth="1.6" fill="none"/>}
      </svg>
      <div className={styles.inspector}>
        <div className={styles.row}>
          {selected != null && active ?
            <button type="button" onClick={() => choose(selected)} title="Jump inside this interval">
              <b>Loop {selected+1} / {h1.length}</b>
              <span>{active.birth.toFixed(3)} – {active.death.toFixed(3)} Å</span>
            </button> : <b>H₀ · Component merges</b>}
          <div className={styles.arrows}>
            <button type="button" aria-label="Previous loop" onClick={() => choose(((selected ?? 0)+h1.length-1)%h1.length)}><ChevronLeft size={16}/></button>
            <button type="button" aria-label="Next loop" onClick={() => choose(((selected ?? -1)+1)%h1.length)}><ChevronRight size={16}/></button>
          </div>
        </div>
        <p>{active && closing ? (epsilon < active.birth
          ? `This loop forms when ${site(closing[0])} and ${site(closing[1])} connect. Select its point to jump ahead.`
          : epsilon >= active.death
            ? 'Triangles now fill this loop. Select its point to see it before it fills.'
            : `${site(closing[0])} and ${site(closing[1])} close the highlighted loop. Select a red point to explore another loop.`)
          : 'All 46 sites start apart. The blue points overlap because all 45 merges occur between 3.76 and 3.87 Å. One component persists.'}</p>
      </div>
    </>
  )
}

function Landscapes({ epsilon, seek }: { epsilon: number; seek: (v: number) => void }) {
  return (
    <section className={styles.landscapes}>
      <div className={styles.row}>
        <h4>Persistence landscapes</h4>
        <a href={csv} download="1crn-pit-gcl.csv" aria-label="Download 300 descriptor values as CSV"><Download size={14}/> 300 values</a>
      </div>
      <p>Each interval gives a triangular curve, rising from birth and falling to zero at death. At 50 distances per dimension, PIT-GCL samples the three highest curves.</p>
      <div className={styles.charts}>
        {landscapes.map(({ grid, layers, min, max },d) => {
          const x = (n: number) => 480*(n-min)/(max-min)
          const y = (v: number) => 86-30*v
          return (
            <div key={d} className={styles.plot} style={{color: d ? 'var(--h1)' : 'var(--h0)'}}>
              <div className={styles.row}>
                <b>{d ? 'H₁ · Loops' : 'H₀ · Components'}</b>
                <span>3 × 50</span>
              </div>
              <svg viewBox="0 0 480 135" role="img" aria-label={'H'+d+' landscapes and three rows of 50 samples'}
                onClick={e => {
                  const pos = new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
                  seek(min+(max-min)*pos.x/480)
                }}>
                <path d="M0 86H480 M0 56H480 M0 26H480" className={styles.grid}/>
                {layers.map((row,k) => (
                  <g key={k}>
                    <polyline points={row.map((v,i) => x(grid[i])+','+y(v)).join(' ')}
                      fill="none" stroke="currentColor" strokeWidth={2.2-k*.2} opacity={1-k*.24}
                      strokeDasharray={k === 0 ? undefined : k === 1 ? '6 3' : '2 3'}/>
                    {row.map((v,i) => <rect key={i} x={x(grid[i])-4} y={94+k*13} width={8} height={11}
                      rx={1} fill="currentColor" opacity={.08+.92*v/2.7}>
                      <title>{`λ${['₁','₂','₃'][k]} · ${grid[i].toFixed(3)} Å · ${v.toFixed(4)}`}</title>
                    </rect>)}
                  </g>
                ))}
                {epsilon>=min && epsilon<=max && <path d={`M${x(epsilon)} 0V135`} stroke="var(--text)" strokeWidth="1.4"/>}
              </svg>
              <div className={styles.row}><span>{min.toFixed(2)} Å</span><span>{max.toFixed(2)} Å</span></div>
            </div>
          )
        })}
      </div>
      <p className={styles.small}>Each strip holds 50 values. The three H₀ curves nearly overlap because the merge distances are so similar. Together the six strips encode the whole filtration, so the vector stays fixed as ε changes.</p>
    </section>
  )
}

export default function PitPlayground() {
  const [epsilon, setEpsilon] = useState(5.5)
  const [selected, setSelected] = useState<number | null>(0)
  const [playing, setPlaying] = useState(false)
  const elapsed = useRef(0)
  const complex = useMemo(() => complexAt(epsilon), [epsilon])
  const cycle = selected != null && alive(h1[selected],epsilon) ? h1[selected].cycle : noCycle

  useEffect(() => {
    if (!playing) return
    const start = performance.now()-elapsed.current
    let id = 0
    const tick = (now: number) => {
      elapsed.current = Math.max(0,now-start)
      const next = round(scaleAt(elapsed.current/1000))
      setEpsilon(next)
      if (next < cutoff) id = requestAnimationFrame(tick)
      else { elapsed.current = 0; setPlaying(false) }
    }
    const hide = () => { if (document.hidden) setPlaying(false) }
    document.addEventListener('visibilitychange', hide)
    id = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(id)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [playing])

  function seek(value: number) {
    setPlaying(false)
    elapsed.current = 0
    setEpsilon(round(Math.max(0, Math.min(cutoff,value))))
  }
  function choose(i: number | null) {
    setSelected(i)
    seek(i == null ? 3.82 : (h1[i].birth+h1[i].death)/2)
  }

  return (
    <div className={styles.lab}>
      <div className={styles.header}>
        <h3>PIT-GCL</h3>
        <a href={paper} target="_blank" rel="noopener noreferrer">Paper <ArrowUpRight size={14}/></a>
        <button type="button" className={styles.play} onClick={() => {
          if (!playing && !elapsed.current) setSelected(0)
          setPlaying(!playing)
        }}>
          {playing ? <Pause size={14} fill="currentColor"/> : <Play size={14} fill="currentColor"/>}
          {playing ? 'Pause' : 'Play filtration'}
        </button>
        <p>How does PIT-GCL turn a protein’s 3D shape into 300 numbers?</p>
      </div>
      <div className={styles.panel}>
        <div>
          <PitCloud complex={complex} epsilon={epsilon} cycle={cycle}/>
          <div className={styles.slider}>
            <div className={styles.row}>
              <label htmlFor="pit-epsilon">Edge threshold ε</label>
              <strong>{epsilon.toFixed(2)} Å</strong>
            </div>
            <input id="pit-epsilon" type="range" min="0" max={cutoff} step=".01"
              value={epsilon} aria-valuetext={epsilon.toFixed(2)+' angstroms'}
              onChange={e => seek(e.currentTarget.valueAsNumber)}/>
            <div className={styles.row}>
              {[0,5,10,15,20].map(value => <button type="button" key={value}
                onClick={() => seek(value)}>{value}</button>)}
            </div>
          </div>
        </div>
        <div className={styles.analysis}>
          <h4>Persistence diagram</h4>
          <div className={styles.metrics}>
            <button type="button" aria-pressed={selected === null} onClick={() => choose(null)}>
              <span>H₀ · Components</span><strong>{complex.components}</strong>
            </button>
            <button type="button" aria-pressed={selected !== null} onClick={() => choose(0)}>
              <span>H₁ · Loops</span><strong>{complex.loops}</strong>
            </button>
          </div>
          <Diagram epsilon={epsilon} selected={selected} choose={choose}/>
          <p className={styles.small}>The shaded region contains features already born and still present at ε. The final component has no finite death and is omitted.</p>
        </div>
      </div>
      <p className={styles.guide}>Each point marks one residue’s Cα atom. When two spheres of radius ε/2 touch or overlap, their centers connect. Three mutually connected sites form a triangle.</p>
      <Landscapes epsilon={epsilon} seek={seek}/>
      <details className={styles.methods}>
        <summary>How PIT-GCL uses the descriptor <ChevronDown size={16}/></summary>
        <div>
          <p><b>Topology.</b> This example uses chain A of crambin (1CRN). We build a Vietoris–Rips complex through triangles up to 20 Å. Only finite H₀ and H₁ intervals enter the vector. Each diagram uses its own grid of 50 interior samples and GUDHI’s √2 scaling.</p>
          <p><b>Per-protein encoding.</b> PIT-GCL projects the global vector and adds it to every projected ESM-2 residue embedding. Cα distances bias attention in four Transformer layers. Both proteins use the same encoder independently.</p>
          <p><b>Interaction prediction.</b> Bidirectional cross-attention connects the two representations. The model pools each side and combines them to predict interaction. Training pairs binary cross-entropy with a contrastive loss (NT-Xent). This demo computes the topology input only.</p>
        </div>
        <a href={paper+'#page=24'} target="_blank" rel="noopener noreferrer">Choi et al. · Figure 3 &amp; Appendix H <ArrowUpRight size={14}/></a>
      </details>
    </div>
  )
}
