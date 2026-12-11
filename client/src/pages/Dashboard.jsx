import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ClipboardCheck, FileText, GitCompare, GraduationCap, Plus, Search } from 'lucide-react'
import { useProjects } from '../hooks/useProjects.js'
import { listMissingReviews, listReviews, renovationWorkflow } from '../api/workflows.js'
import { reviewTasks, reviewTaskTitle } from '../utils/reviewTasks.js'
import { ProjectCard } from '../components/project/ProjectCard.jsx'
import { ButtonLink } from '../components/common/Button.jsx'
import { Badge } from '../components/common/Badge.jsx'
import { ReviewStatus } from '../components/reviews/ReviewStatus.jsx'

const taskIcons = {
  'project-quote': FileText,
  'supplier-delivery': ClipboardCheck,
  'lesson-learning-gap': GraduationCap,
  'interview-accounts': GitCompare,
  auto: Search,
}

function TaskList() {
  return (
    <section aria-labelledby="task-list-title" className="panel">
      <h2 id="task-list-title" className="section-title px-4 py-4 sm:px-6">Choose a task</h2>
      <ul className="border-t border-subtle divide-y divide-subtle">
        {reviewTasks.map(({ id, title, description }) => {
          const Icon = taskIcons[id]
          return (
            <li key={id} className={id === 'auto' ? 'bg-surface' : undefined}>
              <Link to={id === 'auto' ? '/find-missing' : `/find-missing?workflow=${id}`} className="task-row tactile-press group focus-visible:-outline-offset-3">
                <Icon size={19} aria-hidden="true" className="self-start mt-1 text-ink-muted group-hover:text-ink-primary" />
                <div>
                  <h3 className="font-display text-base sm:text-lg font-bold">{title}</h3>
                  <p className="mt-1 text-sm text-ink-muted">{description}</p>
                </div>
                <ArrowRight size={18} aria-hidden="true" className="text-ink-muted group-hover:text-ink-primary" />
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function RecentReviews() {
  const [recent, setRecent] = useState(null)
  const [legacy, setLegacy] = useState(null)
  useEffect(() => {
    let active = true
    listMissingReviews().then((result) => { if (active) setRecent(result) })
    listReviews(renovationWorkflow).then((result) => { if (active) setLegacy(result) })
    return () => { active = false }
  }, [])

  return (
    <section id="recent-reviews" aria-labelledby="recent-title" className="panel panel-muted">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-4">
        <h2 id="recent-title" className="section-title">Recent reviews</h2>
        <ButtonLink variant="ghost" size="sm" to="/find-missing#saved-reviews">View saved reviews <ArrowRight size={14} /></ButtonLink>
      </div>
      {(!recent || !legacy) && <p role="status" className="border-t border-subtle px-4 py-3 text-sm text-ink-muted">Loading reviews…</p>}
      {(recent?.error || legacy?.error) && <p role="alert" className="border-t border-subtle px-4 py-3 text-sm">Some saved reviews could not be loaded.</p>}
      {recent?.data && legacy?.data && !recent.data.reviews.length && !legacy.data.reviews.length &&
        <p className="border-t border-subtle px-4 py-3 text-sm text-ink-muted">Your saved reviews will appear here.</p>}
      <ul className="divide-y divide-subtle [&:not(:empty)]:border-t border-subtle">
        {recent?.data?.reviews.slice(0, 5).map((review) => (
          <li key={review.reviewId}>
            <Link to={`/find-missing/${review.reviewId}`} className="group flex items-center gap-3 px-4 py-3 hover:bg-elevated focus-visible:-outline-offset-3">
              <div className="min-w-0 space-y-1.5">
                <p className="wrap-anywhere text-sm font-semibold">{review.workflowId === 'interview-accounts' ? 'Fictional interview review' : review.input?.slice(0, 90) || reviewTaskTitle(review.workflowId) || 'Review'}</p>
                <ReviewStatus outcome={review.outcome} sample={review.demo} />
              </div>
              <ArrowRight size={15} aria-hidden="true" className="ml-auto shrink-0 text-ink-muted group-hover:text-ink-primary" />
            </Link>
          </li>
        ))}
        {legacy?.data?.reviews.slice(0, 5).map((review) => (
          <li key={review.id}>
            <Link to={`/workflows/${renovationWorkflow}/${review.id}`} className="group flex items-center gap-3 px-4 py-3 hover:bg-elevated focus-visible:-outline-offset-3">
              <div className="min-w-0 space-y-1.5">
                <p className="wrap-anywhere text-sm font-semibold">{review.title}</p>
                <Badge>Bathroom review</Badge>{review.demo && <Badge color="amber" className="ml-1.5">Sample</Badge>}
              </div>
              <ArrowRight size={15} aria-hidden="true" className="ml-auto shrink-0 text-ink-muted group-hover:text-ink-primary" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function Dashboard({ projectsOnly = false }) {
  const { projects, loading, error, removeProject } = useProjects()

  const handleDelete = async (id) => {
    if (window.confirm('Delete this project and all its scope versions?')) await removeProject(id)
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
      <header className="max-w-3xl space-y-4">
        <h1 className="page-title">What would you like to prepare or check?</h1>
        <p className="max-w-xl text-sm sm:text-base leading-relaxed text-ink-muted">Speak or type what you know. Add a document if you have one. We’ll show what needs clarification and what to do next.</p>
      </header>
      <div className="grid items-start gap-5 xl:grid-cols-[1.65fr_1fr]">
        <TaskList />
        <div className="min-w-0 space-y-5">
          <RecentReviews />
          {projectList}
        </div>
      </div>
    </div>
  )
}
