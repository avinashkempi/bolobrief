import { get, post } from './client.js'

export function getChanges(projectId) {
  return get(`/projects/${projectId}/changes`)
}

export function analyzeChange(projectId, { description, language, transcript_demo }) {
  return post(`/projects/${projectId}/changes/analyze`, { description, language, transcript_demo })
}

export function approveChange(projectId, changeId) {
  return post(`/projects/${projectId}/changes/${changeId}/approve`)
}

export function rejectChange(projectId, changeId) {
  return post(`/projects/${projectId}/changes/${changeId}/reject`)
}

export function deferChange(projectId, changeId) {
  return post(`/projects/${projectId}/changes/${changeId}/defer`)
}
