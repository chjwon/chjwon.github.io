'use client'

import { useEffect, useState } from 'react'
import { portfolio } from '../data/portfolio'

const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'Education', href: '#education' },
  { label: 'Research', href: '#research' },
  { label: 'Playground', href: '#playground' },
  { label: 'AI Activity', href: '#activity' },
  { label: 'Games', href: '#games' },
  { label: 'Projects & Interests', href: '#others' },
  { label: 'Now', href: '#where-am-i-now' },
]

export type Theme = 'dark' | 'light' | 'glass'
const THEMES: Theme[] = ['dark', 'light', 'glass']

export default function NavBar() {
  const [activeSection, setActiveSection] = useState('home')
  const [menuOpen, setMenuOpen] = useState(false)
  const [theme, setTheme] = useState<Theme>('dark')

  /* Sync theme state with whatever the anti-flash script set */
  useEffect(() => {
    const current = document.documentElement.getAttribute('data-theme')
    if (current === 'light' || current === 'glass') setTheme(current)
  }, [])

  // Track the section under the header even when the content spans several screens.
  useEffect(() => {
    const sections = NAV_LINKS.map(({ href }) => document.querySelector(href))
    const update = () => {
      const cutoff = Math.min(220, window.innerHeight * 0.35)
      let id = 'home'
      for (const section of sections) {
        if (section && section.getBoundingClientRect().top <= cutoff) id = section.id
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
        id = 'where-am-i-now'
      }
      setActiveSection(id)
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  const handleNavClick = () => setMenuOpen(false)

  const applyTheme = (next: Theme) => {
    if (next === theme) return
    setTheme(next)
    /* Add transition class for smooth palette switch, remove after animation */
    document.documentElement.classList.add('theme-transition')
    document.documentElement.setAttribute('data-theme', next)
    try { localStorage.setItem('theme', next) } catch { /* ignore */ }
    setTimeout(() => document.documentElement.classList.remove('theme-transition'), 400)
  }

  /* Segmented theme control, shared by desktop and mobile */
  const themeSegment = (
    <div
      style={{
        display: 'flex',
        border: '1px solid var(--border)',
        borderRadius: '2px',
        overflow: 'hidden',
      }}
      role="group"
      aria-label="Theme"
    >
      {THEMES.map((t) => {
        const isActive = theme === t
        return (
          <button
            key={t}
            onClick={() => applyTheme(t)}
            style={{
              padding: '5px 8px',
              background: isActive ? 'var(--hover-bg)' : 'none',
              border: 'none',
              cursor: 'pointer',
              fontSize: '0.62rem',
              fontFamily: 'var(--font-geist-mono), monospace',
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: isActive ? 'var(--text-primary)' : 'var(--text-ghost)',
              transition: 'color 0.2s, background 0.2s',
            }}
            onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.color = 'var(--text-muted)' }}
            onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.color = 'var(--text-ghost)' }}
            aria-pressed={isActive}
            aria-label={`Switch to ${t} mode`}
          >
            {t}
          </button>
        )
      })}
    </div>
  )

  const initials = portfolio.name.split(' ').map((n) => n[0]).join('')

  return (
    <nav
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 100,
        background: 'var(--nav-bg)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        borderBottom: '1px solid var(--border)',
      }}
    >
      <div
        style={{
          maxWidth: '1120px',
          margin: '0 auto',
          padding: '0 32px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: '60px',
        }}
      >
        {/* Name / Initials */}
        <a
          href="#home"
          onClick={handleNavClick}
          style={{
            fontSize: '0.8rem',
            fontWeight: 600,
            color: 'var(--text)',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            fontFamily: 'var(--font-geist-mono), monospace',
            transition: 'color 0.2s',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
          onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text)')}
        >
          {initials}
        </a>

        {/* Desktop nav */}
        <div style={{ display: 'flex', gap: '2px', alignItems: 'center' }} className="nav-desktop">
          {NAV_LINKS.map(({ label, href }) => {
            const id = href.replace('#', '')
            const isActive = activeSection === id
            return (
              <a
                key={href}
                href={href}
                aria-current={isActive ? 'location' : undefined}
                onClick={handleNavClick}
                style={{
                  padding: '8px 10px',
                  fontSize: '0.72rem',
                  fontWeight: 500,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  fontFamily: 'var(--font-geist-mono), monospace',
                  color: isActive ? 'var(--text-primary)' : 'var(--text-faint)',
                  transition: 'color 0.2s',
                }}
                onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.color = 'var(--text-muted)' }}
                onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.color = 'var(--text-faint)' }}
              >
                {label}
              </a>
            )
          })}

          {/* Theme segmented control */}
          <div style={{ marginLeft: '8px' }}>{themeSegment}</div>
        </div>

        {/* Mobile: theme toggle + hamburger */}
        <div style={{ display: 'none', alignItems: 'center', gap: '12px' }} className="nav-mobile-btn">
          {themeSegment}
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--text-muted)',
              fontSize: '0.75rem',
              fontFamily: 'var(--font-geist-mono), monospace',
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              padding: '4px',
            }}
            aria-label="Toggle menu"
            aria-expanded={menuOpen}
          >
            {menuOpen ? 'close' : 'menu'}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div
          className="nav-mobile-menu"
          style={{
            background: 'var(--nav-mobile-bg)',
            borderTop: '1px solid var(--border)',
            padding: '16px 32px 24px',
            maxHeight: 'calc(100dvh - 60px)',
            overflowY: 'auto',
          }}
        >
          {NAV_LINKS.map(({ label, href }) => {
            const id = href.replace('#', '')
            const isActive = activeSection === id
            return (
              <a
                key={href}
                href={href}
                aria-current={isActive ? 'location' : undefined}
                onClick={handleNavClick}
                style={{
                  display: 'block',
                  padding: '12px 0',
                  fontSize: '0.85rem',
                  fontWeight: 500,
                  letterSpacing: '0.04em',
                  color: isActive ? 'var(--text-primary)' : 'var(--text-dim)',
                  borderBottom: '1px solid var(--border-subtle)',
                  transition: 'color 0.2s',
                }}
              >
                {label}
              </a>
            )
          })}
        </div>
      )}

      <style>{`
        @media (max-width: 1040px) {
          .nav-desktop { display: none !important; }
          .nav-mobile-btn { display: flex !important; }
        }
        @media (min-width: 1041px) {
          .nav-mobile-menu { display: none !important; }
        }
      `}</style>
    </nav>
  )
}
