import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ClipboardList, FileText } from 'lucide-react'
import { createReview, getReview, getWorkflowSample, renovationWorkflow, updateReview } from '../api/workflows.js'
import { useApp } from '../contexts/AppContext.jsx'
import { useVoiceIntake } from '../hooks/useVoiceIntake.js'
import { LanguageSelector } from '../components/common/LanguageSelector.jsx'
import { Button } from '../components/common/Button.jsx'
import { VoiceCapture } from '../components/voice/VoiceCapture.jsx'

const reviewPath = (id) => `/workflows/${renovationWorkflow}/${id}`
const findingStatus = { compare: 'Check against quote', missing: 'Missing detail', confirm: 'Confirm detail' }

function ReviewHeader({ title, children }) {
  return (
    <header className="border-b border-subtle pb-5 space-y-3">
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-ink-muted hover:text-ink-primary"><ArrowLeft size={15} /> All tasks</Link>
      <h1 className="font-editorial text-5xl">{title}</h1>
      {children}
    </header>
  )
}

export function NewRenovationReview() {
  const navigate = useNavigate()
  const { language: defaultLanguage } = useApp()
  const [language, setLanguage] = useState(defaultLanguage || 'en-IN')
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [quote, setQuote] = useState('')
  const [source, setSource] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const onTranscript = useCallback((data) => { setNotes(data.text); setSource(data) }, [])
  const voice = useVoiceIntake(language, renovationWorkflow, onTranscript)
  const locked = busy || voice.processing || voice.isRecording

  async function loadSample() {
    setBusy(true)
    setError('')
    const { data, error } = await getWorkflowSample(renovationWorkflow)
    if (error) setError(error.message || error)
    else onTranscript({ text: data.notes, demo: true, language: 'en-IN' })
    setBusy(false)
  }

  async function submit(event) {
    event.preventDefault()
    if (locked || !notes.trim()) return
    setBusy(true)
    setError('')
    const { data, error } = await createReview(renovationWorkflow, {
      title: title.trim() || 'Bathroom renovation',
      notes,
      quote,
      language: source?.language || language,
      originalTranscript: source?.text,
      demo: Boolean(source?.demo),
    })
    if (error) {
      setError(error.message || error)
      setBusy(false)
    } else navigate(reviewPath(data.review.id), { replace: true })
  }

  return (
    <div className="max-w-4xl space-y-6 animate-fade-in">
      <ReviewHeader title="Check a renovation quote">
        <p className="text-sm text-ink-muted">Review bathroom site notes against a checklist and any existing quote.</p>
      </ReviewHeader>
      <form onSubmit={submit} className="space-y-5">
        <label className="block text-sm font-medium">Review title <span className="text-ink-muted font-normal">(optional)</span>
          <input value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} disabled={busy} className="workspace-field mt-2" />
        </label>
        <div className="flex flex-wrap justify-between items-center gap-3">
          <h2 className="font-editorial text-2xl">Capture the site visit</h2>
          <LanguageSelector value={language} onChange={setLanguage} />
        </div>
        {!busy && <VoiceCapture voice={voice} label="Record site notes" />}
        <div className="grid md:grid-cols-2 gap-5">
          <label className="block text-sm font-medium">Site notes or corrected transcript
            <textarea value={notes} maxLength={16000} rows={7} onChange={(e) => { setNotes(e.target.value); if (!e.target.value) setSource(null) }}
              disabled={locked} className="workspace-field mt-2" />
          </label>
          <label className="block text-sm font-medium">Existing quote <span className="text-ink-muted font-normal">(optional)</span>
            <textarea value={quote} maxLength={16000} rows={7} onChange={(e) => setQuote(e.target.value)}
              disabled={busy} className="workspace-field mt-2" placeholder="Paste the quote text here" />
          </label>
        </div>
        {source?.demo && <p className="text-sm text-[var(--status-warning)]">Demo site notes. Clear the sample to start with your own notes.</p>}
        {error && <p role="alert" className="text-sm text-[var(--status-danger)]">{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={locked || !notes.trim()}>
            {busy ? 'Please wait…' : 'Confirm notes and check quote'} <ArrowRight size={16} />
          </Button>
          {!notes && <Button variant="secondary" onClick={loadSample} disabled={locked}>Load demo site notes</Button>}
        </div>
      </form>
    </div>
  )
}

function SavedReview({ initialReview }) {
  const [review, setReview] = useState(initialReview)
  const [answers, setAnswers] = useState(initialReview.answers)
  const [draft, setDraft] = useState(initialReview.draft)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const draftChanged = draft !== review.draft
  const answersChanged = review.findings.some(({ id }) => (answers[id] || '').trim() !== (review.answers[id] || ''))
  const open = review.findings.filter(({ id }) => !review.answers[id]).length

  async function save(update) {
    setBusy(true)
    setMessage('')
    setError('')
    const { data, error } = await updateReview(renovationWorkflow, review.id, { revision: review.revision, ...update })
    if (error) setError(error.message || error)
    else {
      setReview(data.review)
      setAnswers(data.review.answers)
      setDraft(data.review.draft)
      setMessage(update.answers ? 'Confirmed details saved and draft rebuilt.' : 'Draft saved.')
    }
    setBusy(false)
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <ReviewHeader title={review.title}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-muted">
          <span>Bathroom quote review</span>
          <span>{open} open {open === 1 ? 'item' : 'items'}</span>
          {review.demo && <span className="font-medium text-[var(--status-warning)]">Demo review</span>}
        </div>
      </ReviewHeader>
      <details className="bg-surface border border-subtle rounded-sm p-4">
        <summary className="cursor-pointer text-sm font-medium">Review source notes{review.quote && ' and quote'}</summary>
        <div className="grid md:grid-cols-2 gap-4 mt-4 text-sm">
          <div><h2 className="font-semibold">Site notes</h2><p className="whitespace-pre-wrap wrap-anywhere text-ink-muted">{review.notes}</p></div>
          {review.quote && <div><h2 className="font-semibold">Existing quote</h2><p className="whitespace-pre-wrap wrap-anywhere text-ink-muted">{review.quote}</p></div>}
          {review.originalTranscript && review.originalTranscript !== review.notes && (
            <div><h2 className="font-semibold">Original transcript</h2><p className="whitespace-pre-wrap wrap-anywhere text-ink-muted">{review.originalTranscript}</p></div>
          )}
        </div>
      </details>
      <div className="grid xl:grid-cols-[minmax(0,1fr)_minmax(19rem,0.85fr)] gap-7 items-start">
        <section aria-labelledby="findings-heading" className="space-y-4">
          <div className="flex items-center gap-2"><ClipboardList size={19} /><h2 id="findings-heading" className="font-editorial text-3xl">Checklist findings</h2></div>
          <p className="text-sm text-ink-muted">Record the agreed wording for each item. Leave unanswered items blank.</p>
          <ul className="border-y border-subtle divide-y divide-subtle">
            {review.findings.map((finding) => (
              <li key={finding.id} className="py-4 space-y-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <h3 className="font-semibold text-sm">{finding.item}</h3>
                  <span className={`text-xs ${review.answers[finding.id] ? 'text-[var(--status-success)]' : 'text-ink-muted'}`}>
                    {review.answers[finding.id] ? 'Confirmed' : findingStatus[finding.status]}
                  </span>
                </div>
                {finding.evidence.map(({ source, quote }, index) => (
                  <blockquote key={index} className="border-l-2 border-strong pl-2 text-sm text-ink-muted wrap-anywhere">
                    <span className="block text-xs font-medium">{source}</span>{quote}
                  </blockquote>
                ))}
                <p id={`question-${finding.id}`} className="text-sm">{finding.question}</p>
                <textarea aria-label={`Confirmed detail for ${finding.item}`} aria-describedby={`question-${finding.id}`}
                  className="workspace-field" rows={2} maxLength={1200} value={answers[finding.id] || ''} disabled={busy || draftChanged}
                  onChange={(e) => setAnswers((previous) => ({ ...previous, [finding.id]: e.target.value }))} />
              </li>
            ))}
          </ul>
          <Button onClick={() => save({ answers })} disabled={busy || !answersChanged || draftChanged}>Save details and rebuild draft</Button>
          <p className="text-xs text-ink-muted">Rebuilding replaces the draft text with the confirmed details and open questions.</p>
        </section>
        <section aria-labelledby="draft-heading" className="bg-surface border border-subtle rounded-sm p-4 space-y-3 xl:sticky xl:top-6">
          <div className="flex items-center gap-2"><FileText size={19} /><h2 id="draft-heading" className="font-editorial text-3xl">Editable draft</h2></div>
          <p className="text-sm text-ink-muted">Review confirmed prices and commitments before sharing.</p>
          <textarea aria-label="Editable renovation draft" className="workspace-field font-mono" rows={15}
            maxLength={32000} value={draft} disabled={busy || answersChanged} onChange={(e) => setDraft(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => save({ draft })} disabled={busy || !draftChanged}>Save draft</Button>
            {draftChanged && <Button variant="ghost" onClick={() => setDraft(review.draft)} disabled={busy}>Discard draft edits</Button>}
          </div>
        </section>
      </div>
      {(message || error || busy) && (
        <p role={error ? 'alert' : 'status'} className={`sticky bottom-3 border border-subtle p-3 bg-elevated text-sm ${error ? 'text-[var(--status-danger)]' : 'text-ink-primary'}`}>
          {busy ? 'Saving review…' : error || message}
        </p>
      )}
    </div>
  )
}

export function RenovationReview() {
  const { id } = useParams()
  const [result, setResult] = useState(null)
  useEffect(() => {
    let active = true
    getReview(renovationWorkflow, id).then((response) => { if (active) setResult({ ...response, id }) })
    return () => { active = false }
  }, [id])
  if (result?.id !== id) return <p role="status">Loading review…</p>
  if (result.error) return <ReviewHeader title="Review unavailable"><p role="alert">{result.error.message || result.error}</p></ReviewHeader>
  return <SavedReview key={id} initialReview={result.data.review} />
}
