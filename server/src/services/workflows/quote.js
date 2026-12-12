import { createHash } from 'node:crypto';
import { z } from 'zod';
import { finding } from './review-contract.js';
import { reasonAboutReview } from './reasoning-review.js';
import { reviewBathroom } from './bathroom-review.js';
import { decimal, lineSchema, fields, quoteFields } from './specialist-inputs.js';

export const quoteOutput = z.object({
  mode: z.enum(['prepare', 'check']), fields: z.object(fields),
  lines: z.array(lineSchema.extend({ amountMinor: z.string().nullable() })),
  totals: z.array(z.object({ currency: lineSchema.shape.currency, period: z.string(), amountMinor: z.string(), lineIds: z.array(z.string()) })),
  ready: z.boolean(), project: z.object({ projectId: z.string(), versionId: z.string(), name: z.string(), version: z.number() }).nullable(),
});

const currency = { '₹': 'INR', '$': 'USD', '€': 'EUR', '£': 'GBP' };
const numberWords = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10' };
const numericText = '[\\d,]+(?:\\.\\d+)?';
const amountPattern = new RegExp(`(₹|\\$|€|£|INR\\s*|USD\\s*|EUR\\s*|GBP\\s*|CAD\\s*|AUD\\s*|JPY\\s*)(${numericText})`, 'gi');
const unitPattern = new RegExp(`(?<![\\w.,])([−-]?${numericText}|\\b(?:one|two|three|four|five|six|seven|eight|nine|ten))\\s+(?:maintenance\\s+)?(visits?|hours?|units?|concepts?|sessions?)\\b`, 'i');
const recheck = ['deliverables', 'responsibilities', 'exclusions', 'schedule', 'payment', 'taxes', 'acceptance'];
const labels = { client: 'Client or project', deliverables: 'Deliverables', responsibilities: 'Responsibilities and inclusions',
  exclusions: 'Exclusions', schedule: 'Schedule', payment: 'Payment terms', taxes: 'Taxes and fees', acceptance: 'Acceptance' };
const priceFindingId = (line) => `price-${createHash('sha256').update(line.id).digest('hex').slice(0, 16)}`;
const sentence = (text) => text.split(/\n|(?<=[.!?])\s+/u).map((part) => part.trim()).filter(Boolean);

function parseDecimal(value) {
  const grouping = /^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d+)?$/;
  if (!grouping.test(value)) return null;
  const normalized = value.replaceAll(',', '');
  return decimal.safeParse(normalized).success ? normalized : null;
}

function pricingLines(sources) {
  return sources.flatMap((source) => sentence(source.text).flatMap((text) => {
    const [amount, extraAmount] = text.matchAll(amountPattern);
    if (!amount) return [];
    const rate = parseDecimal(amount[2]);
    if (rate === null) return [];
    const hourly = /(?:per\s+(?:consulting\s+)?hour|\/\s*(?:hour|hr)|hourly)/i.test(text);
    const recurring = text.match(/(?:per\s+|\/\s*)(week|month|quarter|year)\b|\b(weekly|monthly|quarterly|yearly|annually)\b/i);
    const unit = text.match(unitPattern);
    const basis = hourly ? 'hourly' : recurring ? 'recurring' : unit && /\b(?:each|per)\b/i.test(text) ? 'unit' : 'fixed';
    const count = unit && parseDecimal(numberWords[unit[1].toLowerCase()] || unit[1]);
    const quantity = basis === 'unit' || (basis === 'hourly' && /^hour/i.test(unit?.[2] || '')) ? count : null;
    const period = recurring ? (recurring[1] || { weekly: 'week', monthly: 'month', quarterly: 'quarter', yearly: 'year', annually: 'year' }[recurring[2].toLowerCase()]).toLowerCase() : '';
    if (/\b(?:tax|gst|deposit|advance|balance|paid|budget|estimate|quoted|or|from|up to|subtotal|total|saving|discount)\b/i.test(text) ||
      extraAmount || (!hourly && !recurring && /\b(?:each|per)\b/i.test(text) && !unit) ||
      /(?:[−-]\s*)$/.test(text.slice(0, amount.index))) return [];
    return [{
      description: text.slice(0, 400), currency: currency[amount[1]] || amount[1].trim().toUpperCase(),
      basis, quantity, unit: unit?.[2] || (hourly ? 'hours' : ''), rate, period, confirmed: true, assumptions: '',
      evidence: [{ sourceId: source.sourceId, quote: text }],
    }];
  })).slice(0, 30).map((line, index) => ({ ...line, id: `line-${index + 1}` }));
}

function fraction(value) {
  const [whole, decimal = ''] = value.split('.');
  return [BigInt(whole + decimal), 10n ** BigInt(decimal.length)];
}
const digits = (currency) => currency === 'JPY' ? 0 : 2;
function formatAmount(amountMinor, currency) {
  const scale = 10n ** BigInt(digits(currency));
  const amount = BigInt(amountMinor);
  return `${{ INR: '₹', USD: 'US$', EUR: '€', GBP: '£', CAD: 'CA$', AUD: 'A$', JPY: 'JP¥' }[currency]}${(amount / scale).toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US')}${amount % scale ? '.' + String(amount % scale).padStart(digits(currency), '0') : ''}`;
}
function amountFor(line) {
  if (!line.confirmed || line.rate === null || (line.basis === 'recurring' && !line.period)) return null;
  const quantity = line.basis === 'fixed' ? '1' : line.quantity ?? (line.basis === 'recurring' ? '1' : null);
  if (quantity === null || (line.basis === 'unit' && !line.unit.trim())) return null;
  const [rate, precision] = fraction(line.rate);
  const [units, unitPrecision] = fraction(quantity);
  const denominator = precision * unitPrecision;
  return ((rate * units * (10n ** BigInt(digits(line.currency))) * 2n + denominator) / (denominator * 2n)).toString();
}

export async function reviewQuote(context) {
  const { sources, references, input, answers, typedInputs = {}, projectBaseline, previousOutput, previous, sourceChanged } = context;
  const suppliedQuotes = references.filter(({ type }) => type === 'quote');
  const quote = suppliedQuotes[0];
  const mode = typedInputs.mode || (quote ? 'check' : 'prepare');
  const needed = [];
  if (mode === 'check' && suppliedQuotes.length > 1) needed.push('Keep the one quote draft you want to check in this review.');
  if (mode === 'check' && !quote) needed.push('Paste the existing quote to check its wording and prices.');
  if (!input && !quote && !typedInputs.lines?.length) needed.push('Describe the client conversation or enter quote lines.');
  if (needed.length) return { needed };
  const primary = mode === 'check' ? [quote] : sources.filter(({ kind, findingId }) => kind === 'input' || (kind === 'follow-up' && !findingId));
  const supplied = primary.map(({ text }) => text).join('\n');
  const text = [input, quote?.text].filter(Boolean).join('\n');
  const detail = quoteOutput.shape.fields.parse({
    deliverables: supplied.slice(0, 4000),
    responsibilities: sentence(text).filter((part) => /\b(?:supplies|provides|responsible|travel (?:is )?included)\b/i.test(part)).join('\n').slice(0, 3900),
    ...Object.fromEntries([
      ['exclusions', /\b(?:excluded|not included|exclusions?)\b/i],
      ['schedule', /\b(?:schedule|completion|turnaround|deadline|deliver(?:y|s)? by)\b/i],
      ['payment', /\b(?:payment terms|deposit|invoice due|paid on)\b/i],
      ['taxes', /\b(?:taxes?|gst|vat)\b/i],
      ['acceptance', /\b(?:acceptance criteria|sign.off|required approval)\b/i],
    ].map(([key, pattern]) => [key, sentence(supplied).filter((part) => pattern.test(part)).join('\n').slice(0, 4000)])),
    ...typedInputs.fields,
  });
  if (answers.travel) detail.responsibilities = [detail.responsibilities, /\btravel\b/i.test(answers.travel) ? answers.travel : `Travel: ${answers.travel}`].filter(Boolean).join('\n').slice(0, 4000);
  const suppliedLines = typedInputs.lines ?? pricingLines(primary);
  const byId = new Map(sources.map((source) => [source.sourceId, source]));
  const lines = suppliedLines.map((line) => {
    const evidence = line.evidence.filter(({ sourceId, quote }) => byId.get(sourceId)?.text.includes(quote));
    const confirmed = line.confirmed && evidence.length === line.evidence.length;
    const id = priceFindingId(line);
    const hourlyAnswer = line.basis === 'hourly' && confirmed && line.quantity === null && answers[id];
    const hours = hourlyAnswer && /^([\d.]+|one|two|three|four|five|six|seven|eight|nine|ten)\s+hours?\.?$/i.exec(hourlyAnswer.trim())?.[1];
    const confirmedHours = hours ? numberWords[hours.toLowerCase()] || hours : null;
    const quantity = decimal.safeParse(confirmedHours).success ? confirmedHours : line.quantity;
    if (quantity !== line.quantity) {
      const answer = sources.findLast(({ findingId, text }) => findingId === id && text === hourlyAnswer);
      if (answer) evidence.push({ sourceId: answer.sourceId, quote: answer.text });
    }
    const checked = { ...line, quantity, evidence, confirmed };
    return { ...checked, amountMinor: amountFor(checked) };
  });
  const totals = new Map();
  const findings = [];
  for (const line of lines) {
    if (line.amountMinor === null) {
      findings.push(finding(priceFindingId(line), 'missing', line.description.slice(0, 240),
        'The quote line has an unconfirmed or missing rate, quantity, hours or billing period.',
        line.basis === 'hourly' ? 'How many hours should be quoted? Effort remains to be agreed.' : 'Confirm the rate, quantity and billing basis for this line.', line.evidence));
      continue;
    }
    const period = line.basis === 'recurring' ? line.period : '';
    const key = JSON.stringify([line.currency, period]);
    const subtotal = totals.get(key) || { currency: line.currency, period, amountMinor: '0', lineIds: [] };
    subtotal.amountMinor = (BigInt(subtotal.amountMinor) + BigInt(line.amountMinor)).toString();
    subtotal.lineIds.push(line.id);
    totals.set(key, subtotal);
  }
  if (!lines.length) findings.push(finding('pricing', 'missing', 'Pricing', 'No confirmed price lines were found in the supplied quote material.', 'Which deliverables have an agreed rate and billing basis?'));
  const travelSource = sources.find(({ text, kind }) => ['input', 'quote'].includes(kind) && /\b(?:travel|maintenance|visits?)\b/i.test(text));
  const travel = answers.travel || sentence(text).find((part) => /\btravel\b/i.test(part)) || '';
  const extra = /\b(?:extra|additional|separate|excluded|not included)\b/i.test(travel);
  const pricedTravel = lines.some(({ description, amountMinor }) => /^travel\b/i.test(description) && amountMinor !== null);
  if (travelSource && ((!/\binclud(?:ed|es)\b/i.test(travel) && !pricedTravel) || (extra && !pricedTravel)))
    findings.push(finding('travel', 'ambiguous', 'Travel', 'The supplied quote material does not settle the travel charge.',
      'Is travel included in the subtotal or charged separately? If extra, confirm the rate.', [{ sourceId: travelSource.sourceId, quote: travelSource.text.slice(0, 500).trim() }]));
  const openCharges = primary.flatMap((source) => sentence(source.text)
    .filter((part) => /\b(?:unpriced|price to be agreed|charged separately|price pending)\b/i.test(part) && !/\btravel\b/i.test(part))
    .map((quote) => ({ sourceId: source.sourceId, quote })));
  for (const [index, evidence] of openCharges.slice(0, 10).entries()) {
    const id = `open-charge-${index}`;
    if (!answers[id] && !lines.some(({ description, amountMinor }) => description === evidence.quote && amountMinor !== null)) {
      findings.push(finding(id, 'missing', 'Unpriced work', 'The source identifies a charge without an agreed price.',
        'Add a priced line for the charge or record explicitly that it is excluded.', [evidence]));
    }
    if (answers[id]) detail.exclusions = [detail.exclusions, answers[id]].filter(Boolean).join('\n').slice(0, 4000);
  }
  const design = primary.find(({ text }) => /\b(?:\d+|three)\s+design concepts?\b/i.test(text));
  if (design && !answers.revisions && !/\brevision rounds?\b/i.test(text)) findings.push(finding('revisions', 'missing', 'Revision rounds',
    'The number of design concepts is stated in the supplied material. Revision rounds are unspecified.',
    'How many revision rounds are included, and what counts as an extra revision?', [{ sourceId: design.sourceId, quote: design.text.slice(0, 500).trim() }]));
  for (const field of recheck) {
    if (answers[field] && !detail[field]) detail[field] = answers[field].slice(0, 4000);
    if (!detail[field]) findings.push(finding(field, 'missing', labels[field],
      'This field is still blank in the draft prepared from the supplied material.', `What should the quote say about ${labels[field].toLowerCase()}?`));
  }
  if (answers.revisions) detail.deliverables = [detail.deliverables, `Revision rounds: ${answers.revisions}`].filter(Boolean).join('\n').slice(0, 4000);
  const specialty = [
    ['software', /\b(?:software|website|mobile app)\b/i, 'Who supplies deployment access and handles support after handoff?', /\b(?:deploy\w*|hosting|handoff)\b/i],
    ['installation', /\binstall\w*\b/i, 'Who provides site access, materials and preparation?', /\b(?:site access|site preparation|materials)\b/i],
    ['consulting', /\bconsult\w*\b/i, 'What deliverable or review ends the engagement?', /\b(?:handoff|final report|review meeting)\b/i],
  ];
  for (const [id, pattern, next, covered] of specialty) {
    if (pattern.test(text) && !covered.test(text) && !answers[id]) findings.push(finding(id, 'missing', `${id[0].toUpperCase()}${id.slice(1)} handoff`, 'The supplied account does not establish the handoff terms.', next));
    if (answers[id]) detail.responsibilities = [detail.responsibilities, answers[id]].filter(Boolean).join('\n').slice(0, 4000);
  }
  if (/\b(?:bathrooms?|retile)\b/i.test(input)) findings.push(...reviewBathroom(context).findings.filter(({ id }) => !['price', 'schedule', 'exclusions'].includes(id)));
  if (projectBaseline && !answers.baseline) {
    findings.push(finding('baseline', 'unverified', 'Approved baseline comparison',
      `The quote is linked to approved scope v${projectBaseline.project.version} for ${projectBaseline.project.name}.`,
      'Review the quote alongside the approved version and record any work requiring a change request.',
      [{ sourceId: 'project-baseline', quote: projectBaseline.source.text.slice(0, 700) }]));
  }
  if (answers.baseline) detail.acceptance = [detail.acceptance, answers.baseline].filter(Boolean).join('\n').slice(0, 4000);
  const checks = ['Quote coverage', 'Commercial ambiguity', 'Scope comparison'];
  const model = primary.length && await reasonAboutReview(context,
    'Check the supplied conversation, existing quote, and any selected approved scope for commercial ambiguity or conflicting coverage. In prepare mode do not claim to have compared a quote unless a quote source exists. Do not calculate prices or invent commercial terms. Return no findings for resolved answers.', checks, { skip: !sourceChanged && Boolean(previousOutput) });
  if (model) findings.push(...model.findings.map((entry) => ({ ...entry, id: `review-${entry.id}`.slice(0, 80) })).filter(({ id }) => !answers[id]));
  else if (!sourceChanged) findings.push(...(previous?.findings || []).filter(({ id }) => id.startsWith('review-') && !answers[id]));
  const output = quoteOutput.parse({ mode, fields: detail, lines, totals: [...totals.values()],
    ready: Boolean(typedInputs.ready && !findings.length), project: projectBaseline?.project || null });
  if (typedInputs.ready && !output.ready) {
    throw Object.assign(new Error('Resolve the open quote questions and charges before marking this quote ready.'), { status: 400, code: 'QUOTE_NOT_READY' });
  }
  const execution = model?.execution || (!sourceChanged ? previous?.execution : undefined);
  const lineNumbers = new Map(lines.map((line, index) => [line.id, index + 1]));
  return { findings: findings.slice(0, 50), output, execution, draft: [
    'Spot the Gap · ' + (output.ready ? 'Quote ready to send' : 'Quote draft'),
    ...quoteFields.filter((key) => detail[key]).map((key) => `${labels[key]}\n${detail[key]}`),
    'Price lines', ...lines.map((line, index) => {
      const rate = line.rate === null ? 'rate open' : `${line.currency} ${line.rate}`;
      const basis = line.basis === 'fixed' ? 'fixed fee'
        : line.basis === 'hourly' ? `${rate}/hour × ${line.quantity ?? 'effort to be agreed'}${line.quantity ? ' hours' : ''}`
        : line.basis === 'unit' ? `${rate} × ${line.quantity ?? 'quantity open'} ${line.unit}`
        : `${rate} per ${line.period || 'period to be agreed'}${line.quantity ? ' × ' + line.quantity : ''}`;
      const amount = line.amountMinor === null ? 'Open' : formatAmount(line.amountMinor, line.currency);
      return `${index + 1}. ${line.description}\n${basis} · ${amount}${line.assumptions ? '\nAssumptions: ' + line.assumptions : ''}`;
    }),
    ...output.totals.map(({ currency, period, amountMinor, lineIds }) => `${period ? 'Recurring subtotal per ' + period : 'One-time subtotal'} · ${formatAmount(amountMinor, currency)} (lines ${lineIds.map((id) => lineNumbers.get(id)).join(', ')})`),
    ...(findings.length ? ['Open questions', ...findings.map(({ nextAction }) => '- ' + nextAction)] : []),
  ].join('\n\n') };
}
