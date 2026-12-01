import { get, post } from './client.js'

export function getInvestigations(projectId) {
  return get(`/projects/${projectId}/feasibility`)
}

export function runInvestigation(projectId, { question, repository_ref }) {
  return post(`/projects/${projectId}/feasibility/investigate`, { question, repository_ref })
}
