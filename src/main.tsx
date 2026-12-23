import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { AppProvider } from './store/AppContext'
import { UiProvider } from './store/UiContext'
import { consumeSessionFromUrl } from './services/broker'
import { consumeInviteFromUrl } from './services/invite'
import { startRipple } from './lib/ripple'

startRipple() // onda di Material 3 dal punto toccato

consumeInviteFromUrl() // link d'invito: si ricorda l'ID del file
consumeSessionFromUrl() // ritorno dal login con il server: salva la sessione e ripulisce l'indirizzo

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <UiProvider>
        <App />
      </UiProvider>
    </AppProvider>
  </StrictMode>,
)
