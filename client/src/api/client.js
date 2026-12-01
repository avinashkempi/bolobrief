const BASE = '/api'

async function request(path, options = {}) {
  const url = `${BASE}${path}`
  const config = { ...options }

  if (config.body && !(config.body instanceof FormData)) {
    config.headers = {
      'Content-Type': 'application/json',
      ...config.headers,
    }
    config.body = JSON.stringify(config.body)
  }

  try {
    const res = await fetch(url, config)
    const contentType = res.headers.get('content-type') || ''

    let data = null
    if (contentType.includes('application/json')) {
      data = await res.json()
    } else if (contentType.includes('audio/')) {
      data = await res.blob()
    } else {
      data = await res.text()
    }

    if (!res.ok) {
      return {
        data: null,
        error: data?.error || data?.message || `Request failed with status ${res.status}`,
      }
    }

    return { data, error: null }
  } catch (err) {
    return { data: null, error: err.message || 'Network error' }
  }
}

export function get(path) {
  return request(path)
}

export function post(path, body) {
  return request(path, { method: 'POST', body })
}

export function put(path, body) {
  return request(path, { method: 'PUT', body })
}

export function patch(path, body) {
  return request(path, { method: 'PATCH', body })
}

export function del(path, options = {}) {
  return request(path, { method: 'DELETE', ...options })
}

export function upload(path, formData) {
  return request(path, { method: 'POST', body: formData })
}
