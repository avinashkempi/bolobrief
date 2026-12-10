import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Plus } from 'lucide-react'
import { getMissingReview, listMissingReviews, listMissingWorkflows, runMissingReview } from '../api/workflows.js'
import { Button } from '../components/common/Button.jsx'
import { LanguageSelector } from '../components/common/LanguageSelector.jsx'
import { VoiceCapture } from '../components/voice/VoiceCapture.jsx'
import { useApp } from '../contexts/AppContext.jsx'
import { useVoiceIntake } from '../hooks/useVoiceIntake.js'

const labels = {
  quote: 'Draft quote', 'approved-scope': 'Approved scope', order: 'Invoice or order',
  received: 'Received counts', objective: 'Lesson objective', observations: 'Anonymised observations',
  other: 'Other reference', input: 'Confirmed input', 'follow-up': 'Follow-up',
}
const hints = {
  order: 'One item per line. Enter Item | Quantity | Unit, including pack size where relevant.',
  received: 'One item per line. Enter Item | Quantity | Unit | Damaged quantity. Use the same item name and unit as the order.',
  observations: 'Remove learner names and identifying details before adding observations or work samples.',
  'approved-scope': 'Paste the approved scope you want to compare against.',
}
const messages = { 'review-ready': 'Review ready', 'clarification-needed': 'Choose a workflow', 'more-input-needed': 'More input needed' }
const path = (id) => `/find-missing/${id}`
const message = (error) => error?.message || error
const workflowTitle = (workflows, id) => id === 'general' ? 'General review' : workflows.find((workflow) => workflow.id === id)?.title
const newId = () => {
  if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID()
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function ReferenceFields({ references, types, setReferences, confirmed, setConfirmed, suggestion }) {
  function update(next) {
    setReferences(next)
    setConfirmed(false)
  }

  function add(type, text = '') {
    update([...references, { id: newId(), type, text }])
  }

  return (
    <fieldset className="space-y-3 border-t border-subtle pt-4">
      <legend className="font-editorial text-2xl pr-2">References</legend>
      {references.map(({ id, type, text }) => (
        <div key={id} className="space-y-2 border-b border-subtle pb-3">
          <label className="block text-sm font-medium">
            {labels[type]}
            <textarea value={text} onChange={(event) => update(references.map((row) => row.id === id ? { ...row, text: event.target.value } : row))}
              rows={3} maxLength={16000} className="workspace-field mt-1" />
          </label>
          {hints[type] && <p className="text-xs text-ink-muted">{hints[type]}</p>}
          <button type="button" className="text-xs underline" onClick={() => update(references.filter((row) => row.id !== id))}>
            Remove {labels[type].toLowerCase()}
          </button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {references.length < 12 && types.map((type) => (
          <Button key={type} variant="secondary" onClick={() => add(type)}><Plus size={14} /> {labels[type]}</Button>
        ))}
        {suggestion && references.length < 12 && !references.some(({ type }) => type === 'received') && (
          <Button variant="secondary" onClick={() => add('received', suggestion)}>Use counts from notes</Button>
        )}
      </div>
      {references.some(({ type }) => type === 'order' || type === 'received') && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-1 accent-[var(--accent)]" />
          I verified the counts, units, pack sizes and damaged quantities.
        </label>
      )}
    </fieldset>
  )
}

function ReviewResult({ review, workflows, onChoose, onAnswer }) {
  if (!review) return null
  const { details, findings, limits, mismatch, outcome, sources } = review
  const sourceName = (id) => {
    const index = sources.findIndex(({ sourceId }) => sourceId === id)
    const source = sources[index]
    return source ? `${labels[source.kind] || source.kind} · Source ${index + 1}` : id
  }
  return (
    <section aria-labelledby="review-result" className="space-y-4 border-t border-subtle pt-5">
      <div>
        <h2 id="review-result" className="font-editorial text-3xl">{messages[outcome]}</h2>
        {review.workflowId && <p className="text-sm text-ink-muted">
          {workflowTitle(workflows, review.workflowId)}{review.selection === 'auto' ? ' · Matched by Auto' : ''}
        </p>}
        {review.transcriptDemo && <p className="text-sm text-[var(--status-warning)]">Includes a sample transcript.</p>}
        {review.analysisDemo && <p className="text-sm text-[var(--status-warning)]">Sample analysis.</p>}
      </div>
      {limits && <p className="text-sm text-ink-muted">{limits}</p>}
      {mismatch && <div className="flex flex-wrap gap-2 items-center">
        <p className="text-sm">{mismatch.message}</p>
        <Button variant="secondary" onClick={() => onChoose(mismatch.suggestedUseCaseId)}>Switch workflow</Button>
      </div>}
      {review.question && <p className="text-sm">{review.question}</p>}
      {review.options && <div className="flex flex-wrap gap-2">
        {review.options.map((id) => <Button key={id} variant="secondary" onClick={() => onChoose(id)}>{workflowTitle(workflows, id)}</Button>)}
      </div>}
      {review.needed && <ul className="list-disc pl-5 text-sm space-y-1">{review.needed.map((item) => <li key={item}>{item}</li>)}</ul>}
      {findings?.length === 0 && <p className="text-sm text-ink-muted">No open findings in the material reviewed.</p>}
      {findings?.length > 0 && (
        <ul className="border-y border-subtle divide-y divide-subtle">
          {findings.map(({ id, item, status, checked, nextAction, checklist, evidence }) => (
            <li key={id} className="py-4 space-y-2">
              <div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">{item}</h3><span className="capitalize text-sm text-ink-muted">{status}</span></div>
              <p className="text-sm">{checked}</p>
              {checklist && checklist !== item && <p className="text-xs text-ink-muted">{checklist}</p>}
              {evidence.map(({ sourceId, quote }, index) => (
                <blockquote key={`${sourceId}-${index}`} className="border-l-2 border-strong pl-3 text-sm text-ink-muted whitespace-pre-wrap wrap-anywhere">
                  <span className="block font-medium text-xs">{sourceName(sourceId)}</span>{quote}
                </blockquote>
              ))}
              <p className="text-sm font-medium">{nextAction}</p>
              <button type="button" className="text-sm underline underline-offset-4" onClick={() => onAnswer(id)}>Answer this finding</button>
            </li>
          ))}
        </ul>
      )}
      {(details?.activity || details?.followUpQuestion || details?.question) && (
        <div className="space-y-2 text-sm">
          {details.activity && <><h3 className="font-semibold">Reteaching activity</h3><p>{details.activity}</p></>}
          {(details.followUpQuestion || details.question) && <><h3 className="font-semibold">Follow-up question</h3><p>{details.followUpQuestion || details.question}</p></>}
        </div>
      )}
      {sources.length > 0 && <details className="border border-subtle bg-surface rounded-sm p-3">
        <summary className="cursor-pointer text-sm">Review sources and answers</summary>
        {sources.map((source) => <div key={source.sourceId} className="mt-3 text-sm">
          <p className="font-medium">{sourceName(source.sourceId)}{source.demo ? ' · Sample' : ''}</p>
          <p className="whitespace-pre-wrap wrap-anywhere text-ink-muted">{source.text}</p>
          {source.originalTranscript && source.originalTranscript !== source.text && <p className="whitespace-pre-wrap text-ink-muted">Original transcript — {source.originalTranscript}</p>}
        </div>)}
        {review.originalTranscript && review.originalTranscript !== review.input && <p className="mt-3 text-sm whitespace-pre-wrap text-ink-muted">Original transcript — {review.originalTranscript}</p>}
      </details>}
    </section>
  )
}

function ReviewWorkspace({ initialReview, workflows, initialWorkflow }) {
  const navigate = useNavigate()
  const { language: defaultLanguage } = useApp()
  const [review, setReview] = useState(initialReview)
  const [selection, setSelection] = useState(initialReview?.workflowId || initialWorkflow || 'auto')
  const [language, setLanguage] = useState(initialReview?.language || defaultLanguage || 'en-IN')
  const [input, setInput] = useState('')
  const [source, setSource] = useState(null)
  const [references, setReferences] = useState(initialReview?.references || [])
  const [confirmed, setConfirmed] = useState(Boolean(initialReview?.confirmed))
  const [answer, setAnswer] = useState('')
  const [draft, setDraft] = useState(initialReview?.draft ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState('')
  const operation = useRef(null)
  const inputField = useRef(null)
  const onTranscript = useCallback((data) => { setInput(data.text); setSource(data) }, [])
  const voice = useVoiceIntake(language, selection === 'renovation-quote' ? selection : 'find-missing', onTranscript)
  const locked = busy || voice.processing || voice.isRecording
  const workflow = workflows.find(({ id }) => id === selection)
  const types = workflow ? [...new Set([...workflow.references, 'other'])] : Object.keys(hints).concat(['quote', 'objective', 'other'])
  const savedReferences = references.filter(({ text }) => text.trim()).map((reference) => ({ ...reference, text: reference.text.trim() }))
  const referencesChanged = JSON.stringify(savedReferences) !== JSON.stringify(review?.references || [])
  const selectedAnswer = review?.findings?.find(({ id }) => id === answer)
  const canSubmit = review
    ? Boolean(input.trim() || referencesChanged || confirmed !== review.confirmed || selection !== (review.workflowId || 'auto') || language !== review.language)
    : Boolean(input.trim() || savedReferences.length)

  async function save(update) {
    if (locked) return
    setBusy(true)
    setError(null)
    setNotice('')
    const body = { ...update, ...(review ? { reviewId: review.reviewId, revision: review.revision } : {}) }
    const payload = JSON.stringify(body)
    if (operation.current?.payload !== payload) operation.current = { payload, id: newId() }
    const response = await runMissingReview({ ...body, requestId: operation.current.id })
    if (response.error) setError(response.error)
    else {
      operation.current = null
      const saved = response.data.review
      setReview(saved)
      setSelection(saved.workflowId || 'auto')
      setReferences(saved.references)
      setConfirmed(Boolean(saved.confirmed))
      setDraft(saved.draft ?? '')
      setAnswer('')
      setInput('')
      setSource(null)
      setLanguage(saved.language)
      setNotice(update.draft !== undefined ? 'Draft saved.' : 'Review saved.')
      if (!review) navigate(path(saved.reviewId), { replace: true })
    }
    setBusy(false)
  }

  function submit(event, choice) {
    event?.preventDefault()
    const selectedUseCaseId = choice || selection
    const switched = Boolean(review?.workflowId && selectedUseCaseId !== review.workflowId)
    save({
      ...(selectedUseCaseId !== (review?.workflowId || 'auto') ? { selectedUseCaseId } : {}),
      ...(input.trim() ? { input, ...(selectedAnswer && !switched ? { followUpTo: answer } : {}) } : {}),
      ...(referencesChanged ? { references: savedReferences } : {}),
      ...(confirmed !== Boolean(review?.confirmed) || (referencesChanged && confirmed) ? { confirmed } : {}),
      language: source?.language || language,
      ...(source ? { originalTranscript: source.text, demo: Boolean(source.demo) } : {}),
    })
  }

  return (
    <div className="space-y-6">
      <ReviewResult review={review} workflows={workflows} onChoose={(choice) => submit(null, choice)} onAnswer={(id) => {
        setAnswer(id)
        inputField.current?.focus()
      }} />
      <form onSubmit={submit} className="space-y-4">
        <fieldset disabled={locked} className="space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="block text-sm font-medium flex-1 min-w-48">
              Workflow
              <select value={selection} onChange={(event) => { setSelection(event.target.value); setAnswer('') }} className="workspace-field mt-1">
                <option value="auto">Auto</option>
                {workflows.map(({ id, title }) => <option key={id} value={id}>{title}{id === 'renovation-quote' ? ' (bathrooms)' : ''}</option>)}
                <option value="general">General review</option>
              </select>
            </label>
            <LanguageSelector value={language} onChange={setLanguage} />
          </div>
          {workflow && <p className="text-sm text-ink-muted">{workflow.description} {workflow.required}</p>}
        </fieldset>
        {!busy && <VoiceCapture voice={voice} label={review ? 'Record follow-up' : 'Record what you want checked'} />}
        <fieldset disabled={locked} className="space-y-4">
          <label className="block text-sm font-medium">
            {selectedAnswer ? `Confirmed answer for ${selectedAnswer.item}` : review ? 'Follow-up or additional notes' : 'What would you like checked?'}
            <textarea ref={inputField} value={input} onChange={(event) => {
              setInput(event.target.value)
              if (!event.target.value) setSource(null)
            }} rows={review ? 3 : 6} maxLength={16000} className="workspace-field mt-1"
              placeholder={source ? 'Review and correct the transcript' : 'Type here or record a transcript'} />
          </label>
          {selectedAnswer && <p className="text-sm">{selectedAnswer.nextAction} <button type="button" className="underline" onClick={() => setAnswer('')}>Clear selected finding</button></p>}
          {selection === 'supplier-delivery' && <p className="text-xs text-ink-muted">
            To dictate a count, use a line such as “Received 20 boxes of matte tile, 2 damaged”.
          </p>}
          {source && <p className={source.demo ? 'text-sm text-[var(--status-warning)]' : 'text-sm text-ink-muted'}>
            {source.demo ? 'Sample transcript. ' : ''}Correct the transcript before submitting.
          </p>}
          <ReferenceFields references={references} types={types} setReferences={setReferences}
            confirmed={confirmed} setConfirmed={setConfirmed} suggestion={review?.details?.suggestedReceived} />
        </fieldset>
        <Button type="submit" disabled={locked || !canSubmit}>
          {busy ? 'Reviewing…' : review ? 'Update review' : 'Find the Missing'} <ArrowRight size={16} />
        </Button>
      </form>
      {review?.draft != null && <section className="border-t border-subtle pt-4 space-y-3">
        <label className="block font-editorial text-2xl">Editable draft
          <textarea value={draft} className="workspace-field font-mono mt-2" maxLength={32000} rows={9} disabled={locked}
            onChange={(event) => setDraft(event.target.value)} />
        </label>
        <Button variant="secondary" disabled={locked || draft === review.draft} onClick={() => save({ draft })}>Save draft</Button>
      </section>}
      {(error || notice || busy) && <p role={error ? 'alert' : 'status'} className="text-sm sticky bottom-3 border border-subtle p-3 bg-elevated">
        {busy ? 'Saving review…' : error ? message(error) : notice}
        {error?.code === 'REVISION_CONFLICT' && <button type="button" className="underline ml-2" onClick={() => window.location.reload()}>Reopen latest review</button>}
      </p>}
    </div>
  )
}

export default function FindMissing() {
  const { id } = useParams()
  const [query] = useSearchParams()
  const [catalog, setCatalog] = useState(null)
  const [saved, setSaved] = useState(null)
  const [result, setResult] = useState(null)

  useEffect(() => {
    let active = true
    listMissingWorkflows().then((response) => { if (active) setCatalog(response) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    if (id) getMissingReview(id).then((response) => { if (active) setResult({ ...response, id }) })
    else listMissingReviews().then((response) => { if (active) setSaved(response) })
    return () => { active = false }
  }, [id])

  const error = catalog?.error || (id && result?.id === id && result.error)
  const workflows = catalog?.data?.workflows
  const requested = query.get('workflow')
  const initialWorkflow = workflows?.some(({ id }) => id === requested) ? requested : 'auto'
  return (
    <div className="max-w-4xl space-y-6">
      <header className="space-y-3 border-b border-subtle pb-5">
        <Link to={id ? '/find-missing' : '/'} className="inline-flex items-center gap-2 text-sm text-ink-muted"><ArrowLeft size={15} />{id ? 'New or saved reviews' : 'All tasks'}</Link>
        <h1 className="font-editorial text-5xl">Find the Missing</h1>
      </header>
      {error ? <p role="alert">{message(error)}</p>
        : workflows && (!id || result?.id === id)
          ? <ReviewWorkspace key={id || initialWorkflow} initialReview={id ? result.data.review : null} workflows={workflows} initialWorkflow={initialWorkflow} />
          : <p role="status">Loading review workspace…</p>}
      {!id && saved?.error && <p role="alert">{message(saved.error)}</p>}
      {!id && saved?.data?.reviews.length > 0 && <section className="space-y-3">
        <h2 className="font-editorial text-3xl">Saved reviews</h2>
        <ul className="border-y border-subtle divide-y divide-subtle">
          {saved.data.reviews.map((item) => (
            <li key={item.reviewId}>
              <Link to={path(item.reviewId)} className="flex flex-wrap justify-between gap-2 py-3 text-sm hover:bg-surface">
                <span className="wrap-anywhere">{item.input.slice(0, 90) || workflowTitle(workflows || [], item.workflowId) || 'Review'}</span>
                <span className="text-ink-muted">{messages[item.outcome]}{item.demo ? ' · Demo' : ''}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>}
    </div>
  )
}
