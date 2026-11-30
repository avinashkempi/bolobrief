import { get, post, upload } from './client.js'

export function getConversation(projectId) {
  return get(`/projects/${projectId}/conversations`)
}

export function sendMessage(projectId, { message, language }) {
  return post(`/projects/${projectId}/conversations`, { message, language })
}

export function sendAudio(projectId, audioBlob, language) {
  const formData = new FormData()
  formData.append('audio', audioBlob, 'recording.webm')
  if (language) formData.append('language', language)
  return upload(`/projects/${projectId}/conversations/audio`, formData)
}

export function transcribeAudio(audioBlob, language, context) {
  const formData = new FormData()
  formData.append('audio', audioBlob, 'recording.webm')
  if (language) formData.append('language', language)
  if (context) formData.append('context', context)
  return upload('/stt/transcribe', formData)
}
