import { Link } from 'react-router-dom'
import { ArrowUpRight, Trash2 } from 'lucide-react'
import { StatusBadge } from './StatusBadge.jsx'
import { Badge } from '../common/Badge.jsx'

export function ProjectCard({ project, onDelete, compact = false }) {
  const dateStr = project.updated_at
    ? new Date(project.updated_at + 'Z').toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
    : ''

  return (
    <div className="group px-4 py-4 hover:bg-elevated transition-colors duration-150 flex items-start sm:items-center justify-between gap-3">
      <div className="space-y-1.5 min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to={`/projects/${project.id}`}
            className="font-display text-base font-semibold text-ink-primary hover:underline underline-offset-4 wrap-anywhere"
          >
            {project.name}
          </Link>
          <StatusBadge status={project.status} />
          <Badge color="slate">{project.language || 'en-IN'}</Badge>
        </div>

        {project.description && (
          <p className="text-sm text-ink-muted line-clamp-1">{project.description}</p>
        )}

        <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-ink-muted pt-0.5">
          <span><strong className={project.requirement_count ? 'text-ink-primary' : undefined}>{project.requirement_count || 0}</strong> requirements</span>
          {(project.change_count || 0) > 0 && (
            <span className="text-accent-ink font-medium">
              {project.change_count} change request{project.change_count > 1 ? 's' : ''}
            </span>
          )}
          {dateStr && <span>Updated {dateStr}</span>}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(project.id)}
            className="tactile-press p-2 text-ink-muted hover:text-[var(--status-danger)] rounded-sm hover:bg-surface transition-colors cursor-pointer"
            title="Delete project"
            aria-label={`Delete ${project.name}`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
        {!compact && <Link
          to={`/projects/${project.id}`}
          className="tactile-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-mono text-xs uppercase tracking-wider text-ink-primary bg-surface hover:bg-ink-primary hover:text-canvas border border-subtle transition-colors"
        >
          <span>Open</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>}
      </div>
    </div>
  )
}
