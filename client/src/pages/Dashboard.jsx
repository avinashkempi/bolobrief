import { Link } from 'react-router-dom'
import { Plus, Mic, FolderOpen, ShieldCheck } from 'lucide-react'
import { useProjects } from '../hooks/useProjects.js'
import { ProjectCard } from '../components/project/ProjectCard.jsx'
import { Button } from '../components/common/Button.jsx'
import { LoadingSpinner } from '../components/common/LoadingSpinner.jsx'
import { EmptyState } from '../components/common/EmptyState.jsx'

export default function Dashboard() {
  const { projects, loading, error, removeProject } = useProjects()

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this project and all its scope versions?')) return
    await removeProject(id)
  }

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Your Projects</h1>
          <p className="text-sm text-slate-500 mt-1">
            Speak to your AI business partner. Clarify requirements. Protect your work.
          </p>
        </div>

        <Link to="/projects/new">
          <Button size="lg">
            <Mic className="w-4 h-4" /> New Project
          </Button>
        </Link>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Projects</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{projects.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Approved Baselines</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">
            {projects.filter((p) => p.status === 'approved' || p.status === 'changed').length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Detected Change Requests</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">
            {projects.reduce((acc, p) => acc + (p.change_count || 0), 0)}
          </p>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading projects..." />
      ) : error ? (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-sm text-rose-700">
          {error}
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No projects yet"
          description="Record a client call summary or voice note in Kannada, Hindi, or English to generate your first structured project scope."
          action={
            <Link to="/projects/new">
              <Button>
                <Plus className="w-4 h-4" /> Start Voice Brief
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {projects.map((p) => (
            <ProjectCard key={p.id} project={p} onDelete={handleDelete} />
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-slate-400 pt-2">
        <ShieldCheck className="w-4 h-4 text-indigo-500" />
        <span>All project data and recordings are stored locally on your machine.</span>
      </div>
    </div>
  )
}
