import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ClipboardList, FileText, Plus } from 'lucide-react'
import { useProjects } from '../hooks/useProjects.js'
import { listReviews, listWorkflows, renovationWorkflow } from '../api/workflows.js'
import { ProjectCard } from '../components/project/ProjectCard.jsx'

function Tasks() {
  const [catalog, setCatalog] = useState(null)
  const [saved, setSaved] = useState(null)

  useEffect(() => {
    let active = true
    listWorkflows().then((result) => { if (active) setCatalog(result) })
    listReviews(renovationWorkflow).then((result) => { if (active) setSaved(result) })
    return () => { active = false }
  }, [])

  return (
    <>
      <header className="border-b border-subtle pb-5">
        <h1 className="font-editorial text-5xl sm:text-6xl">What are you reviewing?</h1>
        <p className="mt-2 text-sm text-ink-muted">Choose a task, then speak or type the details you want to check.</p>
        <Link to="/find-missing" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold underline underline-offset-4">
          Find the Missing <ArrowRight size={16} />
        </Link>
      </header>
      <section aria-label="Choose a task">
        {!catalog && <p role="status">Loading tasks…</p>}
        {catalog?.error && <p role="alert">Could not load tasks. {catalog.error.message || catalog.error}</p>}
        {catalog?.data && (
          <div className="grid sm:grid-cols-2 gap-px border border-subtle bg-surface">
            {catalog.data.workflows.map((task) => {
              const Icon = task.id === renovationWorkflow ? ClipboardList : FileText
              return (
                <Link key={task.id} to={task.startPath} className="task-choice tactile-press p-5 sm:p-7 flex flex-col gap-3">
                  <div className="flex justify-between items-center"><Icon size={22} /><ArrowRight size={18} /></div>
                  <h2 className="font-editorial text-3xl">{task.title}</h2>
                  <p className="text-sm text-ink-muted max-w-[44ch]">{task.description}</p>
                </Link>
              )
            })}
          </div>
        )}
      </section>
      {saved?.error && <p role="alert">Could not load saved renovation reviews. {saved.error.message || saved.error}</p>}
      {saved?.data?.reviews.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-editorial text-3xl">Saved renovation reviews</h2>
          <ul className="border-y border-subtle divide-y divide-subtle">
            {saved.data.reviews.map((review) => (
              <li key={review.id}>
                <Link to={`/workflows/${renovationWorkflow}/${review.id}`} className="flex items-center justify-between gap-3 p-3 hover:bg-surface">
                  <span className="text-sm font-medium">{review.title}</span>
                  <span className="flex items-center gap-3">{Boolean(review.demo) && <span className="text-xs text-[var(--status-warning)]">Demo</span>}<ArrowRight size={16} /></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

export default function Dashboard({ projectsOnly = false }) {
  const { projects, loading, error, removeProject } = useProjects()

  const handleDelete = async (id) => {
    if (window.confirm('Delete this project and all its scope versions?')) await removeProject(id)
  }

  return (
    <div className="space-y-7 animate-fade-in">
      {!projectsOnly && <Tasks />}
      <section className="space-y-3" aria-label="Client projects">
        <div className="border-b border-subtle flex items-baseline justify-between gap-2 pb-3">
          {projectsOnly
            ? <h1 className="font-editorial text-5xl">Client projects</h1>
            : <h2 className="font-editorial text-3xl">Client projects</h2>}
          {projectsOnly
            ? <Link className="text-sm inline-flex items-center gap-2 underline underline-offset-4" to="/projects/new"><Plus size={16} /> New client brief</Link>
            : <Link to="/projects" className="text-sm inline-flex items-center gap-2 underline underline-offset-4">View all projects <ArrowRight size={14} /></Link>}
        </div>
        {loading ? <p role="status" className="text-sm text-ink-muted">Loading projects…</p>
          : error ? <p role="alert" className="text-sm text-[var(--status-danger)]">{error}</p>
            : projects.length === 0 ? <p className="text-sm text-ink-muted">No client projects yet.</p>
              : <div className="bg-elevated border border-subtle rounded-sm divide-y divide-subtle">
                {(projectsOnly ? projects : projects.slice(0, 4)).map((project) => (
                  <ProjectCard key={project.id} project={project} onDelete={handleDelete} />
                ))}
              </div>}
      </section>
    </div>
  )
}
