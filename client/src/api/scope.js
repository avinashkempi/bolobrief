import { get, post, put } from './client.js'

export function getScope(projectId) {
  return get(`/projects/${projectId}/scope`)
}

export function generateScope(projectId) {
  return post(`/projects/${projectId}/scope/generate`)
}

export function updateScope(projectId, scopeData) {
  return put(`/projects/${projectId}/scope`, scopeData)
}

export function approveScope(projectId) {
  return post(`/projects/${projectId}/scope/approve`)
}

export function getScopeVersions(projectId) {
  return get(`/projects/${projectId}/scope/versions`)
}
