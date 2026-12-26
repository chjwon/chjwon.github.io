import type { Metadata, Viewport } from 'next'
import { portfolio } from '../../../../data/portfolio'
import Game from './Game'

const game = portfolio.games.find(({ url }) => url === '/games/dreamfall/')!
export const metadata: Metadata = {
  metadataBase: new URL('https://chjwon.github.io'),
  title: game.title + ' — Jae Won Choi',
  appleWebApp: { capable: true, title: game.title, statusBarStyle: 'black-translucent' },
  // Next emits the unprefixed capability flag. Older iOS home-screen launches need both.
  other: { 'apple-mobile-web-app-capable': 'yes' },
  description: game.description,
  openGraph: { title: game.title, description: game.description, images: [game.cover] },
}
export const viewport: Viewport = { themeColor: '#0f2431', viewportFit: 'cover' }
export default function Page() {
  return <Game cover={game.cover} />
}
