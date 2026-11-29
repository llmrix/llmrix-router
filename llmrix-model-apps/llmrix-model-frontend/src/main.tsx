import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import '@llmrix/shared/styles/globals.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
