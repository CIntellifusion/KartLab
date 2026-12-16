// End-to-end tests against the actual offline file. No network access or external server.
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const { tmpdir } = require('node:os')
const screenshot = (name) => path.join(tmpdir(), name + '.jpg')
const { chromium } = require('playwright-core')
const url = pathToFileURL(path.resolve(__dirname, '../../docs/analyst/drive.html')).href
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const errors = [],
    network = []
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 850 } })
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 400))
    })
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) network.push(r.url())
    })
    const wait = (fn, timeout = 15000) => page.waitForFunction(fn, null, { timeout })
    const click = (selector) => page.locator(selector).first().click({ timeout: 5000 })
    const press = (key) => page.keyboard.press(key)
    const shot = async (name) => {
      await page.waitForTimeout(180)
      await page.screenshot({ path: screenshot(name), quality: 95 })
    }
    const check = async (selector) =>
      assert.ok(await page.locator(selector).first().isVisible(), selector)
    await page.goto(url)
    await wait(() => document.body.dataset.state === 'menu')
    await shot('kart-menu')
    await click('#sound')
    await check('#sound[aria-pressed=false]')
    await click('#sound')
    await click('#setup')
    await page.locator('#braking').fill('5.1')
    await click('#apply')
    await page.reload()
    await wait(() => document.body.dataset.state === 'menu')
    await click('#setup')
    assert.equal(await page.locator('#braking').inputValue(), '5.1')
    await click('#restore')
    await click('#apply')
    await click('#help')
    await check('#instructions')
    await press('Escape')
    await click('#start')
    await page.keyboard.down('ArrowUp')
    await wait(() => document.getElementById('lapTitle').textContent.includes('01'))
    await wait(() => Number(document.getElementById('speed').textContent) > 36)
    await shot('kart-race')
    await press('c')
    await shot('kart-helmet')
    await check('#visor')
    await press('c')
    assert.equal(await page.locator('#visor').isVisible(), false, 'visor only shows in the helmet view')
    await page.keyboard.down('ArrowRight')
    await page.waitForTimeout(420)
    await page.keyboard.up('ArrowRight')
    await page.keyboard.up('ArrowUp')
    await press('Escape')
    await check('#break')
    const at = await page.locator('#time').innerText()
    await click('#break [data-toggle=ghost]')
    await check('#break [data-toggle=ghost][aria-checked=false]')
    await click('#guide')
    await check('#instructions')
    await press('Escape')
    await check('#break')
    assert.equal(await page.locator('#time').innerText(), at)
    await click('#resume')
    await press('r')
    await wait(() => document.getElementById('speed').textContent === '0')
    await page.keyboard.down('s')
    await wait(() => document.getElementById('gear').textContent === 'R')
    await page.keyboard.up('s')
    await press('p')
    await click('#again')
    await wait(() => document.getElementById('count').textContent === '3')
    await press('p')
    await click('#quit')
    await check('#home')
    await check('#home [data-toggle=ghost][aria-checked=false]')
    console.log('Desktop launch, video lap comparison, controls, dialogs, storage OK')
    const mobile = await browser.newPage({
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      isMobile: true,
    })
    mobile.on('pageerror', (e) => errors.push(e.message))
    await mobile.goto(url)
    await mobile.waitForSelector('#start')
    await mobile.locator('#start').tap()
    await mobile.waitForSelector('[data-drive=gas]')
    const client = await mobile.context().newCDPSession(mobile)
    const center = async (key) => {
      const r = await mobile.locator('[data-drive=' + key + ']').boundingBox()
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    }
    const gas = await center('gas'),
      right = await center('right')
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ ...gas, id: 0 }],
    })
    await mobile.waitForFunction(() => Number(document.getElementById('speed').textContent) > 12)
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { ...gas, id: 0 },
        { ...right, id: 1 },
      ],
    })
    await mobile.waitForFunction(() => document.querySelectorAll('.pressed').length === 2)
    await mobile.waitForTimeout(210)
    await mobile.screenshot({ path: screenshot('kart-touch') })
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await mobile.waitForFunction(() => document.querySelectorAll('.pressed').length === 0)
    await mobile.setViewportSize({ width: 390, height: 844 })
    await mobile.waitForTimeout(350)
    await mobile.screenshot({ path: screenshot('kart-narrow') })
    await mobile.locator('#pause').tap()
    await mobile.locator('#quit').tap()
    console.log('Touch steering + throttle, portrait and landscape OK')
    console.log({ errors, network })
    assert.deepEqual(errors, [])
    assert.deepEqual(network, [])
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
