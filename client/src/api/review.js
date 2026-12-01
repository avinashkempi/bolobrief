import { get, post } from './client.js'

export function getReviewLinks(projectId) {
  return get(`/projects/${projectId}/review-links`)
}

export function createReviewLink(projectId, { scope_version_id, expires_in_hours = 72, allow_decision = true } = {}) {
  return post(`/projects/${projectId}/review-links`, { scope_version_id, expires_in_hours, allow_decision })
}

export function revokeReviewLink(projectId, linkId) {
  return post(`/projects/${projectId}/review-links/${linkId}/revoke`)
}

export function getPublicReview(token) {
  return get(`/review/${token}`)
}

export function submitPublicReview(token, { reviewer_name, decision, comment }) {
  return post(`/review/${token}/respond`, { reviewer_name, decision, comment })
}
