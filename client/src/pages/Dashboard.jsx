import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ClipboardCheck, FileText, GitCompare, GraduationCap, Plus } from 'lucide-react'
import { useProjects } from '../hooks/useProjects.js'
import { reviewTasks, startReviewLabel } from '../utils/reviewTasks.js'
import { ProjectCard } from '../components/project/ProjectCard.jsx'
import { ButtonLink } from '../components/common/Button.jsx'
import { SavedReviews } from '../components/reviews/SavedReviews.jsx'

const taskIcons = {
  'project-quote': FileText,
  'supplier-delivery': ClipboardCheck,
  'lesson-learning-gap': GraduationCap,
  'interview-accounts': GitCompare,
}

function TaskList() {
  return (
    <section aria-labelledby="task-list-title" className="space-y-3">
      <h2 id="task-list-title" className="section-title">Explore use cases</h2>
      <ul className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 border-b border-subtle">
        {reviewTasks.map(({ id, title }) => {
          const Icon = taskIcons[id]
          return (
            <li key={id} className="border-t border-subtle">
              <Link to={`/find-missing?workflow=${id}`} className="task-row tactile-press group focus-visible:-outline-offset-3">
                <Icon size={18} aria-hidden="true" className="text-ink-muted group-hover:text-ink-primary" />
                <span className="text-sm font-semibold">{title}</span>
                <ArrowRight size={16} aria-hidden="true" className="text-ink-muted group-hover:text-ink-primary" />
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default function Dashboard({ projectsOnly = false }) {
  const { projects, loading, error, removeProject } = useProjects()

  const [deleteError, setDeleteError] = useState(null)

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this project and all its scope versions?')) return
    setDeleteError(null)
    try {
      await removeProject(id)
    } catch (failure) {
      setDeleteError(failure.message || 'Could not delete the project.')
    }
  }

  const projectList = (
    <section aria-labelledby="client-projects" className={projectsOnly ? 'space-y-5' : 'panel panel-muted'}>
      <header className={`flex flex-wrap items-center justify-between gap-3 ${projectsOnly ? 'border-b border-subtle pb-5' : 'p-4'}`}>
        {projectsOnly
          ? <h1 id="client-projects" className="page-title">Client projects</h1>
          : <h2 id="client-projects" className="section-title">Client projects</h2>}
        {projectsOnly
          ? <ButtonLink to="/projects/new"><Plus size={16} /> New client brief</ButtonLink>
          : <ButtonLink to="/projects" variant="ghost" size="sm">View all projects <ArrowRight size={14} /></ButtonLink>}
      </header>
      {deleteError && <p role="alert" className="border-t border-subtle px-4 py-3 text-sm text-[var(--status-danger)]">{deleteError}</p>}
      {loading || error || projects.length === 0 ? (
        <div className={`px-4 py-4 ${projectsOnly ? 'panel panel-muted' : 'border-t border-subtle'}`}>
          {loading ? <p role="status" className="text-sm text-ink-muted">Loading projects…</p>
            : error ? <p role="alert" className="text-sm text-[var(--status-danger)]">{error}</p>
              : <p className="text-sm text-ink-muted">No client projects yet.</p>}
        </div>
      ) : (
        <div className={`divide-y divide-subtle ${projectsOnly ? 'panel' : 'border-t border-subtle'}`}>
          {(projectsOnly ? projects : projects.slice(0, 4)).map((project) => (
            <ProjectCard key={project.id} project={project} onDelete={handleDelete} compact={!projectsOnly} />
          ))}
        </div>
      )}
    </section>
  )

  if (projectsOnly) return projectList

  return (
    <div className="space-y-8 animate-fade-in">
      <header className="space-y-4 border-b border-subtle pb-6 sm:pb-8">
        <h1 className="page-title">Find what’s missing</h1>
        <p className="max-w-xl text-sm sm:text-base leading-relaxed text-ink-muted">Speak or type what you want checked. Get questions to resolve and a clear next step.</p>
        <ButtonLink to="/find-missing" size="lg">{startReviewLabel} <ArrowRight size={17} aria-hidden="true" /></ButtonLink>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <SavedReviews recent />
        {projectList}
      </div>
      <TaskList />
    </div>
  )
}
