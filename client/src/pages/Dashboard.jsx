import { useState } from 'react'
import { ArrowRight, Plus } from 'lucide-react'
import { useProjects } from '../hooks/useProjects.js'
import { ProjectCard } from '../components/project/ProjectCard.jsx'
import { ButtonLink } from '../components/common/Button.jsx'
import { SavedReviews } from '../components/reviews/SavedReviews.jsx'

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
    <section aria-labelledby="projects" className={projectsOnly ? 'space-y-5' : 'panel panel-muted'}>
      <header className={`flex flex-wrap items-center justify-between gap-3 ${projectsOnly ? 'border-b border-subtle pb-5' : 'p-4'}`}>
        {projectsOnly
          ? <h1 id="projects" className="page-title">Projects</h1>
          : <h2 id="projects" className="section-title">Projects</h2>}
        {projectsOnly
          ? <ButtonLink to="/projects/new"><Plus size={16} /> New project</ButtonLink>
          : <ButtonLink to="/projects" variant="ghost" size="sm">View all projects <ArrowRight size={14} /></ButtonLink>}
      </header>
      {deleteError && <p role="alert" className="border-t border-subtle px-4 py-3 text-sm text-[var(--status-danger)]">{deleteError}</p>}
      {loading || error || projects.length === 0 ? (
        <div className={`px-4 py-4 ${projectsOnly ? 'panel panel-muted' : 'border-t border-subtle'}`}>
          {loading ? <p role="status" className="text-sm text-ink-muted">Loading projects…</p>
            : error ? <p role="alert" className="text-sm text-[var(--status-danger)]">{error}</p>
              : <p className="text-sm text-ink-muted">No projects yet.</p>}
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
        <ButtonLink to="/find-missing" size="lg">Start a review <ArrowRight size={17} aria-hidden="true" /></ButtonLink>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <SavedReviews recent />
        {projectList}
      </div>
    </div>
  )
}
