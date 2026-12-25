import Image from 'next/image'
import { useState } from 'react'

type Props = {
  logo: string
  abbreviation: string
  seal?: boolean
  fit?: 'contain' | 'cover'
}

export default function OrgLogo({ logo, abbreviation, seal = false, fit = 'contain' }: Props) {
  const [failed, setFailed] = useState(false)
  const width = seal ? 68 : 100
  const height = seal ? 68 : 58

  return (
    <span
      style={{
        gridArea: 'logo',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width,
        height,
        borderRadius: seal ? '50%' : 6,
        background: '#fff',
        border: '1px solid var(--border)',
        color: '#333',
        font: '500 0.75rem var(--font-geist-mono), monospace',
        overflow: 'hidden',
      }}
    >
      {failed ? abbreviation : (
        <Image
          src={logo}
          alt={abbreviation}
          width={width}
          height={height}
          onError={() => setFailed(true)}
          style={{ width: '100%', height: '100%', objectFit: fit, padding: seal || fit === 'cover' ? 2 : 6 }}
        />
      )}
    </span>
  )
}
