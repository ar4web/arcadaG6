import { useEffect, useState } from 'react'
import App from './App.tsx'
import Landing from './pages/Landing.tsx'

const isHome = () => window.location.hash.replace(/^#\/?/, '').split('?')[0] === 'home'

/** Shows the marketing landing page at #home; every other hash opens the app. */
export default function Root() {
  const [home, setHome] = useState(isHome)
  useEffect(() => {
    const update = () => setHome(isHome())
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  return home ? <Landing /> : <App />
}
