import { get, put, del, post, upload } from './client.js'

export function getSettings() {
  return get('/settings')
}

export function updateSettings(prefs) {
  return put('/settings', prefs)
}

export function uploadVoiceReference(file, transcript, consent) {
  const fd = new FormData()
  fd.append('audio', file)
  fd.append('transcript', transcript)
  fd.append('consent', consent ? 'true' : 'false')
  return upload('/settings/voice-reference', fd)
}

export function getTtsStatus() {
  return get('/tts/status')
}

export function synthesizeSpeech(text, language) {
  return post('/tts/synthesize', { text, language })
}

export function clearAllData() {
  return del('/data', {
    headers: { 'X-Confirm-Delete': 'DELETE_ALL_DATA' },
  })
}
