import { useEffect, useState } from 'react'
import { transcribeAudio } from '../api/conversations.js'
import { useAudioRecorder } from './useAudioRecorder.js'

export function useVoiceIntake(language, context, onTranscript) {
  const recorder = useAudioRecorder()
  const { audioBlob, isRecording, resetRecording } = recorder
  const [processing, setProcessing] = useState(false)
  const [transcriptionError, setTranscriptionError] = useState('')

  useEffect(() => {
    if (!audioBlob || isRecording) return
    let active = true

    setProcessing(true)
    setTranscriptionError('')
    transcribeAudio(audioBlob, language, context).then(({ data, error }) => {
      if (!active) return
      setProcessing(false)
      if (error) setTranscriptionError(error.message || error)
      else if (data?.text) onTranscript(data)
      else setTranscriptionError('No speech was transcribed. Try again or enter the text.')
      resetRecording()
    })
    return () => { active = false }
  }, [audioBlob, isRecording, language, context, onTranscript, resetRecording])

  return { ...recorder, processing, error: transcriptionError || recorder.error }
}
