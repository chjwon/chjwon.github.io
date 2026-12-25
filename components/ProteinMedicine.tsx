'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChevronDown, Pause, Play } from 'lucide-react'
import C5Comparison from './C5Comparison'
import StructureView from './StructureView'
import styles from './ProteinMedicine.module.css'

// Human C5, SKY59. Fukuzawa et al. (2017) Table 1, doi:10.1038/s41598-017-01087-7.
// The two endpoints are experimental. The log-linear interpolation is illustrative.
const endosome = { ph: 5.8, kd: 168 }
const plasma = { ph: 7.4, kd: .152 }
const freeC5 = 5 // nM, a fixed teaching example, not an in vivo concentration
function binding(ph: number) {
  const t = (ph-endosome.ph) / (plasma.ph-endosome.ph)
  const kd = t === 0 ? endosome.kd : t === 1 ? plasma.kd :
    endosome.kd * (plasma.kd / endosome.kd) ** t
  return { t, kd, fraction: freeC5/(freeC5+kd) }
}
const low = binding(endosome.ph).fraction, high = binding(plasma.ph).fraction

// Chart and pH slider share a horizontal axis.
const curve = Array.from({length: 81}, (_, i) => {
  const { fraction } = binding(endosome.ph+i*.02)
  return (i === 0 ? 'M' : 'L') + i*4 + ' ' + (73-66*fraction).toFixed(3)
}).join(' ')

function BindingChart({ t, fraction }: { t: number; fraction: number }) {
  return (
    <div aria-hidden="true" className={styles.chart}>
      <svg viewBox="0 0 320 80" preserveAspectRatio="none">
        <defs>
          <linearGradient id="c5-fill" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="var(--accent)" stopOpacity=".19" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity=".015" />
          </linearGradient>
        </defs>
        <path d="M0 7H320 M0 40H320 M0 73H320" stroke="var(--link-border)" strokeDasharray="3 4" />
        <path d={curve+' L320 80H0Z'} fill="url(#c5-fill)" />
        <path d={curve} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className={styles.cursor} style={{left: t*100+'%', top: (73-66*fraction)/.8+'%'}} />
    </div>
  )
}

type Motion = { from: number; to: number; cycle: boolean }
export default function ProteinMedicine() {
  const [ph, setPh] = useState(plasma.ph)
  const [motion, setMotion] = useState<Motion | null>(null)
  const direction = useRef(endosome.ph)
  const playing = Boolean(motion?.cycle)
  const { t, kd, fraction } = binding(ph)
  const measured = ph === plasma.ph || ph === endosome.ph
  // A representative pose for an ensemble, never a measured gap or a threshold.
  const release = (high-fraction)/(high-low)

  useEffect(() => {
    if (!motion) return
    const { from, to, cycle } = motion
    const duration = cycle ? 5300 * Math.abs(to-from) / (plasma.ph-endosome.ph) : 840
    const since = performance.now()
    let id = 0
    const tick = (now: number) => {
      const elapsed = Math.max(0, now-since)
      const t = duration ? Math.min(1, elapsed/duration) : 1
      const progress = cycle ? t : t*t*(3-2*t)
      setPh(Math.round((from+(to-from)*progress)*100)/100)
      if (t < 1 || (cycle && elapsed < duration+1100)) {
        id = requestAnimationFrame(tick)
      } else if (cycle && to === endosome.ph) {
        direction.current = plasma.ph
        setMotion({ from: to, to: plasma.ph, cycle: true })
      } else {
        direction.current = to === plasma.ph ? endosome.ph : plasma.ph
        setMotion(null)
      }
    }
    const hide = () => { if (document.hidden) setMotion(null) }
    document.addEventListener('visibilitychange', hide)
    id = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(id)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [motion])

  function select(next: number, animate = false) {
    direction.current = next === endosome.ph ? plasma.ph : endosome.ph
    if (animate && next !== ph && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setMotion({ from: ph, to: next, cycle: false })
    } else {
      setPh(next)
      setMotion(null)
    }
  }
  function play() {
    if (playing) {
      setMotion(null)
      return
    }
    if (ph === endosome.ph) direction.current = plasma.ph
    if (ph === plasma.ph) direction.current = endosome.ph
    setMotion({ from: ph, to: direction.current, cycle: true })
  }

  return (
    <div className={styles.lab}>
      <div className={styles.header}>
        <div>
          <h3>Crovalimab</h3>
          <p>A recycling antibody that binds C5 in plasma and releases it in acidic endosomes.</p>
        </div>
        <button className={styles.play} type="button" onClick={play}>
          {playing ? <Pause size={14} fill="currentColor"/> : <Play size={14} fill="currentColor"/>}
          {playing ? 'Pause cycle' : 'Play cycle'}
        </button>
      </div>
      <div className={styles.panel}>
        <StructureView release={release} />
        <div className={styles.readout}>
          <div className={styles.environment}>
            <label htmlFor="binding-ph">Environment pH</label>
            <span>{ph.toFixed(2)}</span>
          </div>
          <div className={styles.metrics}>
            <div>
              <span>{measured ? 'Measured' : 'Estimated'} K<sub>D</sub></span>
              <strong>{Number(kd.toPrecision(3))} nM</strong>
            </div>
            <div>
              <span>Bound fraction</span>
              <strong>{(fraction*100).toFixed(1)}%</strong>
            </div>
          </div>
          <BindingChart t={t} fraction={fraction} />
          <input id="binding-ph" type="range" min={endosome.ph} max={plasma.ph} step={.01} value={ph}
            aria-valuetext={'pH '+ph.toFixed(2)+', '+(fraction*100).toFixed(1)+' percent bound'}
            onChange={event => select(event.currentTarget.valueAsNumber)} />
          <div className={styles.presets}>
            <button type="button" aria-label="Endosome" aria-pressed={ph === endosome.ph}
              onClick={() => select(endosome.ph, true)}><span>5.8</span> Endosome</button>
            <button type="button" aria-label="Plasma" aria-pressed={ph === plasma.ph}
              onClick={() => select(plasma.ph, true)}>Plasma <span>7.4</span></button>
          </div>
          <div className={styles.explanation}>
            {fraction > .8 ? <>
              <h4>C5 binding is favored</h4>
              <p>Both Fab chains contact C5’s MG1 domain. Select Interface to see the contacts, then lower the pH.</p>
            </> : fraction < .2 ? <>
              <h4>C5 release is favored</h4>
              <p>Changes in charge at the interface weaken binding. C5 can detach, freeing the antibody for reuse.</p>
            </> : <>
              <h4>A mix of bound and free</h4>
              <p>The curve estimates the fraction of sites occupied by C5. Intermediate positions illustrate the shift in binding preference.</p>
            </>}
          </div>
          <p className={styles.note}>The curve models binding at 5 nM free C5. The bound pose is experimental. Separation is schematic.</p>
        </div>
      </div>
      <C5Comparison />
      <details className={styles.sources}>
        <summary>Structure, model and sources <ChevronDown size={15}/></summary>
        <div>
          <p><b>Crystal structure.</b> 5B71 shows a crovalimab (SKY59) Fab and the MG1 domain of human C5. We show assembly 1 (chains A, B and E). Sticks mark residues within 4 Å of the partner in the crystal. The crystallization pH was not reported.</p>
          <p><b>Binding model.</b> Published SKY59 binding measurements with human C5 give K<sub>D</sub> values of 168 nM at pH 5.8 and 0.152 nM at pH 7.4. We interpolate log K<sub>D</sub> between those points. The curve shows equilibrium occupancy, [C5] / ([C5] + K<sub>D</sub>), at an illustrative free C5 concentration of 5 nM.</p>
          <p><b>Motion.</b> The gap represents the shift in the population. Both protein folds stay fixed. The path and playback speed are illustrative. The model does not predict atomic rearrangements or release times in the body.</p>
        </div>
        <div className={styles.links}>
          <a href="https://www.rcsb.org/structure/5B71" target="_blank" rel="noopener noreferrer">RCSB PDB 5B71 <ArrowUpRight size={13}/></a>
          <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC5430875/#Tab1" target="_blank" rel="noopener noreferrer">Binding data · Table 1 <ArrowUpRight size={13}/></a>
          <a href="https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0209509" target="_blank" rel="noopener noreferrer">Antibody recycling <ArrowUpRight size={13}/></a>
        </div>
      </details>
    </div>
  )
}
