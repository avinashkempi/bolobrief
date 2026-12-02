import { get, post, patch, del } from './client.js'

export function listProjects() {
  return get('/projects')
}

export function getProject(id) {
  return get(`/projects/${id}`)
}

export function createProject({ name, language }) {
  return post('/projects', { name, language })
}

export function updateRequirement(projectId, reqId, payload) {
  return patch(`/projects/${projectId}/requirements/${reqId}`, payload)
}

export function deleteProject(id) {
  return del(`/projects/${id}`)
}

export function exportProject(id) {
  return get(`/projects/${id}/export`)
}
