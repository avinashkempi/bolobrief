import { get, post, del } from './client.js'

export function listProjects() {
  return get('/projects')
}

export function getProject(id) {
  return get(`/projects/${id}`)
}

export function createProject({ name, language }) {
  return post('/projects', { name, language })
}

export function deleteProject(id) {
  return del(`/projects/${id}`)
}
