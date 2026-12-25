import GlassLens from '../../components/GlassLens'
import NavBar from '../../components/NavBar'
import Home from '../../components/Home'
import Education from '../../components/Education'
import Research from '../../components/Research'
import Others from '../../components/Others'
import Playground from '../../components/Playground'
import Activity from '../../components/Activity'
import Games from '../../components/Games'
import WhereAmINow from '../../components/WhereAmINow'
import Footer from '../../components/Footer'

export default function Page() {
  return (
    <main style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <GlassLens />
      <NavBar />
      <Home />
      <Education />
      <Research />
      <Others />
      <Playground />
      <Activity />
      <Games />
      <WhereAmINow />
      <Footer />
    </main>
  )
}
