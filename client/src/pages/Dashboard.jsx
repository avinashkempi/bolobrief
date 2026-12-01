import { Link } from 'react-router-dom'
import { Plus, AudioWaveform, FolderOpen, Lock } from 'lucide-react'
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

  const approvedCount = projects.filter((p) => p.status === 'approved' || p.status === 'changed').length
  const changeCount = projects.reduce((acc, p) => acc + (p.change_count || 0), 0)

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Editorial Masthead */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-subtle">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
            PROJECT LEDGER
          </p>
          <h1 className="font-editorial text-4xl sm:text-5xl text-ink-primary mt-1">
            Briefs &amp; Agreements
          </h1>
          <p className="text-sm text-ink-muted mt-1.5 max-w-xl">
            Turn spoken client conversations into locked scope baselines and catch scope creep before it erodes your margin.
          </p>
        </div>

        <Link to="/projects/new" className="shrink-0">
          <Button variant="accent" size="lg">
            <AudioWaveform className="w-4 h-4" /> New Voice Brief
          </Button>
        </Link>
      </div>

      {/* Architectural 3-Column Ledger Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-elevated border border-subtle rounded-sm divide-y sm:divide-y-0 sm:divide-x divide-subtle transition-colors duration-150">
        <div className="p-4 sm:p-5">
          <p className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
            01 / Total Projects
          </p>
          <p className="font-editorial text-4xl text-ink-primary mt-2 tabular-nums leading-none">
            {String(projects.length).padStart(2, '0')}
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
            02 / Locked Baselines
          </p>
          <p className="font-editorial text-4xl text-[var(--status-success)] mt-2 tabular-nums leading-none">
            {String(approvedCount).padStart(2, '0')}
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
            03 / Change Requests
          </p>
          <p className="font-editorial text-4xl text-[var(--status-warning)] mt-2 tabular-nums leading-none">
            {String(changeCount).padStart(2, '0')}
          </p>
        </div>
      </div>

      {/* Project List */}
      {loading ? (
        <LoadingSpinner label="Loading project ledger..." />
      ) : error ? (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-sm p-4 text-sm text-[var(--status-danger)]">
          {error}
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          code="EMPTY"
          icon={FolderOpen}
          title="No project briefs recorded yet"
          description="Record a client call summary or voice note in Kannada, Hindi, or English to generate your first structured scope agreement."
          action={
            <Link to="/projects/new">
              <Button variant="accent">
                <Plus className="w-4 h-4" /> Start Voice Brief
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
              ACTIVE RECORDS ({projects.length})
            </span>
            <span className="font-mono text-[10px] uppercase tracking-widest text-ink-muted hidden sm:inline">
              PRESS ⌘K TO JUMP
            </span>
          </div>
          <div className="bg-elevated border border-subtle rounded-sm divide-y divide-subtle transition-colors duration-150">
            {projects.map((p) => (
              <ProjectCard key={p.id} project={p} onDelete={handleDelete} />
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 font-mono text-[11px] text-ink-muted pt-2">
        <Lock className="w-3.5 h-3.5 text-ink-primary" />
        <span>All project data and voice recordings remain strictly local in SQLite.</span>
      </div>
    </div>
  )
}
