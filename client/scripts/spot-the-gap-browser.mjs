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
  await includes('What would you like to prepare or check?')
  await click('main a', title)
}
async function reopen(phrase) {
  await send('Page.reload')
  await includes(phrase)
}
async function layout() {
  await check('document.documentElement.scrollWidth <= innerWidth')
}
try {
  await send('Page.enable')
  await send('Runtime.enable')
  for (const mobile of [false, true]) {
    await send('Emulation.setDeviceMetricsOverride', { width: mobile ? 390 : 1440, height: mobile ? 844 : 1000, deviceScaleFactor: 1, mobile })
    await go()
    await js(`localStorage.setItem('bolobrief_theme', '${mobile ? 'dark' : 'light'}')`)
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: mobile ? 'dark' : 'light' }] })
    await homepage('Prepare or check a quote')
    await check(`document.documentElement.classList.contains('dark') === ${mobile}`)
    await fill(main, 'Two maintenance visits at ₹4,500 each. Client supplies parts.')
    await press('Review material')
    await includes('₹9,000')
    await click('main li button', 'Answer this finding')
    await fill(main, 'Travel is included.')
    await press('Update review')
    await press('Preview quote')
    await includes('Travel is included')
    await includes('₹9,000')
    const print = await send('Page.printToPDF', { preferCSSPageSize: true })
    assert.ok(Buffer.from(print.data, 'base64').subarray(0, 4).equals(Buffer.from('%PDF')))
    if (process.env.SPOT_SMOKE_ARTIFACTS) {
      await writeFile(join(process.env.SPOT_SMOKE_ARTIFACTS, `quote-${mobile ? 'mobile' : 'desktop'}.pdf`), Buffer.from(print.data, 'base64'))
      const screenshot = await send('Page.captureScreenshot', { format: 'png' })
      await writeFile(join(process.env.SPOT_SMOKE_ARTIFACTS, `quote-${mobile ? 'mobile' : 'desktop'}.png`), Buffer.from(screenshot.data, 'base64'))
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

    await homepage('Compare interview accounts')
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

    await homepage('I’m not sure where to start')
    await waitFor(`document.querySelector(${JSON.stringify(main)})?.placeholder === 'Tell us what happened and what you’re trying to check.'`)
    await check(`document.querySelector(${JSON.stringify(main)}).value === ''`)
    await fill(main, 'Review a hiking packing list.')
    await press('Review material')
    await includes('Would you like a general review?')
    await press('General review')
    await includes('What outcome are you trying to reach')
    await field('Task', 'project-quote')
    await press('Update review')
    await includes('Prepare or check a quote')
    await click('main summary', 'Review sources and answers')
    await includes('Review a hiking packing list.')
    await layout()
    await homepage('I’m not sure where to start')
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
    }
    await fill(main, mobile ? 'स्कोप check before I send it?' : 'Can you check the scope before I send it?')
    await press('Review material')
    await includes('Is this a client brief or a renovation quote?')
    await press('Renovation Quote Check')
    await includes('Measured areas and units')
    if (mobile) await includes('Includes a sample transcript')
    console.log(mobile ? 'Mobile General, Auto, sample audio' : 'Desktop General, Auto, keyboard and no microphone')
  }
  assert.deepEqual(exceptions, [])
} finally {
  socket.close()
}
