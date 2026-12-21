import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { InscricaoPublica } from './modules/InscricaoPublica.jsx'
import { AvaliacaoPublica } from './modules/AvaliacaoPublica.jsx'
import { AutorizarClaude } from './modules/AutorizarClaude.jsx'
import './index.css'
import { registrarServiceWorker } from './pwa/pwa.js'

registrarServiceWorker()

// /inscricao/<action id> is the public sign-up page: no login, nothing else of the app.
const inscricao = window.location.pathname.match(/^\/inscricao\/([\w-]+)\/?$/)
// /avaliacao/<form id> is an evaluation page RH sent by link, also without login.
const avaliacao = window.location.pathname.match(/^\/avaliacao\/([\w-]+)\/?$/)
// /oauth/consent is where a member lets Claude read the Hub (the "mcp" connector).
const autorizarClaude = /^\/oauth\/consent\/?$/.test(window.location.pathname)

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {inscricao ? <InscricaoPublica acaoId={inscricao[1]} /> : avaliacao ? <AvaliacaoPublica formId={avaliacao[1]} /> : autorizarClaude ? <AutorizarClaude /> : <App />}
  </React.StrictMode>,
)
