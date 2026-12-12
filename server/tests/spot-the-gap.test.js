import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = mkdtempSync(join(tmpdir(), 'spot-the-gap-'));
Object.assign(process.env, { DB_PATH: join(directory, 'reviews.db'), UPLOAD_DIR: join(directory, 'uploads'), DEMO_MODE: 'auto', RATE_LIMIT_MAX: '0' });
const { createApp } = await import('../src/index.js');
const { closeDatabase, getDb } = await import('../src/db/schema.js');
const server = createApp().listen(0, '127.0.0.1');
await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject));
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDatabase();
  rmSync(directory, { recursive: true, force: true });
});
const base = `http://127.0.0.1:${server.address().port}/api/find-missing`;
const reference = (type, text) => ({ id: type, type, text });
const next = (review, requestId = randomUUID()) => ({ reviewId: review.reviewId, revision: review.revision, requestId });
async function post(body, status = 200) {
  const res = await fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json();
  assert.equal(res.status, status, JSON.stringify(data));
  return data.review || data.error;
}
async function reopen(review) {
  const res = await fetch(`${base}/reviews/${review.reviewId}`);
  assert.equal(res.status, 200);
  return (await res.json()).review;
}
const quote = (input, additional = {}) => post({ input, selectedUseCaseId: 'project-quote', ...additional });

test('quote pricing, included and extra travel, editing and readiness through Express', async () => {
  const first = await quote('Two maintenance visits at ₹4,500 each. Client supplies parts.');
  assert.equal(first.output.totals[0].amountMinor, '900000');
  assert.match(first.draft, /₹9,000/);
  assert.match(first.output.fields.responsibilities, /Client supplies parts/);
  const extra = await post({ ...next(first), followUpTo: 'travel', input: 'Travel is extra and unpriced.' });
  assert.equal(extra.output.totals[0].amountMinor, '900000');
  assert.ok(extra.findings.some(({ id }) => id === 'travel'));
  const included = await post({ ...next(extra), followUpTo: 'travel', input: 'Travel is included.' });
  assert.match(included.draft, /Travel is included/);
  assert.equal(included.output.totals[0].amountMinor, '900000');
  assert.ok(!included.findings.some(({ id }) => id === 'travel'));
  const draft = await post({ ...next(included), draft: 'Edited maintenance quote' });
  const corrected = await post({ ...next(draft), sourceCorrection: 'Three maintenance visits at ₹4,500 each. Client supplies parts.' });
  assert.equal(corrected.output.totals[0].amountMinor, '1350000');
  assert.equal(corrected.originalInput, first.input);
  assert.equal(corrected.draft, 'Edited maintenance quote');
  assert.equal(corrected.editsNeedReview, true);
  assert.equal(corrected.decisions.at(-1).state, 'needs-reconfirmation');
  assert.equal((await reopen(corrected)).draft, 'Edited maintenance quote');

  const design = await quote('Please prepare a quote for three design concepts. Fixed fee ₹18,000.');
  assert.ok(design.findings.some(({ id }) => id === 'revisions'));
  const hourly = await quote('Consulting at ₹2,000 per hour. Support at ₹4,000 per month.');
  assert.equal(hourly.output.lines[0].amountMinor, null);
  assert.match(hourly.draft, /effort to be agreed/);
  assert.equal(hourly.output.totals[0].period, 'month');
  const hours = await post({ ...next(hourly), followUpTo: hourly.findings.find(({ id }) => id.startsWith('price-')).id, input: '3 hours' });
  assert.equal(hours.output.lines[0].amountMinor, '600000');
  assert.equal(hours.output.totals.length, 2);
  const checked = await quote('', { references: [reference('quote', 'Installation fixed fee ₹25,000.')] });
  assert.equal(checked.output.mode, 'check');
  assert.equal(checked.output.totals[0].amountMinor, '2500000');
  const standard = { responsibilities: 'Provider delivers.', exclusions: 'Printing excluded.', schedule: 'One week.', payment: 'On delivery.', taxes: 'Included.', acceptance: 'Written acceptance.' };
  const complete = await post({ ...next(design), input: 'Two rounds included.', followUpTo: 'revisions' });
  const draftTerms = await post({ ...next(complete), quote: { fields: standard } });
  assert.deepEqual(draftTerms.findings, []);
  const terms = await post({ ...next(draftTerms), quote: { ready: true } });
  assert.equal(terms.output.ready, true);
  assert.equal((await reopen(terms)).output.ready, true);
});

test('delivery confirmation, pack conversion, open counts and saved editable documents', async () => {
  const line = { id: 'tiles', item: 'Matte tiles', ordered: 24, received: 20, damaged: 2, orderUnit: 'box', receivingUnit: 'box' };
  const initial = await post({ selectedUseCaseId: 'supplier-delivery', delivery: { rows: [line] } });
  assert.equal(initial.output.rows[0].shortage, undefined);
  const result = await post({ ...next(initial), delivery: { rows: [line] }, confirmed: true });
  const { shortage, excess, damaged, undamaged } = result.output.rows[0];
  assert.deepEqual({ shortage, excess, damaged, undamaged }, { shortage: 4, excess: 0, damaged: 2, undamaged: 18 });
  const edited = await post({ ...next(result), edits: { report: 'Warehouse report', supplierMessage: 'Please replace the two damaged boxes.' } });
  assert.equal((await reopen(edited)).edits.report, 'Warehouse report');
  const ambiguous = await post({ ...next(edited), delivery: { rows: [{ ...line, receivingUnit: 'piece' }] }, confirmed: true });
  assert.equal(ambiguous.output.rows[0].shortage, undefined);
  assert.equal(ambiguous.findings[0].status, 'ambiguous');
  const converted = await post({ ...next(ambiguous), delivery: { rows: [{ ...line, ordered: 2, received: 25, damaged: null, receivingUnit: 'piece', orderPack: 12, receivedPack: 1, baseUnit: 'piece' }] }, confirmed: true });
  assert.equal(converted.output.rows[0].excess, 1);
  assert.equal(converted.output.rows[0].undamaged, null);
});

test('quote calculations preserve decimal quantities and leave unsupported precision open', async () => {
  const fractional = await quote('Consulting for 1.5 hours at ₹2,000 per hour.');
  assert.equal(fractional.output.lines[0].quantity, '1.5');
  assert.equal(fractional.output.totals[0].amountMinor, '300000');

  const unsupported = await quote('Consulting at ₹2,000.12345 per hour.');
  assert.deepEqual(unsupported.output.totals, []);
  assert.deepEqual(unsupported.output.lines, []);
  assert.ok(unsupported.findings.length);
});

test('delivery handles the maximum typed rows and flags oversized pasted fields', async () => {
  const rows = Array.from({ length: 30 }, (_, index) => ({
    id: `item-${index}`, item: `Item ${index}`, ordered: 24, received: 20,
    damaged: null, orderUnit: 'box', receivingUnit: 'box',
  }));
  const typed = await post({ selectedUseCaseId: 'supplier-delivery', delivery: { rows }, confirmed: true });
  assert.equal(typed.output.rows.length, 30);
  assert.equal(typed.findings.length, 60);
  assert.equal((await reopen(typed)).findings.length, 60);

  const longItem = 'Extended item description '.repeat(10).trim();
  const pasted = await post({ selectedUseCaseId: 'supplier-delivery', confirmed: true, references: [
    reference('order', `${longItem} | 24 | box`), reference('received', `${longItem} | 20 | box | 0`),
  ] });
  assert.deepEqual(pasted.output.rows, []);
  assert.equal(pasted.findings.length, 2);
  assert.ok(pasted.findings.every(({ status }) => status === 'unverified'));
});

test('lesson evidence, editable activity and check, and continuing general review', async () => {
  const observation = '1/8 is larger than 1/6 because 8 is bigger.';
  const lesson = await post({ selectedUseCaseId: 'lesson-learning-gap', references: [reference('objective', 'Compare unit fractions'), reference('observations', observation)] });
  assert.equal(lesson.findings[0].evidence[0].quote, observation);
  assert.match(lesson.findings[0].checked, /whole-number ordering or different-sized wholes/);
  assert.match(lesson.output.activity, /two equal strips/);
  const edited = await post({ ...next(lesson), edits: { activity: 'Use equal paper strips.', followUpQuestion: 'Which piece is bigger?' } });
  assert.deepEqual((await reopen(edited)).edits, edited.edits);
  const first = await post({ input: 'Review my hiking packing list.' });
  assert.equal(first.workflowId, 'general');
  const general = await post({ ...next(first), selectedUseCaseId: 'general', references: [reference('standard', 'Two-day trip with rain')] });
  assert.equal(general.output.standard, 'Two-day trip with rain');
  assert.equal(general.input, first.input);
  const switched = await post({ ...next(general), selectedUseCaseId: 'project-quote' });
  assert.deepEqual(switched.references, general.references);
  assert.equal(switched.input, first.input);
  assert.equal(switched.routeHistory.length, 3);
});

test('fictional review records confirm, reject and leave-open history exactly once', async () => {
  const original = await post({ selectedUseCaseId: 'interview-accounts', interview: { caseId: 'studio-lockup' } });
  assert.equal(original.output.link.decision, 'open');
  assert.match(original.output.case.title, /Fictional/);
  assert.match(original.output.case.accounts[0].text, /around eight/);
  assert.match(original.output.case.accounts[1].text, /just after eight/);
  let review = original;
  for (const decision of ['confirmed', 'rejected', 'open']) {
    const request = { ...next(review), interview: { decision, actor: 'Case reviewer' } };
    review = await post(request);
    assert.equal((await post(request)).revision, review.revision);
    await post({ ...request, interview: { decision: 'confirmed', actor: 'Someone else' } }, 409);
  }
  assert.deepEqual((await reopen(review)).output.history.map(({ prior, decision }) => [prior, decision]),
    [['open', 'confirmed'], ['confirmed', 'rejected'], ['rejected', 'open']]);
  assert.equal((await post({ ...next(original), interview: { decision: 'rejected' } }, 409)).code, 'REVISION_CONFLICT');
  await post({ selectedUseCaseId: 'interview-accounts', input: 'A real account', interview: { caseId: 'studio-lockup' } }, 400);
});

test('new reviews use the same checks across professions and preserve the source language', async () => {
  const { workflows } = await (await fetch(`${base}/workflows`)).json();
  assert.deepEqual(workflows.map(({ id }) => id), ['general']);
  const accounts = [
    ['The contractor will review the renovation quote.', 'en-IN'],
    ['The freelancer will share the design.', 'en-IN'],
    ['The developer will deploy the software.', 'en-IN'],
    ['The officer will record the interview.', 'en-IN'],
    ['Invoice में 24 boxes हैं.', 'hi-IN'],
    ['ಸರಬರಾಜು ನಲ್ಲಿ 20 boxes received.', 'kn-IN'],
  ];
  let expected;
  for (const [account, language] of accounts) {
    for (const selectedUseCaseId of [undefined, 'auto', 'general']) {
      const input = `${account}\nOwner: TBD\nDeadline: Friday`;
      const review = await post({ input, language, selectedUseCaseId, references: [reference('other', 'Deadline: Monday')] });
      assert.equal(review.workflowId, 'general');
      assert.equal(review.outcome, 'review-ready');
      assert.equal(review.language, language);
      assert.equal(review.input, input);
      assert.equal(review.options, undefined);
      assert.equal(review.mismatch, undefined);
      assert.deepEqual(review.findings.map(({ status }) => status), ['missing', 'conflicting']);
      expected ??= review.findings;
      assert.deepEqual(review.findings, expected);
    }
  }
});

test('shared review saves answers, reopens changed evidence and retains the original transcript', async () => {
  const originalTranscript = 'We still need to confirm who will approve it.';
  const first = await post({ input: originalTranscript, originalTranscript, demo: true });
  const [finding] = first.findings;
  assert.equal(finding.status, 'ambiguous');
  assert.equal(finding.evidence[0].quote, originalTranscript);
  assert.equal(first.transcriptDemo, true);
  const request = { ...next(first), input: 'Jordan will approve.', followUpTo: finding.id };
  const answered = await post(request);
  assert.deepEqual(answered.findings, []);
  assert.deepEqual((await post(request)).decisions, answered.decisions);
  assert.equal((await reopen(answered)).answers[finding.id], request.input);
  const corrected = await post({ ...next(answered), sourceCorrection: 'We still need to confirm when it will be approved.' });
  assert.equal(corrected.originalTranscript, originalTranscript);
  assert.equal(corrected.decisions[0].state, 'needs-reconfirmation');
  assert.equal(corrected.findings[0].evidence[0].quote, corrected.input);
  assert.equal(corrected.findings[0].evidence[0].sourceRevision, 2);
  assert.equal((await post({ references: [reference('standard', 'Send by Friday')] })).outcome, 'more-input-needed');
  assert.equal((await post({ references: [reference('other', 'Outcome: Share the update')] })).outcome, 'review-ready');
  const checked = await post({ input: 'Deadline: Friday', references: [reference('standard', 'Deadline: Monday\nOwner: Reviewer')] });
  assert.deepEqual(checked.findings.map(({ status }) => status), ['conflicting', 'missing']);
  assert.deepEqual(checked.findings[1].evidence.map(({ sourceId }) => sourceId), ['reference:standard']);
});

test('saved reviews awaiting a routing choice can continue under their original IDs', async () => {
  const id = randomUUID();
  const input = 'Please check the scope.';
  getDb().prepare('INSERT INTO missing_reviews (id, state) VALUES (?, ?)').run(id, JSON.stringify({
    input, outcome: 'clarification-needed', question: 'Which workflow?', options: ['client-brief', 'renovation-scope'],
  }));
  const saved = await reopen({ reviewId: id });
  const continued = await post(next(saved));
  assert.equal(continued.reviewId, id);
  assert.equal(continued.input, input);
  assert.equal(continued.workflowId, 'general');
  assert.equal(continued.outcome, 'review-ready');
});

test('quote links to a selected approved version without creating or changing a baseline', async () => {
  const db = getDb();
  db.prepare('INSERT INTO projects (id, name) VALUES (?, ?)').run('quote-project', 'Studio installation');
  const scope = db.prepare(`INSERT INTO scope_versions
    (id, project_id, version, content, status, approved_at) VALUES (?, ?, ?, ?, ?, ?)`);
  scope.run('approved-v1', 'quote-project', 1, JSON.stringify({ summary: 'Install one shelf.' }), 'approved', '2026-12-01');
  scope.run('draft-v2', 'quote-project', 2, JSON.stringify({ summary: 'Install two shelves.' }), 'draft', null);
  const request = { input: 'Installation fixed fee ₹6,000.', selectedUseCaseId: 'project-quote' };
  const invalid = await post({ ...request, quote: { project: { projectId: 'quote-project', versionId: 'draft-v2' } } }, 400);
  assert.equal(invalid.code, 'INVALID_BASELINE');
  const review = await post({ ...request, quote: { project: { projectId: 'quote-project', versionId: 'approved-v1' } } });
  assert.equal(review.output.project.versionId, 'approved-v1');
  assert.equal(review.findings.find(({ id }) => id === 'baseline').evidence[0].sourceId, 'project-baseline');
  assert.equal((await reopen(review)).output.project.versionId, 'approved-v1');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM scope_versions WHERE project_id = ?').get('quote-project').n, 2);
});
