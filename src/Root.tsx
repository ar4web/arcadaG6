import { useEffect, useState } from 'react'
import App from './App.tsx'
import Landing from './pages/Landing.tsx'
import SignIn from './pages/SignIn.tsx'
import { checkSession, flushPending, loadWorkspace, signOut, type SessionState, type SessionUser } from './lib/session.ts'

const isHome = () => window.location.hash.replace(/^#\/?/, '').split('?')[0] === 'home'

/** Marketing landing at #home (public). Otherwise: sign-in when the server asks for it, then the app. */
export default function Root() {
  const [home, setHome] = useState(isHome)
  const [session, setSession] = useState<SessionState | null>(null)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    const update = () => setHome(isHome())
    window.addEventListener('hashchange', update)
    // A save was refused because the session ended: ask for sign-in. Unsent changes stay queued.
    const expired = () => setSession(prev => (prev?.mode === 'signed-in' ? { mode: 'signed-out' } : prev))
    window.addEventListener('arcada:session-expired', expired)
    return () => { window.removeEventListener('hashchange', update); window.removeEventListener('arcada:session-expired', expired) }
  }, [])

  useEffect(() => {
    let cancelled = false
    checkSession().then(async state => {
      if (cancelled) return
      if (state.mode === 'signed-in') {
        try { await loadWorkspace() } catch { if (!cancelled) setLoadError('Could not load your workspace. Refresh to try again.') }
      }
      if (!cancelled) setSession(state)
    })
    return () => { cancelled = true }
  }, [])

  if (home) return <Landing />
  if (!session) return <div className="loading-state">Opening Arcada…</div>
  if (loadError) return <div className="loading-state" role="alert">{loadError}</div>
  if (session.mode === 'signed-out') {
    return <SignIn onSignedIn={async (user: SessionUser) => {
      // Send changes queued before the session ended first, so they are not overwritten by the server copy.
      const sent = await flushPending().catch(() => false)
      if (sent) { try { await loadWorkspace() } catch { /* the workspace starts empty if the server copy is unavailable */ } }
      setSession({ mode: 'signed-in', user })
    }}/>
  }
  return <>
    <App />
    {session.mode === 'signed-in' && <button className="button secondary signout-button" onClick={async () => { await signOut(); setSession({ mode: 'signed-out' }) }}>Sign out</button>}
  </>
}
