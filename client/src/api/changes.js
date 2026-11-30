import { get, post, upload } from './client.js'

export function getChanges(projectId) {
  return get(`/projects/${projectId}/changes`)
}

export function analyzeChange(projectId, { description, language }) {
  return post(`/projects/${projectId}/changes/analyze`, { description, language })
}

export function analyzeChangeAudio(projectId, audioBlob, language) {
  const formData = new FormData()
  formData.append('audio', audioBlob, 'recording.webm')
  if (language) formData.append('language', language)
  return upload(`/projects/${projectId}/changes/analyze/audio`, formData)
}

export function approveChange(projectId, changeId) {
  return post(`/projects/${projectId}/changes/${changeId}/approve`)
}

export function rejectChange(projectId, changeId) {
  return post(`/projects/${projectId}/changes/${changeId}/reject`)
}
