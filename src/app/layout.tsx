import type { Metadata } from 'next'
import { GeistSans as geistSans } from 'geist/font/sans'
import { GeistMono as geistMono } from 'geist/font/mono'
import './globals.css'

export const metadata: Metadata = {
  title: 'Jae Won Choi — Ph.D. Student in CS',
  description:
    'Personal portfolio of Jae Won Choi, Ph.D. student in Computer Science at USC. Research in de novo binder design, AI for drug discovery, and programmable therapeutics.',
  keywords: ['de novo binder design', 'AI for drug discovery', 'programmable therapeutics', 'USC', 'PhD'],
  authors: [{ name: 'Jae Won Choi' }],
  openGraph: {
    title: 'Jae Won Choi — Ph.D. Student in CS',
    description: 'Personal portfolio of Jae Won Choi at USC.',
    type: 'website',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        {/* Anti-flash: read saved theme before first paint */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('theme');if(t==='light'||t==='dark'||t==='glass')document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`,
          }}
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
        style={{ margin: 0, padding: 0, fontFamily: 'var(--font-geist-sans), sans-serif' }}
      >
        {children}
      </body>
    </html>
  )
}
