import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'

const debug = process.env.SPOT_CHROME_DEBUG_URL || 'http://127.0.0.1:9297'
const pages = await (await fetch(`${debug}/json/list`)).json()
const socket = new WebSocket(pages.find((page) => page.type === 'page').webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true })
  socket.addEventListener('error', reject, { once: true })
})
let nextId = 0
const pending = new Map()
const exceptions = []
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data)
  if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.text)
  const entry = pending.get(message.id)
  if (entry) {
    pending.delete(message.id)
    if (message.error) entry.reject(new Error(message.error.message))
    else entry.resolve(message.result)
  }
})
function send(method, params = {}) {
  const id = ++nextId
  socket.send(JSON.stringify({ id, method, params }))
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }))
}
async function js(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, userGesture: true })
  if (result.exceptionDetails) throw new Error(result.result.description || result.exceptionDetails.text)
  return result.result.value
}
async function waitFor(expression) {
  for (let count = 0; count < 120; count += 1) {
    try { if (await js(expression)) return } catch {}
    await pause(125)
  }
  throw new Error(`Timed out: ${expression}\n${await js('document.body?.innerText')}`)
}
const text = (value) => `document.body?.innerText.includes(${JSON.stringify(value)})`
async function click(selector, match) {
  const query = `[...document.querySelectorAll(${JSON.stringify(selector)})].find(e => !e.disabled && (e.getAttribute('aria-label') || e.innerText).toLowerCase().includes(${JSON.stringify(match.toLowerCase())}))`
  await waitFor(`Boolean(${query})`)
  await js(`(${query}).click()`)
}
async function fill(selector, value) {
  await waitFor(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
  await js(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)})
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value').set.call(element, ${JSON.stringify(value)})
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
}
const url = process.env.SPOT_CLIENT_URL || 'http://127.0.0.1:5198/'
const go = async (path = '') => {
  await send('Page.navigate', { url: url + path })
  await waitFor(`Boolean(document.querySelector('main')) && location.href === ${JSON.stringify(url + path)}`)
}
const includes = async (phrase) => waitFor(text(phrase))
const main = 'main form textarea'
const press = (match) => click('main button', match)
const check = async (expected) => {
  assert.equal(await js(expected), true, expected)
}
const findInput = (label) => `[...document.querySelectorAll('main label')].find(e=>e.childNodes[0]?.textContent.trim()===${JSON.stringify(label)})?.querySelector('input, textarea, select')`
async function field(label, input) {
  await waitFor(`Boolean(${findInput(label)})`)
  await js(`(() => {
    const element = ${findInput(label)};
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value').set.call(element, ${JSON.stringify(input)});
    element.dispatchEvent(new Event(element.tagName === 'SELECT' ? 'change' : 'input', {bubbles:true}));
  })()`)
}
async function homepage(title) {
  await go()
  await includes('Find what’s missing')
  await click('main a', title)
}
async function reopen(phrase) {
  await send('Page.reload')
  await includes(phrase)
}
async function layout() {
  await check('document.documentElement.scrollWidth <= innerWidth')
}
async function screenshot(name) {
  if (!process.env.SPOT_SMOKE_ARTIFACTS) return
  await pause(250)
  const { data } = await send('Page.captureScreenshot', { format: 'png' })
  await writeFile(join(process.env.SPOT_SMOKE_ARTIFACTS, `${name}.png`), Buffer.from(data, 'base64'))
}

async function post(path, body) {
  const response = await fetch(new URL(`api/${path}`, url), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await response.json()
  assert.ok(response.ok, `${path}: ${response.status} ${JSON.stringify(data)}`)
  return data
}

async function projectFixture() {
  const { project } = await post('projects', { name: 'Inventory reconciliation brief', language: 'en-IN' })
  const path = `projects/${project.id}`
  const { scope } = await post(`${path}/scope/generate`)
  await post(`${path}/scope/approve`)
  const { link } = await post(`${path}/review-links`, { scope_version_id: scope.id, expires_in_hours: 24 })
  await post(`${path}/scope/generate`)
  await post(`${path}/scope/approve`)
  await post(`${path}/scope/generate`)
  return { path, token: link.token }
}

try {
  await send('Page.enable')
  await send('Runtime.enable')
  const project = await projectFixture()
  for (const [mobile, dark] of [[false, false], [true, true], [false, true], [true, false]]) {
    const viewport = `${mobile ? 'mobile' : 'desktop'}-${dark ? 'dark' : 'light'}`
    await send('Emulation.setDeviceMetricsOverride', { width: mobile ? 390 : 1440, height: mobile ? 844 : 1000, deviceScaleFactor: 1, mobile })
    await go()
    await js(`localStorage.setItem('bolobrief_theme', '${dark ? 'dark' : 'light'}')`)
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }] })
    await go()
    await check(`(() => {
      const start = document.querySelector('main header a')
      return start.textContent.trim() === 'Start a review' &&
        start.getAttribute('href') === '/find-missing' &&
        start.getBoundingClientRect().bottom < innerHeight &&
        [...document.querySelectorAll('section[aria-labelledby="task-list-title"] a')].map(link => link.textContent.trim()).join('|') ===
          'Prepare or check a quote|Check a delivery|Plan what to reteach|Compare fictional interviews'
    })()`)
    await layout()
    await screenshot(`home-${viewport}`)
    await homepage('Prepare or check a quote')
    await check(`document.documentElement.classList.contains('dark') === ${dark}`)
    await waitFor("document.querySelector('form button[type=submit]')?.disabled === true")
    await fill(main, 'Two maintenance visits at ₹4,500 each. Client supplies parts.')
    await press('Review material')
    await includes('₹9,000')
    const quoteFinding = '.finding-list button[aria-expanded=true]'
    await waitFor(`Boolean(document.querySelector('${quoteFinding}'))`)
    await check(`(() => {
      const button = document.querySelector('${quoteFinding}')
      const bounds = button.getBoundingClientRect()
      const evidence = document.getElementById(button.getAttribute('aria-controls')).getBoundingClientRect()
      return ${mobile} ? evidence.top > bounds.bottom : evidence.left > bounds.right
    })()`)
    await screenshot(`quote-finding-${viewport}`)
    await click('.finding-list > li > button', 'Exclusions')
    await check("document.querySelector('.finding-list button[aria-expanded=true]').textContent.includes('Exclusions')")
    await click('.finding-list > li > button', 'Travel')
    await click('.finding-detail:not([hidden]) button', 'Answer this finding')
    await check("document.activeElement.matches('.finding-detail textarea')")
    await fill(main, 'Travel is included.')
    await press('Update review')
    await press('Preview quote')
    await includes('Travel is included')
    await includes('₹9,000')
    const print = await send('Page.printToPDF', { preferCSSPageSize: true })
    assert.ok(Buffer.from(print.data, 'base64').subarray(0, 4).equals(Buffer.from('%PDF')))
    if (process.env.SPOT_SMOKE_ARTIFACTS) {
      await writeFile(join(process.env.SPOT_SMOKE_ARTIFACTS, `quote-${viewport}.pdf`), Buffer.from(print.data, 'base64'))
      await screenshot(`quote-${viewport}`)
    }
    await layout()
    await reopen('₹9,000')
    console.log(mobile ? 'Mobile quote' : 'Desktop quote')

    await homepage('Check a delivery')
    await press('Add matched line')
    await field('Matched item', 'Matte tile')
    await field('Ordered unit', 'box')
    await field('Receiving unit', 'box')
    await field('Ordered count', '24')
    await field('Received count', '20')
    await field('Damaged within received', '2')
    await js(`[...document.querySelectorAll('main label')].find(e=>e.textContent.includes('Confirm the matches')).querySelector('input').click()`)
    await press('Reconcile delivery')
    await includes('4 short · 0 excess · 2 damaged · 18 undamaged')
    await field('Supplier message', 'Replace two damaged boxes.')
    await press('Save output edits')
    await includes('Output edits saved')
    await reopen('4 short · 0 excess · 2 damaged · 18 undamaged')
    await waitFor(`${findInput('Supplier message')}?.value === 'Replace two damaged boxes.'`)
    await layout()
    console.log(mobile ? 'Mobile delivery' : 'Desktop delivery')

    await homepage('Plan what to reteach')
    await press('Lesson objective')
    await field('Lesson objective', 'Compare unit fractions')
    await press('Anonymised observations')
    await field('Anonymised observations', '1/8 is larger than 1/6 because 8 is bigger.')
    await press('Review material')
    await includes('whole-number ordering or different-sized wholes')
    await field('Reteaching activity', 'Use two equal paper strips.')
    await field('Check for understanding', 'Which is bigger?')
    await press('Save output edits')
    await includes('Output edits saved')
    await reopen('Comparing unit fractions')
    await waitFor(`${findInput('Reteaching activity')}?.value === 'Use two equal paper strips.'`)
    await layout()
    console.log(mobile ? 'Mobile lesson' : 'Desktop lesson')

    await homepage('Compare fictional interviews')
    await includes('Fictional case · Studio lockup')
    await includes('around eight')
    await includes('just after eight')
    await press('Start fictional review')
    await includes('Which day and event')
    await field('Reviewer name (optional)', 'Synthetic reviewer')
    await press('Confirm link')
    await includes('open → confirmed')
    await press('Reject link')
    await includes('confirmed → rejected')
    await press('Leave open')
    await includes('rejected → open')
    await reopen('rejected → open')
    await layout()
    console.log(mobile ? 'Mobile interviews' : 'Desktop interviews')

    await homepage('Start a review')
    await waitFor(`Boolean(document.querySelector(${JSON.stringify(main)}))`)
    await check(`document.documentElement.classList.contains('dark') === ${dark}`)
    await check(`document.querySelector(${JSON.stringify(main)}).value === ''`)
    await check("document.querySelector('main form button[type=submit]').disabled")
    await check("document.querySelectorAll('main form select').length === 1")
    await fill(main, 'Outcome: Share an update\nOwner: TBD\nDeadline: Friday')
    await press('Supporting material')
    await field('Supporting material', 'Deadline: Monday')
    await press('Review material')
    await includes('Different values for “Deadline”')
    const selectedFinding = '.finding-list button[aria-expanded=true]'
    await waitFor(`Boolean(document.querySelector('${selectedFinding}'))`)
    await check(`(() => {
      const button = document.querySelector('${selectedFinding}')
      const bounds = button.getBoundingClientRect()
      const evidence = document.getElementById(button.getAttribute('aria-controls')).getBoundingClientRect()
      return ${mobile} ? evidence.top > bounds.bottom : evidence.left > bounds.right
    })()`)
    await screenshot(`finding-${viewport}`)
    await click('.finding-list > li > button', 'Different values')
    await includes('Deadline: Friday')
    await includes('Deadline: Monday')
    await click('.finding-list > li > button', 'Owner')
    await click('.finding-detail:not([hidden]) button', 'Answer this finding')
    await check("document.activeElement.matches('.finding-detail textarea')")
    await fill('.finding-detail textarea', 'Jordan will send it.')
    await press('Update review')
    await waitFor("!document.querySelector('.finding-list').innerText.includes('Owner')")
    await reopen('Different values for “Deadline”')
    await click('main summary', 'Review sources and answers')
    await includes('Jordan will send it.')
    await layout()

    await homepage('Start a review')
    await waitFor(`Boolean(document.querySelector(${JSON.stringify(main)}))`)
    if (!mobile) {
      await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
      await check("document.activeElement.matches(':focus-visible')")
      await js(`Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, value: async () => { throw new DOMException('Microphone unavailable', 'NotFoundError') } })`)
      await press('Start recording')
      await includes('Microphone unavailable')
    } else {
      await js(`(() => {
        const language = document.querySelector('[aria-label="Select language"]')
        language.value = 'hi-IN'
        language.dispatchEvent(new Event('change', { bubbles: true }))
      })()`)
      await press('Start recording')
      await pause(900)
      await press('Stop recording')
      await includes('Sample transcript.')
      await waitFor("document.querySelector('main textarea').value.includes('Humne tay kiya')")
    }
    const corrected = mobile ? 'शुक्रवार तक update भेजना है। We still need to confirm who will review it.'
      : 'We still need to confirm who will review the update.'
    await fill(main, corrected)
    await press('Review material')
    await includes('Unresolved detail')
    await includes(corrected)
    if (mobile) {
      await includes('Includes a sample transcript')
      await click('main summary', 'Review sources and answers')
      await includes('Original transcript')
      await includes('Humne tay kiya')
    }
    await layout()
    console.log(`${viewport} shared review, source comparison, answer and reopen, voice intake`)

    await go(`${project.path}?tab=scope`)
    await waitFor(`document.querySelector('nav[aria-label="Project sections"] a[aria-current]')?.innerText === 'Scope (3)'`)
    await layout()
    await click('main a', 'Review & Approve Scope')
    await includes('v3 · Viewing')
    await screenshot(`scope-${viewport}`)
    await press('v1')
    await includes('v1 · Viewing')
    await includes('Read-only history')
    await includes('v1 · SUPERSEDED')
    await check("[...document.querySelectorAll('main button')].every(button => !button.innerText.includes('Approve Baseline'))")
    await check("!document.querySelector('main textarea')")
    await layout()
    await go(`review/${project.token}`)
    await includes('Scope v1')
    await includes('Read-Only Snapshot')
    await layout()
    await go(`${project.path}/changes/new`)
    await includes('Capture the new request')
    await press('Type the new request')
    await waitFor(`Boolean(document.querySelector('textarea[aria-label="Request or transcript"]'))`)
    await layout()
    console.log(`${viewport} project sections, scope history, stakeholder snapshot and typed change intake`)
  }

  await send('Page.navigate', { url: url + 'workflows/renovation-quote/new' })
  await waitFor("location.pathname === '/find-missing' && !!document.querySelector('main textarea')")
  await go('find-missing?workflow=unknown')
  await waitFor("!!document.querySelector('main textarea')")
  await check("document.querySelectorAll('main form select').length === 1")

  const { review: savedLegacy } = await post('workflows/renovation-quote/reviews', {
    title: 'Saved review fixture', notes: 'Retile both bathrooms.', demo: true,
  })
  await go(`workflows/renovation-quote/${savedLegacy.id}`)
  await includes('Demo review')
  await fill('textarea[aria-label="Editable draft"]', 'Confirm tile quantities before ordering.')
  await press('Save draft')
  await reopen('Demo review')
  await waitFor(`document.querySelector('textarea[aria-label="Editable draft"]')?.value === 'Confirm tile quantities before ordering.'`)
  const bathroomPath = await js('location.pathname')
  await go()
  await waitFor(`[...document.querySelectorAll('#recent-reviews a')].some(link => link.getAttribute('href') === ${JSON.stringify(bathroomPath)})`)
  await check(`(() => {
    const labels = [...document.querySelectorAll('#recent-reviews li a > div > span')]
    return labels.some(label => label.textContent === 'Review ready') &&
      labels.every(label => !label.textContent.endsWith('0'))
  })()`)
  await click('main a', 'View all saved reviews')
  await waitFor(`[...document.querySelectorAll('#saved-reviews a')].some(link => link.getAttribute('href') === ${JSON.stringify(bathroomPath)})`)
  console.log('Saved review draft edited, reopened and reachable from both review lists')

  const pendingQuote = (await post('find-missing', {
    selectedUseCaseId: 'project-quote', input: 'Installation fixed fee ₹25,000.', quote: { mode: 'check' },
  })).review
  await go(`find-missing/${pendingQuote.reviewId}`)
  await includes('Paste the existing quote')
  await check("document.querySelector('main form button[type=submit]').disabled")
  await field('Quote task', 'prepare')
  await press('Update review')
  await includes('₹25,000')

  await go('projects')
  await includes('Inventory reconciliation brief')
  await js(`(() => {
    const originalFetch = window.fetch
    window.confirm = () => true
    window.fetch = (url, options) => options?.method === 'DELETE'
      ? Promise.resolve(new Response(JSON.stringify({ error: { message: 'Could not delete this project.' } }), {
        status: 500, headers: { 'Content-Type': 'application/json' },
      }))
      : originalFetch(url, options)
  })()`)
  await press('Delete Inventory reconciliation brief')
  await includes('Could not delete this project.')
  await includes('Inventory reconciliation brief')

  await go('missing-page')
  await includes('Page unavailable')
  await click('main a', 'Go to homepage')
  await includes('Find what’s missing')
  console.log('Saved quote mode change, project deletion error and unknown-route recovery')

  assert.deepEqual(exceptions, [])
} finally {
  socket.close()
}
