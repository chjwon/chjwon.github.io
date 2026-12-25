import { ArrowUpRight } from 'lucide-react'
import { SectionLabel } from './Education'

export default function Games() {
  return (
    <section id="games" style={{ padding: '100px 32px', maxWidth: '1120px', margin: '0 auto', background: 'var(--bg)' }}>
      <SectionLabel index="07" title="Games" />
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24,
        padding: '36px 0', borderBlock: '1px solid var(--border)',
      }}>
        <div>
          <p style={{ color: 'var(--text)', fontSize: '1.02rem', marginBottom: 10 }}>No games yet.</p>
          <a href="#playground" style={{ color: 'var(--accent)', display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: '0.85rem' }}>
            Explore the playground <ArrowUpRight size={15} aria-hidden />
          </a>
        </div>
        <svg width="112" height="68" viewBox="0 0 56 34" shapeRendering="crispEdges" fill="currentColor" aria-hidden style={{ color: 'var(--accent)', maxWidth: '34%' }}>
          <path opacity=".14" d="M9 7h38v3h3v4h2v14h-7v-3h-4v-4H15v4h-4v3H4V14h2v-4h3z" />
          <path d="M9 6h38v2H9zM6 8h3v2H6zm41 0h3v2h-3zM4 10h2v5H4zm46 0h2v5h-2zM2 15h2v14H2zm50 0h2v14h-2zM4 29h7v2H4zm41 0h7v2h-7zM11 26h3v3h-3zm31 0h3v3h-3zM14 23h3v3h-3zm25 0h3v3h-3zM17 21h22v2H17z"/>
          <path d="M13 11h3v3h3v3h-3v3h-3v-3h-3v-3h3zm23 5h3v3h-3zm6-4h3v3h-3z"/>
          <path opacity=".55" d="M23 16h4v2h-4zm6 0h4v2h-4z"/>
        </svg>
      </div>
    </section>
  )
}
