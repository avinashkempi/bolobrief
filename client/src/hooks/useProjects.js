import { useState, useEffect, useCallback } from 'react'
import { listProjects, createProject, deleteProject } from '../api/projects.js'

export function useProjects() {
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    const { data, error: err } = await listProjects()
    if (err) {
      setError(typeof err === 'string' ? err : err.message || 'Failed to load projects')
    } else {
      setProjects(data?.projects || [])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const addProject = async (payload) => {
    const { data, error: err } = await createProject(payload)
    if (err) throw new Error(typeof err === 'string' ? err : err.message)
    await refresh()
    return data.project
  }

  const removeProject = async (id) => {
    const { error: err } = await deleteProject(id)
    if (err) throw new Error(typeof err === 'string' ? err : err.message)
    setProjects((prev) => prev.filter((p) => p.id !== id))
  }

  return { projects, loading, error, refresh, addProject, removeProject }
}
