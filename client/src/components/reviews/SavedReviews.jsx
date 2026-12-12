import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { listMissingReviews, listReviews, renovationWorkflow } from '../../api/workflows.js'
import { reviewTaskTitle } from '../../utils/reviewTasks.js'
import { Badge } from '../common/Badge.jsx'
import { ButtonLink } from '../common/Button.jsx'
import { ReviewStatus } from './ReviewStatus.jsx'

export function SavedReviews({ recent = false, scroll = false, workflows = [] }) {
  const [shared, setShared] = useState(null)
  const [bathrooms, setBathrooms] = useState(null)
  const id = recent ? 'recent-reviews' : 'saved-reviews'

  useEffect(() => {
    let active = true
    listMissingReviews().then((response) => { if (active) setShared(response) })
    listReviews(renovationWorkflow).then((response) => { if (active) setBathrooms(response) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (scroll) document.getElementById(id)?.scrollIntoView({ block: 'start' })
  }, [id, scroll])

  const reviews = [
    ...(shared?.data?.reviews || []).map((review) => ({
      ...review,
      to: `/find-missing/${review.reviewId}`,
      title: review.workflowId === 'interview-accounts' ? 'Fictional interview review'
        : review.input?.slice(0, 90) || reviewTaskTitle(review.workflowId) || workflows.find(({ id }) => id === review.workflowId)?.title || 'Review',
    })),
    ...(bathrooms?.data?.reviews || []).map((review) => ({
      ...review,
      to: `/workflows/${renovationWorkflow}/${review.id}`,
      bathroom: true,
    })),
  ].sort((a, b) => b.updated_at.localeCompare(a.updated_at))
  const loading = !shared || !bathrooms
  const error = shared?.error || bathrooms?.error

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="panel panel-muted scroll-mt-20">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-4">
        <h2 id={`${id}-title`} className="section-title">{recent ? 'Recent reviews' : 'Saved reviews'}</h2>
        {recent && <ButtonLink variant="ghost" size="sm" to="/find-missing#saved-reviews">View all saved reviews <ArrowRight size={14} aria-hidden="true" /></ButtonLink>}
      </div>
      {loading && <p role="status" className="border-t border-subtle px-4 py-3 text-sm text-ink-muted">Loading reviews…</p>}
      {error && <p role="alert" className="border-t border-subtle px-4 py-3 text-sm">Some saved reviews could not be loaded.</p>}
      {!loading && !error && !reviews.length && <p className="border-t border-subtle px-4 py-3 text-sm text-ink-muted">Your saved reviews will appear here.</p>}
      {reviews.length > 0 && <ul className="divide-y divide-subtle border-t border-subtle">
        {(recent ? reviews.slice(0, 5) : reviews).map((review) => (
          <li key={review.to}>
            <Link to={review.to} className="group flex items-center gap-3 px-4 py-3 hover:bg-elevated focus-visible:-outline-offset-3">
              <div className="min-w-0 space-y-1.5">
                <p className="wrap-anywhere text-sm font-semibold">{review.title}</p>
                {review.bathroom
                  ? <div className="flex flex-wrap gap-1.5"><Badge>Bathroom review</Badge>{Boolean(review.demo) && <Badge color="amber">Sample</Badge>}</div>
                  : <ReviewStatus outcome={review.outcome} sample={review.demo} />}
              </div>
              <ArrowRight size={15} aria-hidden="true" className="ml-auto shrink-0 text-ink-muted group-hover:text-ink-primary" />
            </Link>
          </li>
        ))}
      </ul>}
    </section>
  )
}
