import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './brand.css'
import './index.css'
import './theme.css'
import Root from './Root.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
