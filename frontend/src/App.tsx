import React from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ProductProvider } from './contexts/ProductContext'
import { Layout } from './components/Layout'
import { DashboardPage } from './pages/DashboardPage'
import { PlansWorkspacePage } from './pages/PlansWorkspacePage'
import { RunsListPage } from './pages/RunsListPage'
import { RunExecutionPage } from './pages/RunExecutionPage'
import { SyncToolsPage } from './pages/SyncToolsPage'

export function App() {
  return (
    <BrowserRouter>
      <ProductProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/plans" element={<PlansWorkspacePage />} />
            <Route path="/runs" element={<RunsListPage />} />
            <Route path="/runs/:runId" element={<RunExecutionPage />} />
            <Route path="/tools" element={<SyncToolsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </ProductProvider>
    </BrowserRouter>
  )
}

export default App
