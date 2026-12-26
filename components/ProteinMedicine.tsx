'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, ChevronDown, Pause, Play } from 'lucide-react'
import data from '../data/crovalimab.json'
import BindingModel from './BindingModel'
import C5Comparison from './C5Comparison'
import StructureView from './StructureView'
import { lastFrame, loadTrajectory, type Run, type Trajectory } from './crovalimabTrajectory'
import styles from './ProteinMedicine.module.css'

function RunChart({ trajectory, frame, seek }: {
  trajectory: Trajectory | null
  frame: number
  seek: (frame: number) => void
}) {
  const [rmsd, setRmsd] = useState(false)
  const series = rmsd ? trajectory?.rmsd : trajectory?.contacts
  // Keep the vertical scale fixed across replicas. RMSD is stored in 0.01 Å.
  const top = rmsd ? 16 : 60, bottom = rmsd ? 0 : 30
  const factor = rmsd ? 100 : 1
  const path = useMemo(() => series && Array.from(series, (n,i) =>
    (i ? 'L' : 'M') + (i*360/lastFrame).toFixed(1) + ' ' +
    ((top-n/factor)*90/(top-bottom)).toFixed(2)).join(''), [series, top, bottom, factor])
  const x = frame*360/lastFrame
  const contacts = trajectory?.contacts[frame] ?? '–'
  const deviation = trajectory ? (trajectory.rmsd[frame]/100).toFixed(2)+' Å' : '–'
  function scrub(e: React.PointerEvent<SVGSVGElement>) {
    if (!series) return
    const box = e.currentTarget.getBoundingClientRect()
    seek(Math.round(Math.max(0, Math.min(1, (e.clientX-box.left)/box.width))*lastFrame))
  }
  return (
    <>
      <div className={styles.metrics} role="group" aria-label="Plot metric">
        <button type="button" aria-label={'Plot contact pairs, '+contacts} aria-pressed={!rmsd} onClick={() => setRmsd(false)}>
          <span>Contact pairs</span><strong>{contacts}</strong>
        </button>
        <button type="button" aria-label={'Plot MG1 RMSD, '+deviation} aria-pressed={rmsd} onClick={() => setRmsd(true)}>
          <span>MG1 RMSD</span><strong>{deviation}</strong>
        </button>
      </div>
      <div className={styles.trace} aria-hidden="true">
        <div className={styles.scale}><span>{top}</span><span>{(top+bottom)/2}</span><span>{bottom}</span></div>
        <svg viewBox="0 0 360 90" preserveAspectRatio="none"
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); scrub(e) }}
          onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e) }}>
          <path d="M0 0H360 M0 45H360 M0 90H360" stroke="var(--link-border)" strokeDasharray="3 4" />
          {series && <>
            <path d={path} fill="none" stroke="var(--accent)" strokeOpacity=".72" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <path d={'M'+x+' 0V90'} stroke="var(--text)" strokeWidth="1.5" />
            <circle cx={x} cy={(top-series[frame]/factor)*90/(top-bottom)} r={4.8} fill="var(--accent)" stroke="var(--bg)" strokeWidth={2}/>
          </>}
        </svg>
        <div className={styles.axis}><span>0</span><span>50</span><span>100 ns</span></div>
      </div>
    </>
  )
}

function Methods() {
  return (
    <details className={styles.sources}>
      <summary>Simulation results, methods and sources <ChevronDown size={15}/></summary>
      <table className={styles.results}>
        <caption>Means over 1,000 snapshots per 100 ns run</caption>
        <thead><tr><th>pH</th><th>Run</th><th>Contacts</th><th>Range</th><th>MG1 RMSD</th></tr></thead>
        <tbody>
          {Object.entries(data.runs).map(([name, run]) => (
            <tr key={name}><td>{run.ph}</td><td>{run.replica}</td><td>{run.meanContacts.toFixed(1)}</td>
              <td>{run.minContacts}–{run.maxContacts}</td><td>{run.meanRmsd.toFixed(2)} Å</td></tr>
          ))}
        </tbody>
      </table>
      <p className={styles.interpretation}>The contact ranges overlap between pH conditions. These short runs show fluctuations within the complex and cannot establish a release rate or an equilibrium binding affinity.</p>
      <div>
        <p><b>Starting model.</b> We used the crovalimab Fab and C5 MG1 from PDB 5B71 (A, B and E). We filled the missing C5 loop at residues 90–98 from 9T6J and modeled two missing residues in the heavy chain.</p>
        <p><b>Simulation.</b> We ran two OpenMM simulations per condition at 310 K with explicit water and fixed histidine protonation states. The pH labels describe those assignments. Each trajectory samples one condition throughout.</p>
        <p><b>Playback.</b> After correcting for periodic boundaries, we aligned each frame to the starting model using all Fab Cα atoms. Ribbons follow the simulated Cα positions with secondary structure assigned from the starting model. Sticks show residues within 4 Å of the other partner in the starting model. Snapshots span 0.02 to 99.92 ns at 0.1 ns intervals.</p>
      </div>
      <div className={styles.links}>
        <a href="https://www.rcsb.org/structure/5B71" target="_blank" rel="noopener noreferrer">PDB 5B71 <ArrowUpRight size={13}/></a>
        <a href="https://www.rcsb.org/structure/9T6J" target="_blank" rel="noopener noreferrer">PDB 9T6J <ArrowUpRight size={13}/></a>
        <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC5430875/#Tab1" target="_blank" rel="noopener noreferrer">Binding data · Table 1 <ArrowUpRight size={13}/></a>
        <a href="https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0209509" target="_blank" rel="noopener noreferrer">Antibody recycling <ArrowUpRight size={13}/></a>
      </div>
    </details>
  )
}

const simulations = [
  { label: '7.4 Plasma', ids: ['ph74-r1','ph74-r2'] },
  { label: '5.8 Endosome', ids: ['ph58-r1','ph58-r2'] },
] as const

function Simulation() {
  const [run, setRun] = useState<Run>('ph74-r1')
  const [loaded, setLoaded] = useState<Trajectory | null>(null)
  const trajectory = loaded?.run === run ? loaded : null
  const buffered = useRef(0)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [frame, setFrame] = useState(0)
  const [speed, setSpeed] = useState(1)
  const stats = data.runs[run]
  const current = simulations.find(({ ids }) => ids.some(id => id === run))!

  useEffect(() => {
    const controller = new AbortController()
    buffered.current = 0
    loadTrajectory(run, controller.signal, result => {
      if (controller.signal.aborted) return
      buffered.current = result.available
      setLoaded(result)
    }).catch(() => {
      if (controller.signal.aborted) return
      setPlaying(false)
      setLoaded(null)
      setFailed(true)
    })
    return () => controller.abort()
  }, [run, attempt])

  useEffect(() => {
    if (!playing) return
    // 20 saved snapshots/s at 1×. Never blend coordinates between replicas.
    const timer = setInterval(() => setFrame(i => i+1 < buffered.current ? i+1 : i), 50/speed)
    const hide = () => { if (document.hidden) setPlaying(false) }
    document.addEventListener('visibilitychange', hide)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [playing, speed])

  useEffect(() => { if (frame === lastFrame) setPlaying(false) }, [frame])

  function select(next: Run) {
    if (next === run) return
    setPlaying(false)
    setLoaded(null)
    setFailed(false)
    setRun(next)
  }
  function seek(i: number) {
    setPlaying(false)
    setFrame(i)
  }
  function play() {
    if (frame === lastFrame) setFrame(0)
    setPlaying(!playing)
  }

  return (
    <>
      <div className={styles.header}>
        <div>
          <h3>Crovalimab</h3>
          <p>Explore four 100 ns molecular dynamics simulations of the antibody fragment bound to C5.</p>
        </div>
        <button className={styles.play} type="button" onClick={play} disabled={!trajectory}>
          {playing ? <Pause size={14} fill="currentColor"/> : <Play size={14} fill="currentColor"/>}
          {playing ? 'Pause MD' : frame === lastFrame ? 'Replay MD' : 'Play MD'}
        </button>
      </div>
      <div className={styles.panel}>
        <StructureView trajectory={trajectory} frame={frame} speed={speed} setSpeed={setSpeed}
          seek={seek} failed={failed}
          retry={() => { setFailed(false); setAttempt(i => i+1) }} />
        <div className={styles.readout}>
          <div className={styles.conditions}>
            <div>
              <h4>Simulation pH</h4>
              <div className={styles.segment} role="group" aria-label="Simulation pH">
                {simulations.map(condition => (
                  <button key={condition.label} type="button" aria-pressed={condition === current}
                    onClick={() => select(condition.ids[stats.replica-1])}>{condition.label}</button>
                ))}
              </div>
            </div>
            <div>
              <h4>Replicate</h4>
              <div className={styles.segment} role="group" aria-label="Replicate">
                {current.ids.map((id,i) => <button key={i} type="button" aria-label={'Replicate '+(i+1)}
                  aria-pressed={run === id} onClick={() => select(id)}>R{i+1}</button>)}
              </div>
            </div>
          </div>
          <RunChart trajectory={trajectory} frame={frame} seek={seek} />
          <div className={styles.explanation}>
            <h4>C5 stays in contact</h4>
            <p>This run has {stats.minContacts}–{stats.maxContacts} contact pairs per frame, with an average of {stats.meanContacts.toFixed(1)}. None of the four simulations captures a full release.</p>
          </div>
          <p className={styles.note}>A contact means two residues across the Fab–C5 interface have heavy atoms within 4.5 Å. RMSD measures the displacement of MG1 Cα atoms from the starting model after Fab alignment.</p>
        </div>
      </div>
    </>
  )
}

export default function ProteinMedicine() {
  return (
    <div className={styles.lab}>
      <Simulation />
      <BindingModel />
      <C5Comparison />
      <Methods />
    </div>
  )
}
