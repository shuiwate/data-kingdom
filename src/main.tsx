import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import './base.css'
import Guild from './guild/Guild'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <Routes>
        <Route path="/guild/*" element={<Guild />} />
        <Route path="*" element={<Navigate replace to="/guild" />} />
      </Routes>
    </HashRouter>
  </StrictMode>,
)
