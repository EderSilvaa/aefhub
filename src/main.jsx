import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { InscricaoPublica } from './modules/InscricaoPublica.jsx'
import './index.css'

// /inscricao/<action id> is the public sign-up page: no login, nothing else of the app.
const inscricao = window.location.pathname.match(/^\/inscricao\/([\w-]+)\/?$/)

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {inscricao ? <InscricaoPublica acaoId={inscricao[1]} /> : <App />}
  </React.StrictMode>,
)
