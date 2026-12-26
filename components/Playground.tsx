'use client'

import { useEffect, useRef, useState } from 'react'
import { SectionLabel } from './Education'
import PitPlayground from './PitPlayground'
import ProteinMedicine from './ProteinMedicine'

type RepStyle = 'cartoon' | 'stick' | 'sphere'

interface GLViewer {
  clear: () => void
  addModel: (data: string, format: string) => void
  setStyle: (sel: object, style: object) => void
  addStyle: (sel: object, style: object) => void
  zoomTo: () => void
  render: () => void
  spin: (on: boolean) => void
  resize: () => void
}

const SAMPLES = [
  { label: '1CRN — Crambin (protein, .pdb)', file: 'samples/1crn.pdb', format: 'pdb' },
  { label: '1BNA — B-DNA (nucleic acid, .cif)', file: 'samples/1bna.cif', format: 'cif' },
]

const REP_STYLES: RepStyle[] = ['cartoon', 'stick', 'sphere']

function styleSpec(rep: RepStyle): object {
  switch (rep) {
    case 'cartoon':
      return { cartoon: { color: 'spectrum' } }
    case 'stick':
      return { stick: { radius: 0.15 } }
    case 'sphere':
      return { sphere: { scale: 0.3 } }
  }
}

const views = [
  ['pit-gcl', 'PIT-GCL'],
  ['molecular-viewer', 'Molecular Viewer'],
  ['protein-medicine', 'Protein Medicine'],
] as const

export default function Playground() {
  const [view, setView] = useState<typeof views[number][0]>('pit-gcl')

  useEffect(() => {
    function visit() {
      const tab = views.find(([id]) => '#'+id === window.location.hash)
      if (tab) setView(tab[0])
    }
    visit()
    window.addEventListener('hashchange', visit)
    return () => window.removeEventListener('hashchange', visit)
  }, [])

  return (
    <section id="playground" style={{ background: 'var(--bg)', padding: '100px 32px', maxWidth: '1120px', margin: '0 auto' }}>
      <SectionLabel index="04" title="Playground" />
      <div role="group" aria-label="Playground" style={{
        display: 'flex', gap: 'clamp(10px, 3vw, 36px)', margin: '-20px 0 28px', borderBottom: '1px solid var(--border)',
        scrollMarginTop: 100,
      }}>
        {views.map(([id, label]) => (
          <button id={id} key={id} type="button" aria-pressed={view === id} onClick={() => {
            setView(id)
            window.history.replaceState(window.history.state, '', '#'+id)
          }} style={{
            scrollMarginTop: 100, whiteSpace: id === 'pit-gcl' ? 'nowrap' : 'normal',
            fontFamily: 'var(--font-geist-mono), monospace', letterSpacing: '.05em', fontSize: 'clamp(.63rem, 2.6vw, .74rem)',
            textTransform: 'uppercase', background: 'none', border: 'none', cursor: 'pointer', padding: '10px 0 14px',
            borderBottom: view === id ? '2px solid var(--accent)' : '2px solid transparent',
            color: view === id ? 'var(--text-primary)' : 'var(--text-faint)',
          }}>
            {label}
          </button>
        ))}
      </div>
      {view === 'pit-gcl' && <PitPlayground />}
      <div hidden={view !== 'molecular-viewer'}><MolecularViewer active={view === 'molecular-viewer'} /></div>
      {view === 'protein-medicine' && <ProteinMedicine />}
    </section>
  )
}

function MolecularViewer({ active }: { active: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<GLViewer | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [structureName, setStructureName] = useState<string | null>(null)
  const [rep, setRep] = useState<RepStyle>('cartoon')
  const [spinning, setSpinning] = useState(true)
  const [dragOver, setDragOver] = useState(false)

  useEffect(() => {
    return () => {
      viewerRef.current?.spin(false)
      viewerRef.current = null
    }
  }, [])

  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    if (active) viewer.resize()
    viewer.spin(active && spinning)
  }, [active, spinning, structureName])

  const applyStyle = (viewer: GLViewer, style: RepStyle) => {
    viewer.setStyle({}, styleSpec(style))
    /* Hetero atoms (ligands, waters excluded) have no cartoon — always show as sticks */
    if (style === 'cartoon') {
      viewer.addStyle({ hetflag: true }, { stick: { radius: 0.15 } })
    }
    viewer.render()
  }

  const loadStructure = async (data: string, format: string, name: string) => {
    setLoading(true)
    setError(null)
    try {
      const $3Dmol = await import('3dmol')
      if (!containerRef.current) return
      let viewer = viewerRef.current
      if (!viewer) {
        viewer = $3Dmol.createViewer(containerRef.current, {
          backgroundAlpha: 0,
        }) as unknown as GLViewer
        viewerRef.current = viewer
      }
      viewer.clear()
      viewer.addModel(data, format)
      applyStyle(viewer, rep)
      viewer.zoomTo()
      viewer.render()
      setStructureName(name)
    } catch (e) {
      setError(`Failed to load structure: ${e instanceof Error ? e.message : String(e)}`)
      setStructureName(null)
    } finally {
      setLoading(false)
    }
  }

  const detectFormat = (filename: string): string | null => {
    const ext = filename.split('.').pop()?.toLowerCase()
    if (ext === 'pdb' || ext === 'ent') return 'pdb'
    if (ext === 'cif' || ext === 'mmcif') return 'cif'
    return null
  }

  const handleFile = (file: File) => {
    const format = detectFormat(file.name)
    if (!format) {
      setError('Unsupported file type — please provide a .pdb or .cif file.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => loadStructure(String(reader.result), format, file.name)
    reader.onerror = () => setError('Could not read the file.')
    reader.readAsText(file)
  }

  const loadSample = async (sample: (typeof SAMPLES)[number]) => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(sample.file)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const text = await res.text()
      await loadStructure(text, sample.format, sample.label.split(' — ')[0])
    } catch (e) {
      setError(`Failed to fetch sample: ${e instanceof Error ? e.message : String(e)}`)
      setLoading(false)
    }
  }

  const changeRep = (next: RepStyle) => {
    setRep(next)
    const viewer = viewerRef.current
    if (viewer && structureName) applyStyle(viewer, next)
  }

  const toggleSpin = () => {
    const next = !spinning
    setSpinning(next)
  }

  const controlButton = (label: string, isActive: boolean, onClick: () => void) => (
    <button
      key={label}
      onClick={onClick}
      style={{
        padding: '5px 10px',
        background: isActive ? 'var(--hover-bg)' : 'none',
        border: '1px solid var(--border)',
        borderRadius: '2px',
        cursor: 'pointer',
        fontSize: '0.62rem',
        fontFamily: 'var(--font-geist-mono), monospace',
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        color: isActive ? 'var(--text-primary)' : 'var(--text-faint)',
        transition: 'color 0.2s, background 0.2s',
      }}
    >
      {label}
    </button>
  )

  return (
    <>
      <p
        style={{
          fontSize: '0.85rem',
          color: 'var(--text-muted)',
          maxWidth: '560px',
          marginBottom: '40px',
          lineHeight: 1.6,
        }}
      >
        A small molecular viewer. Drop a <span style={{ fontFamily: 'var(--font-geist-mono), monospace' }}>.pdb</span> or{' '}
        <span style={{ fontFamily: 'var(--font-geist-mono), monospace' }}>.cif</span> structure file below, or load a
        sample — everything renders in your browser.
      </p>

      {/* Controls row */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '10px',
          alignItems: 'center',
          marginBottom: '16px',
        }}
      >
        {SAMPLES.map((s) =>
          controlButton(s.label.split(' — ')[0], structureName === s.label.split(' — ')[0], () => loadSample(s))
        )}
        <label
          style={{
            padding: '5px 10px',
            border: '1px dashed var(--border)',
            borderRadius: '2px',
            cursor: 'pointer',
            fontSize: '0.62rem',
            fontFamily: 'var(--font-geist-mono), monospace',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: 'var(--text-faint)',
          }}
        >
          upload file
          <input
            type="file"
            accept=".pdb,.ent,.cif,.mmcif"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) handleFile(file)
              e.target.value = ''
            }}
          />
        </label>

        <span style={{ flex: 1 }} />

        {REP_STYLES.map((s) => controlButton(s, rep === s, () => changeRep(s)))}
        {controlButton('spin', spinning, toggleSpin)}
      </div>

      {/* Viewer / drop zone */}
      <div
        className="glass-card"
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          const file = e.dataTransfer.files?.[0]
          if (file) handleFile(file)
        }}
        style={{
          position: 'relative',
          height: '480px',
          background: 'var(--surface)',
          border: dragOver ? '1px dashed var(--text-muted)' : '1px solid var(--border)',
          borderRadius: '4px',
          overflow: 'hidden',
        }}
      >
        <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />

        {/* Empty / status overlay */}
        {!structureName && !loading && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none',
            }}
          >
            <p
              style={{
                fontFamily: 'var(--font-geist-mono), monospace',
                fontSize: '0.7rem',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: 'var(--text-faint)',
              }}
            >
              {dragOver ? 'drop to load' : 'drop a .pdb / .cif file here'}
            </p>
          </div>
        )}
        {loading && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none',
            }}
          >
            <p
              style={{
                fontFamily: 'var(--font-geist-mono), monospace',
                fontSize: '0.7rem',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
              }}
            >
              loading…
            </p>
          </div>
        )}
      </div>

      {/* Status line */}
      <div style={{ marginTop: '12px', minHeight: '1.2em' }}>
        {error ? (
          <p style={{ fontSize: '0.75rem', color: '#c0564a', fontFamily: 'var(--font-geist-mono), monospace' }}>
            {error}
          </p>
        ) : structureName ? (
          <p
            style={{
              fontSize: '0.68rem',
              color: 'var(--text-faint)',
              fontFamily: 'var(--font-geist-mono), monospace',
              letterSpacing: '0.06em',
            }}
          >
            loaded: {structureName} — drag to rotate, scroll to zoom
          </p>
        ) : null}
      </div>
    </>
  )
}
