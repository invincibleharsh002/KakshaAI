import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AssessmentsPage from './features/assessments/AssessmentsPage.jsx'
import CurriculumPage from './features/curriculum/CurriculumPage.jsx'
import DiagnosticsPage from './features/diagnostics/DiagnosticsPage.jsx'
import KnowledgeSearchPage from './features/knowledge/KnowledgeSearchPage.jsx'
import FiguresDemoPage from './figures/FiguresDemoPage.jsx'
import CreateTestPage from './features/preboard/CreateTestPage.jsx'
import OmrStudioPage from './features/omr/OmrStudioPage.jsx'
import PaperViewPage from './features/preboard/PaperViewPage.jsx'
import GenerateReviewPage from './features/questions/GenerateReviewPage.jsx'
import PlannerPage from './features/planner/PlannerPage.jsx'
import PreboardPaperPage from './features/preboard/PreboardPaperPage.jsx'
import RemediationPage from './features/remediation/RemediationPage.jsx'
import BoardSamplePapersPage from './features/papers/BoardSamplePapersPage.jsx'
import AppShell from './layouts/AppShell.jsx'
import Home from './pages/Home.jsx'
import SystemStatusPage from './pages/SystemStatusPage.jsx'
import { WorkspaceProvider } from './store/WorkspaceContext.jsx'

function App() {
  return (
    <WorkspaceProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<Home />} />
            <Route path="/system" element={<SystemStatusPage />} />
            <Route path="/curriculum" element={<CurriculumPage />} />
            <Route path="/knowledge-search" element={<KnowledgeSearchPage />} />
            <Route path="/planner" element={<PlannerPage />} />
            <Route path="/assessments" element={<AssessmentsPage />} />
            <Route path="/generate-review" element={<GenerateReviewPage />} />
            <Route path="/create-test" element={<CreateTestPage />} />
            <Route path="/omr" element={<OmrStudioPage />} />
            <Route path="/preboard-paper" element={<PreboardPaperPage />} />
            <Route path="/paper/:id" element={<PaperViewPage />} />
            <Route path="/figures-demo" element={<FiguresDemoPage />} />
            <Route path="/board-sample-papers" element={<BoardSamplePapersPage />} />
            <Route path="/pre-board-papers" element={<Navigate to="/board-sample-papers" replace />} />
            <Route path="/diagnostics" element={<DiagnosticsPage />} />
            <Route path="/remediation" element={<RemediationPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </WorkspaceProvider>
  )
}

export default App
