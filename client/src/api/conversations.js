import { get, post, upload } from './client.js'

export function getConversation(projectId) {
  return get(`/projects/${projectId}/conversations`)
}

export function sendMessage(projectId, { message, language, original_transcript, transcript_demo }) {
  return post(`/projects/${projectId}/conversations`, { message, language, original_transcript, transcript_demo })
}

export function transcribeAudio(audioBlob, language, context) {
  const formData = new FormData()
  formData.append('audio', audioBlob, 'recording.webm')
  if (language) formData.append('language', language)
  if (context) formData.append('context', context)
  return upload('/stt/transcribe', formData)
}
