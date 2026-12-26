'use client'

import { useRef, useState } from 'react'
import Image from 'next/image'
import { X } from 'lucide-react'
import OrgLogo from './OrgLogo'
import { portfolio, type Publication, type Experience } from '../data/portfolio'
import { SectionLabel } from './Education'

export default function Research() {
  const { publications, experience, researchInterests } = portfolio
  const [tab, setTab] = useState<'publications' | 'experience'>('publications')

  const published = publications.filter((p) => p.status === 'published')
  const underReview = publications.filter((p) => p.status === 'under_review')

  return (
    <section
      id="research"
      style={{
        background: 'var(--bg)',
        padding: '120px 32px',
        maxWidth: '1120px',
        margin: '0 auto',
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      <SectionLabel index="03" title="Research" />

      {/* Research areas — single line */}
      <p
        style={{
          fontFamily: 'var(--font-geist-mono), monospace',
          fontSize: '0.7rem',
          color: 'var(--text-ghost)',
          letterSpacing: '0.05em',
          textTransform: 'uppercase',
          marginBottom: '28px',
        }}
      >
        {researchInterests.join('  ·  ')}
      </p>

      {/* Tab toggle */}
      <div
        style={{
          display: 'flex',
          gap: '0',
          marginBottom: '32px',
          borderBottom: '1px solid var(--border)',
        }}
      >
        {(['publications', 'experience'] as const).map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
            style={{
              padding: '10px 0',
              marginRight: '32px',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              fontSize: '0.72rem',
              fontFamily: 'var(--font-geist-mono), monospace',
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: tab === t ? 'var(--text)' : 'var(--text-ghost)',
              borderBottom: tab === t ? '1px solid var(--text)' : '1px solid transparent',
              marginBottom: '-1px',
              transition: 'color 0.2s',
            }}
            onMouseEnter={(e) => { if (tab !== t) e.currentTarget.style.color = 'var(--text-dim)' }}
            onMouseLeave={(e) => { if (tab !== t) e.currentTarget.style.color = 'var(--text-ghost)' }}
          >
            {t === 'publications' ? 'Publications' : 'Experience'}
          </button>
        ))}
      </div>

      {/* Publications view */}
      {tab === 'publications' && (
        <div>
          {published.length > 0 && (
            <div style={{ marginBottom: '56px' }}>
              <h3
                style={{
                  fontFamily: 'var(--font-geist-mono), monospace',
                  fontSize: '0.65rem',
                  color: 'var(--text-ghost)',
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  marginBottom: '24px',
                }}
              >
                Published
              </h3>
              <div>
                {published.map((pub, i) => (
                  <PubRow key={pub.title} pub={pub} index={i + 1} />
                ))}
              </div>
            </div>
          )}

          {underReview.length > 0 && (
            <div>
              <h3
                style={{
                  fontFamily: 'var(--font-geist-mono), monospace',
                  fontSize: '0.65rem',
                  color: 'var(--text-ghost)',
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  marginBottom: '24px',
                }}
              >
                Under Review
              </h3>
              <div>
                {underReview.map((pub, i) => (
                  <PubRow key={pub.title} pub={pub} index={i + 1} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Experience view */}
      {tab === 'experience' && (
        <div>
          {experience.map((exp, i) => (
            <ExpRow key={exp.role} exp={exp} isFirst={i === 0} />
          ))}
        </div>
      )}
    </section>
  )
}

function PaperFigure({ title, figure }: { title: string; figure: NonNullable<Publication['figure']> }) {
  const dialog = useRef<HTMLDialogElement>(null)

  return (
    <>
      <button
        type="button"
        className="paper-thumbnail"
        aria-label={`Enlarge figure for ${title}`}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <Image src={figure.thumbnail ?? figure.src} alt="" fill style={{ objectFit: 'contain' }} />
      </button>
      <dialog
        ref={dialog}
        className="paper-preview"
        aria-label={title}
        onClick={event => {
          if (event.target === event.currentTarget) event.currentTarget.close()
        }}
      >
        <figure>
          <header>
            <span>{title}</span>
            <button type="button" aria-label="Close figure" onClick={() => dialog.current?.close()}>
              <X size={20} aria-hidden="true" />
            </button>
          </header>
          <Image src={figure.src} alt={figure.alt} width={760} height={440} />
          <figcaption>
            <p aria-hidden="true">{figure.alt}</p>
            {figure.sourceUrl ? (
              <a href={figure.sourceUrl} target="_blank" rel="noopener noreferrer">{figure.source} ↗</a>
            ) : figure.source}
          </figcaption>
        </figure>
      </dialog>
    </>
  )
}

function PubRow({ pub, index }: { pub: Publication; index: number }) {
  return (
    <div className="publication-row">
      {pub.figure ? <PaperFigure title={pub.title} figure={pub.figure} /> : (
        <span style={{ font: '0.7rem var(--font-geist-mono), monospace', color: 'var(--text-faint)' }}>
          {String(index).padStart(2, '0')}
        </span>
      )}

      {/* Title + authors */}
      <div>
        <h4
          style={{
            fontSize: '0.95rem',
            fontWeight: 500,
            color: 'var(--text)',
            lineHeight: 1.4,
            marginBottom: '6px',
            letterSpacing: '-0.005em',
            textWrap: 'balance',
          }}
        >
          {pub.link ? (
            <a
              href={pub.link}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'inherit', transition: 'color 0.2s' }}
              onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
              onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text)')}
            >
              {pub.title}&nbsp;↗
            </a>
          ) : pub.title}
        </h4>
        <p
          style={{
            fontSize: '0.78rem',
            color: 'var(--text-faint)',
            lineHeight: 1.5,
            marginBottom: pub.award ? '8px' : '0',
          }}
        >
          {pub.authors}
        </p>
        {pub.award && (
          <span
            style={{
              fontFamily: 'var(--font-geist-mono), monospace',
              fontSize: '0.62rem',
              color: 'var(--award-color)',
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              borderBottom: '1px solid var(--award-border)',
              paddingBottom: '1px',
            }}
          >
            {pub.awardLink ? (
              <a href={pub.awardLink} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'none' }}>
                {pub.award}
              </a>
            ) : (
              pub.award
            )}
          </span>
        )}
      </div>

      {/* Venue + acceptance */}
      <div className="publication-venue">
        <span
          style={{
            fontFamily: 'var(--font-geist-mono), monospace',
            fontSize: '0.68rem',
            color: 'var(--text-faint)',
            display: 'block',
            marginBottom: pub.acceptance ? '4px' : '0',
          }}
        >
          {pub.venue}
        </span>
        {pub.demo && (
          <a href={pub.demo} style={{ display: 'block', color: 'var(--accent)', marginTop: 6, fontSize: '.8rem' }}>
            Interactive demo ↓
          </a>
        )}
        {pub.acceptance && (
          <span
            style={{
              fontFamily: 'var(--font-geist-mono), monospace',
              fontSize: '0.6rem',
              color: 'var(--text-ghost)',
            }}
          >
            {pub.acceptance} acc.
          </span>
        )}
      </div>
    </div>
  )
}

function ExpRow({ exp, isFirst }: { exp: Experience; isFirst: boolean }) {
  return (
    <div
      className="resume-row"
      style={{
        padding: '28px 0',
        borderTop: isFirst ? '1px solid var(--border)' : '1px solid var(--border-subtle)',
        borderBottom: '1px solid var(--border-subtle)',
        transition: 'background 0.2s',
      }}
      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--hover-bg-strong)')}
      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
    >
      <OrgLogo logo={exp.logo} abbreviation={exp.abbreviation} fit={exp.logoFit} />
      <div style={{ gridArea: 'details' }}>
        <p
          style={{
            fontFamily: 'var(--font-geist-mono), monospace',
            fontSize: '0.65rem',
            color: 'var(--text-ghost)',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            marginBottom: '8px',
          }}
        >
          {exp.org}
        </p>
        <h3
          style={{
            fontSize: '1rem',
            fontWeight: 500,
            color: 'var(--text)',
            marginBottom: '6px',
            letterSpacing: '-0.01em',
          }}
        >
          {exp.role}
        </h3>
        {(exp.mentor || exp.advisor) && (
          <p style={{ fontSize: '0.78rem', color: 'var(--text-faint)' }}>
            {exp.mentor ? 'Mentor' : 'Advisor'}: {exp.mentor ?? exp.advisor}
          </p>
        )}
      </div>

      <span
        style={{
          gridArea: 'period',
          fontFamily: 'var(--font-geist-mono), monospace',
          fontSize: '0.72rem',
          color: 'var(--text-faint)',
          whiteSpace: 'nowrap',
        }}
      >
        {exp.period}
      </span>
    </div>
  )
}
