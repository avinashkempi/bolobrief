import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Plus } from 'lucide-react'
import { useProjects } from '../hooks/useProjects.js'
import { listMissingReviews, listReviews, renovationWorkflow } from '../api/workflows.js'
import { reviewTasks, reviewTaskTitle } from '../utils/reviewTasks.js'
import { ProjectCard } from '../components/project/ProjectCard.jsx'

function Tasks() {
  const [recent, setRecent] = useState(null)
  const [legacy, setLegacy] = useState(null)
  useEffect(() => {
    let active = true
    listMissingReviews().then((result) => { if (active) setRecent(result) })
    listReviews(renovationWorkflow).then((result) => { if (active) setLegacy(result) })
    return () => { active = false }
  }, [])
  return <>
    <header className="border-b border-subtle pb-5">
      <p className="mb-2 text-sm text-ink-muted">Find what’s missing before you act.</p>
      <h1 className="font-editorial text-5xl sm:text-6xl">What would you like to prepare or check?</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-muted">Speak or type what you know. Add a document if you have one. We’ll show what needs clarification and what to do next.</p>
    </header>
    <section aria-label="Choose a task" className="border border-subtle divide-y divide-subtle">
      {reviewTasks.map(({ id, title, description }) =>
        <Link key={id} to={id === 'auto' ? '/find-missing' : `/find-missing?workflow=${id}`} className="task-row tactile-press">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl">{title}</h2>
            <p className="mt-1 text-sm text-ink-muted">{description}</p>
          </div>
          <ArrowRight size={19} aria-hidden="true" />
        </Link>)}
    </section>
    <section id="recent-reviews" className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-subtle pb-3">
        <h2 className="font-editorial text-3xl">Recent reviews</h2>
        <Link to="/find-missing#saved-reviews" className="text-sm underline underline-offset-4">View saved reviews</Link>
      </div>
      {(recent?.error || legacy?.error) && <p role="alert" className="text-sm">Some saved reviews could not be loaded.</p>}
      {recent?.data && legacy?.data && !recent.data.reviews.length && !legacy.data.reviews.length &&
        <p className="text-sm text-ink-muted">Your saved reviews will appear here.</p>}
      <ul className="divide-y divide-subtle">
        {recent?.data?.reviews.slice(0, 5).map((review) => <li key={review.reviewId}>
          <Link to={`/find-missing/${review.reviewId}`} className="flex flex-wrap justify-between gap-2 py-2 text-sm hover:bg-surface">
            <span className="wrap-anywhere">{review.workflowId === 'interview-accounts' ? 'Fictional interview review' : review.input?.slice(0, 90) || reviewTaskTitle(review.workflowId) || 'Review'}</span>
            <span className="text-ink-muted">{({ 'review-ready': 'Review ready', 'clarification-needed': 'Choose a task', 'more-input-needed': 'More input needed' })[review.outcome]}{review.demo ? ' · Sample' : ''}</span>
          </Link>
        </li>)}
        {legacy?.data?.reviews.slice(0, 5).map((review) => <li key={review.id}>
          <Link to={`/workflows/${renovationWorkflow}/${review.id}`} className="flex justify-between gap-3 py-2 text-sm hover:bg-surface">
            <span>{review.title}{review.demo ? ' · Sample' : ''}</span><span className="text-ink-muted">Bathroom review</span>
          </Link>
        </li>)}
      </ul>
    </section>
  </>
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
