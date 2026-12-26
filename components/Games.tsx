import { Play } from 'lucide-react'
import Image from 'next/image'
import { portfolio } from '../data/portfolio'
import { SectionLabel } from './Education'

export default function Games() {
  return (
    <section
      id="games"
      style={{ padding: '100px 32px', maxWidth: '1120px', margin: '0 auto', background: 'var(--bg)' }}
    >
      <SectionLabel index="06" title="Games" />
      <div style={{ display: 'grid', gap: 24 }}>
        {portfolio.games.map((game) => (
          <a
            key={game.url}
            href={game.url}
            className="blackout-card"
            style={{
              display: 'grid',
              alignItems: 'center',
              position: 'relative',
              overflow: 'hidden',
              minHeight: 318,
              background: '#050a10',
              color: '#fff',
              borderRadius: 12,
            }}
          >
            <Image
              src={game.cover}
              alt=""
              fill
              sizes="(max-width: 1120px) 100vw, 1056px"
              style={{ objectFit: 'cover', objectPosition: '68% 36%' }}
            />
            <div
              style={{
                position: 'relative',
                padding: 'clamp(24px, 5vw, 58px)',
                display: 'grid',
                alignContent: 'center',
                height: '100%',
                background: 'linear-gradient(90deg, #03070bef, #03070b8a 48%, transparent 95%)',
              }}
            >
              <p
                style={{
                  fontSize: 12,
                  color: '#96e6da',
                  fontFamily: 'var(--font-geist-mono)',
                  letterSpacing: '.08em',
                  textTransform: 'uppercase',
                }}
              >
                {game.category}
              </p>
              <h3
                style={{
                  fontSize: 'clamp(2rem, 5vw, 3.4rem)',
                  letterSpacing: '-.055em',
                  fontWeight: 680,
                  lineHeight: 1.1,
                  margin: '10px 0 12px',
                }}
              >
                {game.title}
              </h3>
              <p style={{ maxWidth: 350, color: '#e0e8ec', fontSize: 15, lineHeight: 1.6, textWrap: 'pretty' }}>
                {game.description}
              </p>
              <span
                style={{
                  marginTop: 25,
                  justifySelf: 'start',
                  borderRadius: 6,
                  fontSize: 14,
                  fontWeight: 650,
                  padding: '11px 19px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 10,
                  color: '#051219',
                  background: '#e7faf7',
                }}
              >
                <Play size={14} fill="currentColor" /> Play game
              </span>
            </div>
          </a>
        ))}
      </div>
    </section>
  )
}
