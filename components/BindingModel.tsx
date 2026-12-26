'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Pause, Play } from 'lucide-react'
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
export default function BindingModel() {
  const [ph, setPh] = useState(plasma.ph)
  const [motion, setMotion] = useState<Motion | null>(null)
  const direction = useRef(endosome.ph)
  const playing = Boolean(motion?.cycle)
  const { t, kd, fraction } = binding(ph)
  const measured = ph === plasma.ph || ph === endosome.ph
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
    <details className={styles.sources} onToggle={e => { if (!e.currentTarget.open) setMotion(null) }}>
      <summary>How pH affects C5 binding <ChevronDown size={15}/></summary>
      <div className={styles.model}>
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
        </div>
        <div className={styles.explanation}>
          <h4>{fraction > .8 ? 'C5 binding is favored' : fraction < .2 ? 'C5 release is favored' : 'A mix of bound and free'}</h4>
          <p>Crovalimab is a recycling antibody. It binds C5 tightly in plasma and can release it in acidic endosomes.</p>
          <p>We interpolate log K<sub>D</sub> between the two published measurements and calculate occupancy as [C5] / ([C5] + K<sub>D</sub>). Here we assume 5 nM free C5. The slider controls this equilibrium model independently of the simulations.</p>
          <button className={styles.play} type="button" onClick={play}>
            {playing ? <Pause size={14} fill="currentColor"/> : <Play size={14} fill="currentColor"/>}
            {playing ? 'Pause cycle' : 'Play cycle'}
          </button>
        </div>
      </div>
    </details>
  )
}
