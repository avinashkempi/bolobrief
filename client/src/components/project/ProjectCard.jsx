import { Link } from 'react-router-dom'
import { ChevronRight, FileText, AlertTriangle, Trash2, Clock } from 'lucide-react'
import { StatusBadge } from './StatusBadge.jsx'
import { Badge } from '../common/Badge.jsx'

export function ProjectCard({ project, onDelete }) {
  const dateStr = project.updated_at
    ? new Date(project.updated_at + 'Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
    : ''

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 hover:border-indigo-200 hover:shadow-xs transition-all duration-150 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-1.5 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/projects/${project.id}`}
            className="text-base font-semibold text-slate-900 hover:text-indigo-600 truncate"
          >
            {project.name}
          </Link>
          <StatusBadge status={project.status} />
          <Badge color="slate">{project.language || 'en-IN'}</Badge>
        </div>

        {project.description && (
          <p className="text-sm text-slate-500 line-clamp-1">{project.description}</p>
        )}

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 pt-1">
          <span className="inline-flex items-center gap-1">
            <FileText className="w-3.5 h-3.5" />
            {project.requirement_count || 0} requirements
          </span>
          {(project.change_count || 0) > 0 && (
            <span className="inline-flex items-center gap-1 text-amber-600">
              <AlertTriangle className="w-3.5 h-3.5" />
              {project.change_count} change request{project.change_count > 1 ? 's' : ''}
            </span>
          )}
          {dateStr && (
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              Updated {dateStr}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(project.id)}
            className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
            title="Delete project"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
        <Link
          to={`/projects/${project.id}`}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 transition-colors"
        >
          Open <ChevronRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  )
}
