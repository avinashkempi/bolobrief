import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../common/Badge.jsx'
import { Button } from '../common/Button.jsx'
import { listProjects } from '../../api/projects.js'
import { getScopeVersions } from '../../api/scope.js'

function Field({ label, children, ...props }) {
  return <label className="block min-w-0 text-sm font-medium">
    {label}
    {children ? <select {...props} className="workspace-field mt-1">{children}</select>
      : <input {...props} className="workspace-field mt-1" />}
  </label>
}

function TextField({ label, rows = 3, ...props }) {
  return <label className="block min-w-0 text-sm font-medium">{label}
    <textarea {...props} rows={rows} className="workspace-field mt-1" />
  </label>
}

const quoteFields = {
  client: 'Client or project', deliverables: 'Deliverables', responsibilities: 'Responsibilities and inclusions',
  exclusions: 'Exclusions', schedule: 'Schedule', payment: 'Payment terms', taxes: 'Taxes and fees', acceptance: 'Acceptance',
}
const currencies = ['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY']
const bases = ['fixed', 'unit', 'hourly', 'recurring']
const blankLine = (id) => ({ id, description: '', currency: 'INR', basis: 'fixed', rate: '', quantity: '', unit: '', period: '', assumptions: '', confirmed: false })
const value = (update, key) => (event) => update({ [key]: event.target.value })
const decimal = (value) => value === '' || value == null ? null : value
function money(amount, currency) {
  if (amount == null) return 'Open'
  const units = BigInt(amount)
  const scale = currency === 'JPY' ? 1n : 100n
  const whole = units / scale
  const remainder = units % scale
  const format = new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency })
  return format.formatToParts(whole).map(({ type, value }) => type === 'fraction' ? String(remainder).padStart(2, '0') : value).join('')
}

function BaselinePicker({ selected, onChange }) {
  const [projects, setProjects] = useState([])
  const [projectId, setProjectId] = useState(selected?.projectId || '')
  const [versions, setVersions] = useState([])
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    listProjects().then(({ data, error }) => {
      if (active) { setProjects(data?.projects || []); setError(error?.message || '') }
    })
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (!projectId) return
    let active = true
    getScopeVersions(projectId).then(({ data, error }) => {
      if (active) { setVersions(data?.versions?.filter(({ approved_at }) => approved_at) || []); setError(error?.message || '') }
    })
    return () => { active = false }
  }, [projectId])
  return <details className="border-y border-subtle py-3">
    <summary className="cursor-pointer text-sm">Compare with an approved project scope</summary>
    <div className="review-fields mt-3">
      <Field label="Project" value={projectId} onChange={(event) => { setProjectId(event.target.value); setVersions([]); onChange(null) }}>
        <option value="">Choose a project</option>
        {projects.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </Field>
      {projectId && <Field label="Approved version" value={selected?.versionId || ''} onChange={(event) =>
        onChange(event.target.value ? { projectId, versionId: event.target.value } : null)}>
        <option value="">Choose a version</option>
        {versions.map(({ id, version }) => <option key={id} value={id}>Version {version}</option>)}
      </Field>}
    </div>
    {projectId && <Link className="mt-3 inline-block text-sm underline" to={`/projects/${projectId}`}>Open project workspace</Link>}
    {error && <p role="alert" className="text-sm">{error}</p>}
  </details>
}

export function QuoteEditor({ review, busy, save, makeId }) {
  const { output, typedInputs } = review
  const [fields, setFields] = useState(typedInputs?.fields || {})
  const [lines, setLines] = useState(output.lines)
  const [baseline, setBaseline] = useState(typedInputs?.project || null)
  const [linesChanged, setLinesChanged] = useState(false)
  const [preview, setPreview] = useState(false)
  const [copyStatus, setCopyStatus] = useState('')
  const changeLines = (next) => { setLines(next); setLinesChanged(true) }
  const dirty = linesChanged || JSON.stringify(fields) !== JSON.stringify(typedInputs?.fields || {}) ||
    JSON.stringify(baseline) !== JSON.stringify(typedInputs?.project || null)
  const valid = lines.every(({ description, rate, quantity }) => description.trim() &&
    [rate, quantity].every((entry) => entry == null || entry === '' || /^\d{1,10}(?:\.\d{1,4})?$/.test(entry)))
  const saveQuote = (ready) => save({ quote: {
    mode: output.mode, fields, project: baseline, ready,
    ...(linesChanged ? { lines: lines.map(({ amountMinor, ...line }) => ({
      ...line, rate: decimal(line.rate), quantity: decimal(line.quantity),
    })) } : {}),
  } })
  const document = review.draftEdited ? review.draft : review.generatedDraft
  async function copy() {
    try { await navigator.clipboard.writeText(document); setCopyStatus('Quote copied.') }
    catch { setCopyStatus('Select and copy the text from the preview.') }
  }

  return <section className="panel space-y-5 p-4 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="section-title">Quote</h2>
      <Badge color={output.ready ? 'emerald' : 'slate'} dot>{output.ready ? 'Ready to send' : 'Draft quote'}</Badge>
    </div>
    {output.totals.length > 0 && <dl className="panel panel-muted divide-y divide-subtle">
      {output.totals.map(({ currency, period, amountMinor, lineIds }) => (
        <div key={`${currency}:${period}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <dt className="text-sm font-semibold">
            {period ? `Recurring subtotal per ${period}` : 'One-time subtotal'}
            <span className="block text-xs font-normal text-ink-muted">{currency} · {lineIds.length} {lineIds.length === 1 ? 'line' : 'lines'}</span>
          </dt>
          <dd className="font-mono text-xl font-semibold tabular-nums">{money(amountMinor, currency)}</dd>
        </div>
      ))}
    </dl>}
    {linesChanged && <p className="text-sm text-ink-muted">Saved totals update after you recalculate the quote.</p>}
    <div className="review-fields">
      {Object.entries(quoteFields).map(([key, label]) =>
        <TextField key={key} label={label} value={fields[key] ?? output.fields[key]} maxLength={4000}
          onChange={(event) => setFields({ ...fields, [key]: event.target.value })} />)}
    </div>
    <div className="space-y-3">
      <h3 className="font-semibold">Price lines</h3>
      {lines.map((line, index) => {
        const update = (patch) => changeLines(lines.map((entry) => entry.id === line.id ? { ...entry, ...patch, ...('confirmed' in patch ? {} : { evidence: [], confirmed: false }) } : entry))
        return <fieldset key={line.id} disabled={busy} className="border border-subtle p-3 rounded-sm">
          <legend className="px-1 text-sm font-semibold">Price line {index + 1}</legend>
          <div className="review-fields">
            <Field label="Deliverable or charge" value={line.description} maxLength={400} onChange={value(update, 'description')} />
            <Field label="Currency" value={line.currency} onChange={value(update, 'currency')}>
              {currencies.map((currency) => <option key={currency}>{currency}</option>)}
            </Field>
            <Field label="Billing basis" value={line.basis} onChange={value(update, 'basis')}>
              {bases.map((basis) => <option key={basis}>{basis}</option>)}
            </Field>
            <Field label="Rate" value={line.rate ?? ''} inputMode="decimal" onChange={value(update, 'rate')} />
            {line.basis !== 'fixed' && <Field label={line.basis === 'hourly' ? 'Hours' : 'Quantity'} value={line.quantity ?? ''} inputMode="decimal" onChange={value(update, 'quantity')} />}
            {line.basis === 'unit' && <Field label="Unit" value={line.unit} onChange={value(update, 'unit')} />}
            {line.basis === 'recurring' && <Field label="Billing period" value={line.period} placeholder="month" onChange={value(update, 'period')} />}
            <Field label="Assumptions" value={line.assumptions} maxLength={1200} onChange={value(update, 'assumptions')} />
          </div>
          <div className="mt-3 flex flex-wrap justify-between items-center gap-2 text-sm">
            <label><input type="checkbox" checked={line.confirmed} onChange={(event) => update({ confirmed: event.target.checked })} /> Confirm pricing</label>
            <Badge color={line.confirmed ? 'emerald' : 'slate'} dot>{line.confirmed ? 'Confirmed' : 'Unconfirmed'}</Badge>
            <span className="font-mono">{linesChanged ? 'Recalculate to update' : money(line.amountMinor, line.currency)}</span>
            <Button variant="ghost" size="sm" onClick={() => changeLines(lines.filter(({ id }) => id !== line.id))}>Remove line</Button>
          </div>
        </fieldset>
      })}
      <Button variant="secondary" disabled={busy || lines.length >= 30} onClick={() => changeLines([...lines, blankLine(makeId())])}>Add price line</Button>
    </div>
    <BaselinePicker selected={baseline} onChange={setBaseline} />
    <div className="flex flex-wrap gap-2">
      <Button disabled={busy || !dirty || !valid} onClick={() => saveQuote(false)}>Save and recalculate quote</Button>
      <Button variant="secondary" disabled={busy || !valid || (!dirty && (output.ready || review.findings.length > 0))} onClick={() => saveQuote(true)}>Ready to send</Button>
      <Button variant="secondary" onClick={() => setPreview(!preview)}>{preview ? 'Hide quote preview' : 'Preview quote'}</Button>
    </div>
    {preview && <section className="quote-print bg-elevated border border-subtle p-4 space-y-3">
      <div className="no-print flex flex-wrap gap-2 items-center">
        <Button variant="secondary" onClick={() => window.print()}>Print quote</Button>
        <Button variant="secondary" onClick={copy}>Copy quote</Button>
        {copyStatus && <span role="status" className="text-sm">{copyStatus}</span>}
      </div>
      <pre className="review-document text-sm">{document}</pre>
    </section>}
  </section>
}

const blankDelivery = (id) => ({
  id, item: '', ordered: null, received: null, damaged: null, orderUnit: '',
  receivingUnit: '', orderPack: null, receivedPack: null, baseUnit: '',
})
const countFields = { ordered: 'Ordered count', received: 'Received count', damaged: 'Damaged within received' }
export function DeliveryEditor({ review, busy, apply, makeId }) {
  const [rows, setRows] = useState(review?.typedInputs?.rows || [])
  const [confirmed, setConfirmed] = useState(false)
  const reset = (rows) => { setRows(rows); setConfirmed(false) }
  const valid = rows.every(({ item, ordered, received, damaged, orderPack, receivedPack }) => item.trim() &&
    [ordered, received, damaged].every((value) => value === null || (Number.isInteger(value) && value >= 0 && value <= 999999999999)) &&
    [orderPack, receivedPack].every((value) => value === null || (Number.isInteger(value) && value >= 1 && value <= 1000)))
  const enterNumber = (update, key) => (event) => update({ [key]: event.target.value === '' ? null : Number(event.target.value) })
  return <section className="panel space-y-4 p-4 sm:p-6">
    <h2 className="section-title">Match delivery lines</h2>
    {review?.output?.rows?.length > 0 && (
      <ul aria-label="Delivery reconciliation" className="panel panel-muted divide-y divide-subtle">
        {review.output.rows.map(({ id, item, unit, shortage, excess, damaged, undamaged }, index) => (
          <li key={id || index} className="px-4 py-3">
            <p className="font-semibold wrap-anywhere">{item}</p>
            {shortage == null ? <Badge color="amber" className="mt-1.5">Awaiting confirmed counts or units</Badge>
              : <p className="mt-1.5 text-sm text-ink-muted wrap-anywhere">
                <strong className={shortage ? 'text-[var(--status-warning)]' : undefined}>{shortage} short</strong>{' · '}
                <strong className={excess ? 'text-ink-primary' : undefined}>{excess} excess</strong>{' · '}
                <strong className={damaged ? 'text-[var(--status-warning)]' : undefined}>{damaged ?? 'Unknown'} damaged</strong>{' · '}
                <strong className="text-ink-primary">{undamaged ?? 'Unknown'} undamaged</strong> ({unit})
              </p>}
          </li>
        ))}
      </ul>
    )}
    {rows.map((row, index) => {
      const update = (patch) => reset(rows.map((entry) => entry.id === row.id ? { ...row, ...patch } : entry))
      return <fieldset key={row.id} disabled={busy} className="border border-subtle rounded-sm p-3">
        <legend className="px-1 text-sm">Delivery line {index + 1}</legend>
        <div className="review-fields">
          <Field label="Matched item" value={row.item} onChange={value(update, 'item')} />
          <Field label="Ordered unit" value={row.orderUnit} onChange={value(update, 'orderUnit')} />
          <Field label="Receiving unit" value={row.receivingUnit} onChange={value(update, 'receivingUnit')} />
          {Object.entries(countFields).map(([key, label]) => <Field key={key} label={label} type="number" min={0} value={row[key] ?? ''} onChange={enterNumber(update, key)} />)}
        </div>
        <details className="mt-3">
          <summary className="text-sm cursor-pointer">Pack conversion</summary>
          <div className="review-fields mt-2">
            <Field label="Shared counting unit" value={row.baseUnit} onChange={value(update, 'baseUnit')} />
            <Field label="Pieces per ordered pack" type="number" min={1} value={row.orderPack ?? ''} onChange={enterNumber(update, 'orderPack')} />
            <Field label="Pieces per received pack" type="number" min={1} value={row.receivedPack ?? ''} onChange={enterNumber(update, 'receivedPack')} />
          </div>
        </details>
        <Button className="mt-2" variant="ghost" size="sm" onClick={() => reset(rows.filter(({ id }) => id !== row.id))}>Remove delivery line</Button>
      </fieldset>
    })}
    <Button variant="secondary" disabled={busy || rows.length >= 30} onClick={() => reset([...rows, blankDelivery(makeId())])}>Add matched line</Button>
    {rows.length > 0 && <div className="space-y-2">
      <label className="block text-sm"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> Confirm the matches, counts and units</label>
      <Button disabled={busy || !valid} onClick={() => apply({ delivery: { rows }, confirmed })}>{confirmed ? 'Reconcile delivery' : 'Save rows for review'}</Button>
    </div>}
  </section>
}

export function OutputEditor({ review, busy, save }) {
  const keys = review.workflowId === 'supplier-delivery' ? { report: 'Discrepancy report', supplierMessage: 'Supplier message' }
    : { activity: 'Reteaching activity', followUpQuestion: 'Check for understanding' }
  const [edits, setEdits] = useState({})
  const output = review.output || review.details || {}
  return <section className="panel space-y-3 p-4 sm:p-6">
    <h2 className="section-title">{review.workflowId === 'supplier-delivery' ? 'Delivery reports' : 'Lesson plan'}</h2>
    {output.objective && <p className="text-sm"><strong>Lesson objective</strong> · {output.objective}</p>}
    {Object.entries(keys).map(([key, label]) => <TextField key={key} label={label} maxLength={16000}
      value={edits[key] ?? review.edits?.[key] ?? (key === 'supplierMessage' && review.draftEdited ? review.draft : output[key]) ?? ''}
      onChange={(event) => setEdits({ ...edits, [key]: event.target.value })} />)}
    <Button variant="secondary" disabled={busy || !Object.keys(edits).length} onClick={() => save({ edits })}>Save output edits</Button>
  </section>
}

export function InterviewCase({ review, descriptor, busy, save, start }) {
  const [actor, setActor] = useState('')
  const scenario = review?.output?.case || descriptor
  const link = review?.output?.link
  const history = review?.output?.history || []
  if (!scenario) return <p role="alert">The saved review has no case material.</p>
  return <section className="space-y-4">
    <h2 className="section-title">{scenario.title}</h2>
    <div className="grid sm:grid-cols-2 gap-px border border-subtle bg-surface">
      {scenario.accounts.map(({ sourceId, speaker, reference, interviewedAt, eventTime, text }) => <article key={sourceId} className="bg-elevated p-4 space-y-2 min-w-0">
        <p className="text-sm text-ink-muted">{reference}</p>
        <h3 className="font-editorial text-2xl">{speaker}</h3>
        <blockquote className="text-sm">“{text}”</blockquote>
        <dl className="border-t border-subtle pt-2 text-sm space-y-1">
          <dt className="font-medium">Interview time</dt><dd><time dateTime={interviewedAt}>{interviewedAt.slice(0, 16).replace('T', ' ')} IST</time></dd>
          <dt className="font-medium">Claimed event time</dt><dd>{eventTime}</dd>
        </dl>
      </article>)}
    </div>
    {!review && <Button disabled={busy} onClick={() => start(scenario.id)}>Start fictional review</Button>}
    {link && <>
      <h3 className="font-semibold">Possible departure and call connection</h3>
      <p className="text-sm">{link.question}</p>
      <p className="flex items-center gap-2 text-sm">Current decision <Badge dot color={link.decision === 'confirmed' ? 'emerald' : link.decision === 'rejected' ? 'rose' : 'amber'} className="capitalize">{link.decision}</Badge></p>
      <div className="max-w-sm"><Field label="Reviewer name (optional)" value={actor} maxLength={80} onChange={(event) => setActor(event.target.value)} /></div>
      <div className="flex flex-wrap gap-2">
        {Object.entries({ confirmed: 'Confirm link', rejected: 'Reject link', open: 'Leave open' }).map(([decision, label]) =>
          <Button key={decision} variant="secondary" disabled={busy} onClick={() => save({ interview: { decision, ...(actor.trim() ? { actor } : {}) } })}>{label}</Button>)}
      </div>
      {history.length > 0 && <div className="border-t border-subtle pt-3">
        <h3 className="font-semibold">Fictional case decision history</h3>
        <ol className="space-y-1 mt-2 text-sm">
          {history.map(({ prior, decision, actor, at }, index) => <li key={`${at}-${index}`}>
            {actor} · {prior} → {decision} · <time dateTime={at}>{new Date(at).toLocaleString()}</time>
          </li>)}
        </ol>
      </div>}
    </>}
  </section>
}
