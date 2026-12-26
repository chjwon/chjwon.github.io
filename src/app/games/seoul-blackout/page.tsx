import type { Metadata, Viewport } from 'next'
import { portfolio } from '../../../../data/portfolio'
import Game from './Game'

const game = portfolio.games.find(({ url }) => url === '/games/seoul-blackout/')!
export const metadata: Metadata = {
  metadataBase: new URL('https://chjwon.github.io'),
  title: game.title + ' — Jae Won Choi',
  description: game.description,
  openGraph: { title: game.title, description: game.description, images: [game.cover] },
}
export const viewport: Viewport = { themeColor: '#060a0e' }
export default function Page() {
  return <Game cover={game.cover} />
}
