import FindMissing from './pages/FindMissing.jsx'
import { Navigate, Routes, Route } from 'react-router-dom'
import AppShell from './components/layout/AppShell.jsx'
import Dashboard from './pages/Dashboard.jsx'
import NewProject from './pages/NewProject.jsx'
import ProjectView from './pages/ProjectView.jsx'
import ScopeView from './pages/ScopeView.jsx'
import ChangeRequest from './pages/ChangeRequest.jsx'
import Settings from './pages/Settings.jsx'
import { RenovationReview } from './pages/RenovationReview.jsx'
import ReviewPage from './pages/ReviewPage.jsx'
import { ButtonLink } from './components/common/Button.jsx'

export default function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/projects" element={<Dashboard projectsOnly />} />
        <Route path="/workflows/renovation-quote/new" element={<Navigate to="/find-missing" replace />} />
        <Route path="/workflows/renovation-quote/:id" element={<RenovationReview />} />
        <Route path="/find-missing/:id?" element={<FindMissing />} />
        <Route path="/projects/new" element={<NewProject />} />
        <Route path="/projects/:id" element={<ProjectView />} />
        <Route path="/projects/:id/scope" element={<ScopeView />} />
        <Route path="/projects/:id/changes/new" element={<ChangeRequest />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/review/:token" element={<ReviewPage />} />
        <Route path="*" element={
          <section className="space-y-4">
            <h1 className="page-title">Page unavailable</h1>
            <p className="text-ink-muted">Check the address or return to the homepage.</p>
            <ButtonLink to="/">Go to homepage</ButtonLink>
          </section>
        } />
      </Routes>
    </AppShell>
  )
}
