import type { Metadata, Viewport } from 'next'
import { portfolio } from '../../../../data/portfolio'
import Game from './Game'

const game = portfolio.games.find(({ url }) => url === '/games/one-more/')!
export const metadata: Metadata = {
  metadataBase: new URL('https://chjwon.github.io'),
  title: game.title + ' — 야간 근무자 1인',
  appleWebApp: { capable: true, title: game.title, statusBarStyle: 'black-translucent' },
  other: { 'apple-mobile-web-app-capable': 'yes' },
  description: game.description,
  openGraph: { title: game.title, description: game.description, images: [game.cover] },
}
export const viewport: Viewport = { themeColor: '#090b09', viewportFit: 'cover' }
export default function Page() {
  return <Game cover={game.cover} />
}
