import { after, test } from 'node:test';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const testDirectory = mkdtempSync(join(tmpdir(), 'bolobrief-workflows-'));
process.env.DB_PATH = join(testDirectory, 'test.db');
process.env.UPLOAD_DIR = join(testDirectory, 'uploads');
process.env.DEMO_MODE = 'off';
process.env.GROQ_API_KEY = 'test-key';
process.env.GROQ_API_KEY = '';
const { createApp } = await import('../src/index.js');
const { default: config } = await import('../src/utils/config.js');
const { closeDatabase, getDb } = await import('../src/db/schema.js');
const { buildBriefFindings } = await import('../src/services/workflows/client-brief.js');

after(() => rmSync(testDirectory, { recursive: true, force: true }));

test('task registry, grounded bathroom review, draft persistence and deletion', async (t) => {
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    closeDatabase();
  });

  async function request(path, method = 'GET', body, headers = {}) {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
    return [res.status, await res.json()];
  }

  // A pre-existing project remains addressable through its original ID.
  getDb().prepare("INSERT INTO projects (id, name) VALUES ('legacy-project', 'Legacy brief')").run();
  const [, { workflows }] = await request('/workflows');
  assert.deepEqual(workflows.map(({ id }) => id), ['client-brief', 'renovation-quote']);
  assert.equal((await request('/projects/legacy-project'))[0], 200);
  assert.equal((await request('/workflows/unknown/reviews', 'POST', {}))[0], 404);

  const base = '/workflows/renovation-quote';
  const [, { notes }] = await request(`${base}/sample`);
  assert.equal((await request(`${base}/reviews`, 'POST', { title: 'Blank', notes: '   ' }))[0], 400);
  const [, { review: checklistOnly }] = await request(`${base}/reviews`, 'POST', { title: 'Demo bathroom', notes, demo: true });
  assert.equal(checklistOnly.demo, true);
  for (const id of ['removal', 'adhesive', 'debris', 'measurements']) {
    assert.equal(checklistOnly.findings.find((item) => item.id === id).status, 'missing');
  }
  assert.doesNotMatch(checklistOnly.draft, /₹65,000|five days/);

  const quote = 'Labour is ₹70,000. The contractor will buy the tiles.';
  const [status, { review }] = await request(`${base}/reviews`, 'POST', { title: 'Two bathrooms', notes, quote });
  assert.equal(status, 201);
  assert.equal(review.demo, false);
  assert.equal(review.notes, notes);
  assert.equal(review.quote, quote);
  const price = review.findings.find((item) => item.id === 'price');
  assert.equal(price.status, 'compare');
  assert.ok(price.evidence.some((item) => item.source === 'Site notes' && item.quote.includes('₹65,000')));
  assert.ok(price.evidence.some((item) => item.source === 'Existing quote' && item.quote.includes('₹70,000')));

  const url = `${base}/reviews/${review.id}`;
  assert.equal((await request(url, 'PATCH', { revision: 1, answers: { bogus: 'Confirmed' } }))[0], 400);
  const [, { review: confirmed }] = await request(url, 'PATCH', {
    revision: 1,
    answers: { price: '₹65,000 labour only', tiles: 'Owner buys the tiles', schedule: 'Five days' },
  });
  assert.match(confirmed.draft, /₹65,000 labour only/);
  assert.match(confirmed.draft, /Five days/);
  assert.match(confirmed.draft, /Open items[\s\S]*removing the old tiles[\s\S]*adhesive and grout[\s\S]*debris removal/i);
  assert.doesNotMatch(confirmed.draft, /₹70,000/);
  assert.equal((await request(url, 'PATCH', { revision: 1, draft: 'Stale edit' }))[0], 409);
  assert.equal((await request(url, 'PATCH', { revision: 2, draft: 'Contractor-edited draft' }))[0], 200);
  assert.equal((await request(url))[1].review.draft, 'Contractor-edited draft');
  assert.equal((await request(`${base}/reviews`))[1].reviews.length, 2);
  assert.equal((await request('/data', 'DELETE', undefined, { 'X-Confirm-Delete': 'DELETE_ALL_DATA' }))[0], 200);
  assert.equal((await request(url))[0], 404);
  assert.equal((await request('/projects/legacy-project'))[0], 404);
});

test('brief findings cite only exact user excerpts and fall back to the checklist', () => {
  const checks = buildBriefFindings({ review_checks: [
    { item: 'responsibilities', question: 'Who owns the artwork?', source_quote: 'Client provides copy' },
    { item: 'deliverables', question: 'Which screens?', source_quote: 'The home screen is approved' },
  ] }, ['Client provides copy.']);
  assert.equal(checks[0].source_quote, 'Client provides copy');
  assert.equal(checks[1].source_quote, null);
  assert.equal(buildBriefFindings({ missing_info: ['Delivery date'] }, [])[0].question, 'Delivery date');
});

test('provider-backed brief review persists grounded findings and retries failed intake', async (t) => {
  let respondWithFindings = false;
  const model = createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/api/tags') {
      res.end(JSON.stringify({ models: [{ name: config.groq.model }] }));
      return;
    }
    req.resume();
    req.once('end', () => res.end(JSON.stringify({
      model: config.groq.model,
      created_at: new Date().toISOString(),
      message: { role: 'assistant', content: respondWithFindings ? JSON.stringify({
        project_name: 'Clinic portal',
        follow_up_question: 'Who signs off the booking rules?',
        review_checks: [
          { item: 'responsibilities', question: 'Who signs off the booking rules?', source_quote: 'Reception will take bookings' },
          { item: 'dependencies', question: 'Which calendar must it integrate with?', source_quote: 'Google Calendar already chosen' },
        ],
      }) : 'Malformed response' },
      done: true,
    })));
  });
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  model.listen(0, '127.0.0.1');
  await Promise.all([server, model].map((listener) => new Promise((resolve) => listener.once('listening', resolve))));
  const previousUrl = config.groq.url;
  config.groq.url = `http://127.0.0.1:${model.address().port}`;
  t.after(async () => {
    config.groq.url = previousUrl;
    await Promise.all([server, model].map((listener) => new Promise((resolve) => listener.close(resolve))));
    closeDatabase();
  });

  getDb().prepare("INSERT INTO projects (id, name) VALUES ('clinic', 'Clinic portal')").run();
  const base = `http://127.0.0.1:${server.address().port}/api/projects/clinic`;
  const postBrief = () => fetch(`${base}/conversations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'Reception will take bookings', original_transcript: 'Reception will take book-ins' }),
  });
  assert.equal((await postBrief()).status, 502);
  const failed = await (await fetch(base)).json();
  assert.deepEqual(failed.messages, []);

  respondWithFindings = true;
  const success = await postBrief();
  assert.equal(success.status, 200);
  const saved = await (await fetch(base)).json();
  assert.equal(saved.messages[0].original_transcript, 'Reception will take book-ins');
  assert.equal(saved.messages[1].demo, 0);
  const findings = JSON.parse(saved.messages[1].review_checks);
  assert.equal(findings[0].source_quote, 'Reception will take bookings');
  assert.equal(findings[1].source_quote, null);
});
