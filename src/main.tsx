import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './brand.css'
import { applyAppearance, loadAppearance } from './lib/appearance'
applyAppearance(loadAppearance())
import './index.css'
import './theme.css'
import './kit.css'
import './kit-components.css'
import Root from './Root.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
