import { after, test } from 'node:test';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = mkdtempSync(join(tmpdir(), 'bolobrief-find-missing-'));
Object.assign(process.env, {
  DB_PATH: join(directory, 'test.db'), UPLOAD_DIR: join(directory, 'uploads'),
  DEMO_MODE: 'on', GROQ_API_KEY: 'test-key',
});
const { createApp } = await import('../src/index.js');
const { closeDatabase } = await import('../src/db/schema.js');
const { default: config } = await import('../src/utils/config.js');
const { refreshServiceStatus } = await import('../src/services/ai-orchestrator.js');

const server = createApp().listen(0, '127.0.0.1');
await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject));
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDatabase();
  rmSync(directory, { recursive: true, force: true });
});
const base = `http://127.0.0.1:${server.address().port}/api/find-missing`;
const reference = (type, text) => ({ id: type, type, text });
async function post(body, status = 200) {
  const res = await fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const result = await res.json();
  assert.equal(res.status, status, JSON.stringify(result));
  return result.review || result.error;
}
const continuation = ({ reviewId, revision }) => ({ reviewId, revision });

test('explicit and Auto use existing Client Brief and bathroom quote adapters', async () => {
  const pairs = [
    ['client-brief', 'Check a client brief for a clinic booking portal. Reception handles bookings.'],
    ['renovation-quote', 'Retile both bathrooms. Owner buys the tiles. Labour is ₹65,000.'],
  ];
  for (const [workflowId, input] of pairs) {
    const explicit = await post({ input, selectedUseCaseId: workflowId });
    const auto = await post({ input, selectedUseCaseId: 'auto' });
    assert.equal(explicit.outcome, 'review-ready');
    assert.equal(explicit.selection, 'explicit');
    assert.equal(auto.selection, 'auto');
    assert.equal(auto.workflowId, workflowId);
    assert.deepEqual(auto.findings, explicit.findings);
    assert.ok(auto.findings.length);
    for (const finding of auto.findings) {
      assert.ok(finding.checklist || finding.evidence.length);
      for (const { sourceId, quote } of finding.evidence) assert.ok(auto.sources.find((source) => source.sourceId === sourceId).text.includes(quote));
    }
  }
  const missing = await post({ selectedUseCaseId: 'renovation-quote', references: [reference('quote', 'Tile labour only')] });
  assert.equal(missing.outcome, 'more-input-needed');
  const selected = await post({ input: 'Audit the software portal.', selectedUseCaseId: 'renovation-quote' });
  assert.equal(selected.workflowId, 'renovation-quote');
  assert.equal(selected.mismatch.suggestedUseCaseId, 'client-brief');
  const comparison = await post({ input: 'Add another page to the portal.', references: [reference('approved-scope', 'One booking page is included.')] });
  assert.ok(comparison.details.comparison);
  assert.equal(comparison.demo, true);
  let bath = await post({ input: 'Retile both bathrooms.', selectedUseCaseId: 'renovation-quote' });
  const confirmed = {
    surfaces: 'Both bathroom floors', measurements: '24 square feet each',
    removal: 'Old tile removal included', tiles: 'Owner supplies ceramic tiles',
    adhesive: 'Contractor supplies adhesive and grout', debris: 'Contractor handles disposal',
    preparation: 'Waterproofing included', exclusions: 'Plumbing excluded',
    price: '₹65,000 labour, materials excluded', schedule: 'Five days with weekday access',
  };
  for (const [followUpTo, input] of Object.entries(confirmed)) {
    bath = await post({ ...continuation(bath), input, followUpTo });
  }
  assert.deepEqual(bath.findings, []);
  assert.match(bath.draft, /Five days with weekday access/);
});

test('Auto asks one routing question, understands mixed language and offers general review', async () => {
  const ambiguous = await post({ input: 'Can you check the scope before I send it?' });
  assert.equal(ambiguous.outcome, 'clarification-needed');
  assert.deepEqual(ambiguous.options, ['client-brief', 'renovation-scope']);
  assert.equal(ambiguous.question.match(/\?/g).length, 1);
  const mixed = await post({ input: 'Invoice में 24 boxes हैं, मगर मैंने delivery में 20 counted.', language: 'hi-IN' });
  assert.equal(mixed.workflowId, 'supplier-delivery');
  assert.equal(mixed.outcome, 'more-input-needed');
  const outside = await post({ input: 'Review my hiking packing list.' });
  assert.deepEqual(outside.options, ['general']);
  assert.match(outside.limits, /cannot verify external facts/i);
  const general = await post({ ...continuation(outside), selectedUseCaseId: 'general' });
  assert.equal(general.outcome, 'review-ready');
  assert.equal(general.reviewId, outside.reviewId);
});

test('renovation scope checks distinct gaps, saves short answers and supports retries and reopening', async () => {
  const complete = await post({
    input: 'Kitchen renovation. Floor is 20 m². Owner supplies paint and materials. Labour includes preparation and cleanup. Plumbing is excluded. Owner approves and pays for additional work.',
  });
  assert.equal(complete.workflowId, 'renovation-scope');
  assert.deepEqual(complete.findings, []);
  const request = { input: 'Check the kitchen renovation. Paint the walls.', requestId: randomUUID() };
  const [first, retry] = await Promise.all([post(request), post(request)]);
  assert.equal(first.reviewId, retry.reviewId);
  assert.equal(first.revision, retry.revision);
  assert.equal((await post({ ...request, input: 'Different input' }, 409)).code, 'REQUEST_CONFLICT');
  assert.ok(first.findings.some(({ id, status }) => id === 'measurements' && status === 'missing'));
  assert.equal((await post({ ...continuation(first), references: [reference('quote', 'Paint walls')] })).workflowId, 'renovation-scope');

  const bath = await post({ input: 'Retile the bathroom. Owner buys tiles.' });
  const turn = { ...continuation(bath), input: 'five days', followUpTo: 'schedule', requestId: randomUUID() };
  const followUp = await post(turn);
  assert.equal(followUp.workflowId, bath.workflowId);
  assert.equal(followUp.answers.schedule, 'five days');
  assert.match(followUp.draft, /five days/);
  assert.equal((await post(turn)).followUps.length, 1);
  const edit = await post({ ...continuation(followUp), draft: 'Edited estimate scope' });
  assert.equal((await post({ ...continuation(followUp), draft: 'Stale edit' }, 409)).code, 'REVISION_CONFLICT');
  const { review: reopened } = await (await fetch(`${base}/reviews/${bath.reviewId}`)).json();
  assert.deepEqual(reopened, edit);
  const switched = await post({ ...continuation(reopened), selectedUseCaseId: 'renovation-scope' });
  assert.equal(switched.workflowId, 'renovation-scope');
  assert.deepEqual(switched.answers, {});
});

test('delivery requires confirmation and checks matching counts, damage and units', async () => {
  const references = [
    reference('order', 'Matte tile | 24 | boxes\nPrimer | 2 | tins'),
    reference('received', 'Matte tile | 20 | boxes | 2\nPrimer | 2 | cartons | 0'),
  ];
  const initial = await post({ input: 'Supplier delivery counts', references });
  assert.equal(initial.outcome, 'more-input-needed');
  const checked = await post({ ...continuation(initial), confirmed: true });
  const [difference] = checked.details.discrepancies;
  assert.equal(difference.difference, -4);
  assert.equal(difference.damaged, 2);
  assert.equal(difference.evidence.length, 2);
  assert.ok(checked.findings.some(({ item, status }) => item === 'Primer' && status === 'ambiguous'));
  assert.match(checked.draft, /received 20 boxes, including 2 damaged/);
  const complete = await post({ references: [reference('order', 'Tile | 24 | boxes'), reference('received', 'Tile | 24 | boxes | 0')], confirmed: true });
  assert.deepEqual(complete.findings, []);
  assert.deepEqual(complete.details.discrepancies, []);
  const unclear = await post({ references: [reference('order', 'Tile | 24 | boxes'), reference('received', 'Tile | 20 | boxes | 30')], confirmed: true });
  assert.deepEqual(unclear.details.discrepancies, []);
  assert.ok(unclear.findings.some(({ status }) => status === 'unverified'));
});

test('lesson requests missing material and grounds tentative next steps', async () => {
  const initial = await post({ references: [reference('objective', 'Compare fractions with unlike denominators.')] });
  assert.equal(initial.outcome, 'more-input-needed');
  const result = await post({ ...continuation(initial), input: 'Compared 1/3 and 1/5 by choosing the larger denominator.' });
  assert.equal(result.workflowId, 'lesson-learning-gap');
  assert.equal(result.findings[0].status, 'unverified');
  assert.equal(result.findings[0].evidence[0].sourceId, 'answer:1');
  assert.ok(result.details.activity);
  assert.ok(result.details.followUpQuestion);
});

test('model router and specialists validate output and leave a saved review available after failure', async (t) => {
  let mode = 'route-failure';
  const model = createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: config.groq.model }] }));
    req.resume();
    req.once('end', () => {
      const content = {
        'route-failure': JSON.stringify({ kind: 'route', workflowId: 'unknown' }),
        'brief-good': JSON.stringify({
          project_name: 'Booking portal',
          features: [{ name: 'Booking', description: 'Reception takes bookings', source_quote: 'Reception takes bookings.' }],
          review_checks: [], follow_up_question: 'Please review the extracted brief.',
        }),
        'lesson-good': JSON.stringify({ findings: [], activity: 'Compare two new examples.', followUpQuestion: 'Which is greater and why?' }),
        'lesson-bad': JSON.stringify({ findings: [{ id: 'fake', status: 'unverified', item: 'Misconception', checked: 'Observation', nextAction: 'Check again', evidence: [{ sourceId: 'reference:observations', quote: 'Invented quote' }] }] }),
      }[mode];
      res.end(JSON.stringify({ model: config.groq.model, message: { role: 'assistant', content }, done: true }));
    });
  }).listen(0, '127.0.0.1');
  await new Promise((resolve) => model.once('listening', resolve));
  const previousUrl = config.groq.url;
  t.after(async () => {
    config.demoMode = 'on';
    config.groq.url = previousUrl;
    await new Promise((resolve) => model.close(resolve));
  });
  config.demoMode = 'off';
  config.groq.url = `http://127.0.0.1:${model.address().port}`;
  await refreshServiceStatus(true);
  const decision = await post({ input: 'Please check this before Tuesday.' });
  assert.equal(decision.options.length, 5);

  mode = 'brief-good';
  const completedBrief = await post({ input: 'Client brief: Reception takes bookings.' });
  assert.equal(completedBrief.demo, false);
  assert.deepEqual(completedBrief.findings, []);
  assert.match(completedBrief.draft, /Requirements stated in the brief\s+- Reception takes bookings\./);

  const refs = [reference('objective', 'Compare fractions'), reference('observations', 'Explained that 1/3 is greater than 1/5.')];
  mode = 'lesson-good';
  const lesson = await post({ references: refs });
  assert.deepEqual(lesson.findings, []);
  mode = 'lesson-bad';
  const followUp = { ...continuation(lesson), input: 'They could explain it twice.', requestId: randomUUID() };
  assert.equal((await post(followUp, 502)).code, 'LLM_ERROR');
  const { review: reopened } = await (await fetch(`${base}/reviews/${lesson.reviewId}`)).json();
  assert.equal(reopened.revision, lesson.revision);
  mode = 'lesson-good';
  assert.equal((await post(followUp)).revision, lesson.revision + 1);

  const cleared = await fetch(base.replace('/find-missing', '/data'), {
    method: 'DELETE', headers: { 'X-Confirm-Delete': 'DELETE_ALL_DATA' },
  });
  assert.equal(cleared.status, 200);
  assert.equal((await fetch(`${base}/reviews/${lesson.reviewId}`)).status, 404);
  assert.deepEqual((await (await fetch(`${base}/reviews`)).json()).reviews, []);
});
