import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, MemoryRouter } from 'react-router-dom'
import App from './App'
import '@fontsource/rye'
import '@fontsource-variable/inter'
import './styles.css'

// The shareable preview has no server routes, so it keeps the page in memory.
const Router = import.meta.env.MODE === 'preview' ? MemoryRouter : BrowserRouter

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Router {...(import.meta.env.MODE === 'preview' && { initialEntries: ['/websites/new'] })}>
      <App />
    </Router>
  </React.StrictMode>,
)
