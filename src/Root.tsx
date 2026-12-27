import { useEffect, useState } from 'react'
import App from './App.tsx'
import Landing from './pages/Landing.tsx'
import SignIn from './pages/SignIn.tsx'
import MySpace from './pages/MySpace.tsx'
import VendorPortal from './pages/VendorPortal.tsx'

// These roles never load the full workspace (the server refuses /api/state for them).
const WORKSPACE_FREE_ROLES: string[] = ['Employee', 'Vendor']
import type { Role } from './lib/data.ts'
import { t, setLanguage, applyDocumentLanguage } from './lib/i18n.ts'
import { adoptLanguage, deviceLanguage, useLanguage } from './lib/language.ts'
import { checkSession, flushPending, getConflicts, keepMyChanges, loadWorkspace, signOut, takeLatestVersion, type SessionState, type SessionUser } from './lib/session.ts'

const isHome = () => window.location.hash.replace(/^#\/?/, '').split('?')[0] === 'home'

// The sign-in screen renders before the app, so it starts in the device's last language.
// After sign-in, the signed-in account's own language applies (see App).
setLanguage(deviceLanguage())
applyDocumentLanguage(deviceLanguage())

/** Marketing landing at #home (public). Otherwise: sign-in when the server asks for it, then the app. */
export default function Root() {
  useLanguage()
  const [home, setHome] = useState(isHome)
  const [session, setSession] = useState<SessionState | null>(null)
  const [loadError, setLoadError] = useState('')
  const [conflict, setConflict] = useState(false)
  const [busy, setBusy] = useState(false)

  // Each account has its own language. Apply the saved choice when a user signs in (employees and staff alike).
  const signedInEmail = session?.mode === 'signed-in' ? session.user.email : ''
  const signedInLanguage = session?.mode === 'signed-in' ? session.user.language : undefined
  useEffect(() => { if (signedInEmail) adoptLanguage(signedInLanguage) }, [signedInEmail, signedInLanguage])
  useEffect(() => {
    const update = () => setHome(isHome())
    window.addEventListener('hashchange', update)
    // A save was refused because the session ended: ask for sign-in. Unsent changes stay queued.
    const expired = () => setSession(prev => (prev?.mode === 'signed-in' ? { mode: 'signed-out' } : prev))
    // Someone else saved a newer version of something this browser also changed.
    const onConflict = () => setConflict(true)
    window.addEventListener('arcada:session-expired', expired)
    window.addEventListener('arcada:conflict', onConflict)
    return () => {
      window.removeEventListener('hashchange', update)
      window.removeEventListener('arcada:session-expired', expired)
      window.removeEventListener('arcada:conflict', onConflict)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    checkSession().then(async state => {
      if (cancelled) return
      // Employees never load the workspace; their screen uses /api/me.
      if (state.mode === 'signed-in' && !WORKSPACE_FREE_ROLES.includes(state.user.role)) {
        try { await loadWorkspace() } catch { if (!cancelled) setLoadError(t('Could not load your workspace. Refresh to try again.')) }
      }
      if (!cancelled) setSession(state)
    })
    return () => { cancelled = true }
  }, [])

  const banner = conflict ? (
    <div className="conflict-banner" role="alert">
      <div>
        <strong>{t('Someone else changed this while you were editing.')}</strong>
        <span>{t('Choose which version to keep. Nothing is overwritten until you choose.')}</span>
      </div>
      <button className="button secondary compact" disabled={busy} onClick={async () => {
        setBusy(true); await keepMyChanges(); setBusy(false); setConflict(getConflicts().size > 0)
      }}>{t('Keep my changes')}</button>
      <button className="button secondary compact" disabled={busy} onClick={() => { takeLatestVersion(); window.location.reload() }}>{t('Use the latest version')}</button>
    </div>
  ) : null

  if (home) return <Landing />
  if (!session) return <div className="loading-state">{t('Opening Arcada…')}</div>
  if (loadError) return <div className="loading-state" role="alert">{loadError}</div>
  if (session.mode === 'signed-out') {
    return <SignIn onSignedIn={async (user: SessionUser) => {
      // Send changes queued before the session ended first, so they are not overwritten by the server copy.
      const sent = await flushPending().catch(() => false)
      if (sent && !WORKSPACE_FREE_ROLES.includes(user.role)) { try { await loadWorkspace() } catch { /* the workspace starts empty if the server copy is unavailable */ } }
      setSession({ mode: 'signed-in', user })
    }}/>
  }
  if (session.mode === 'signed-in' && session.user.role === 'Vendor') {
    return <VendorPortal user={session.user} onSignOut={async () => { await signOut(); setSession({ mode: 'signed-out' }) }} />
  }

  if (session.mode === 'signed-in' && session.user.role === 'Employee') {
    return <>
      <MySpace user={session.user} />
      <button className="button secondary signout-button" onClick={async () => { await signOut(); setSession({ mode: 'signed-out' }) }}>{t('Sign out')}</button>
    </>
  }
  return <>
    {banner}
    <App serverUser={session.mode === 'signed-in' ? { name: session.user.name, email: session.user.email, role: session.user.role as Role, language: session.user.language } : undefined} onSignOut={async () => { await signOut(); setSession({ mode: 'signed-out' }) }} />
    {session.mode === 'signed-in' && <button className="button secondary signout-button" onClick={async () => { await signOut(); setSession({ mode: 'signed-out' }) }}>{t('Sign out')}</button>}
  </>
}
