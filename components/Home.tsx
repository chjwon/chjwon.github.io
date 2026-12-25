'use client'

import { ArrowUpRight } from 'lucide-react'
import { portfolio } from '../data/portfolio'
import HeroScene from './HeroScene'
import styles from './Home.module.css'

export default function Home() {
  const { name, title, affiliation, email, github, linkedin, googleScholar, researchInterests, bio } = portfolio
  const links = [
    { label: 'Email', href: `mailto:${email}` },
    { label: 'GitHub', href: github },
    { label: 'LinkedIn', href: linkedin },
    { label: 'Scholar', href: googleScholar },
  ]

  return (
    <section id="home" className={styles.home}>
      <div className={styles.metadata}>
        <span>01 / Portfolio</span>
        <span>{affiliation}</span>
      </div>

      <div className={styles.stage}>
        <div className={styles.intro}>
          <h1>{name}</h1>
          <p className={styles.title}>{title}</p>
          <p className={styles.bio}>{bio}</p>
        </div>
        <HeroScene />
      </div>

      <div className={styles.details}>
        <ul className={styles.interests}>
          {researchInterests.map((topic) => <li key={topic}>{topic}</li>)}
        </ul>
        <div className={styles.links}>
          {links.map(({ label, href }) => (
            <a
              key={label}
              href={href}
              target={href.startsWith('mailto') ? undefined : '_blank'}
              rel="noopener noreferrer"
            >
              {label}
              <ArrowUpRight size={13} strokeWidth={1.6} aria-hidden="true" />
            </a>
          ))}
        </div>
      </div>
    </section>
  )
}
