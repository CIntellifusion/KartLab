import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const base = process.argv[2] || new URL('../docs/index.html', import.meta.url).href
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push([r.status(), r.url()])
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 160))
  })
  // A cold Pages visit may have to fetch a new video range for every seek.
  page.setDefaultTimeout(base.startsWith('https:') ? 120000 : 30000)
  await page.goto(base, { waitUntil: 'load' })
  for (const [width, height] of [
    [1440, 880],
    [1280, 720],
    [820, 820],
    [390, 844],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height })
    const status = await page.evaluate(() => [
      document.body.scrollWidth,
      document.body.scrollHeight,
      ...Array.from(document.images).map((i) => i.naturalWidth),
    ])
    console.log(width, status)
    assert.ok(status[0] <= width && status.slice(2).every((width) => width > 0))
    await page.screenshot({
      path: join(tmpdir(), 'kl-site-' + width + '.jpg'),
      quality: 94,
      fullPage: true,
    })
  }
  await page.setViewportSize({ width: 1360, height: 825 })
  await page.click('.analyst')
  await page.waitForLoadState('domcontentloaded')
  await page.waitForSelector('#film', { state: 'attached' })
  await page.waitForFunction(() => film.readyState >= 2 && film.currentTime > 250)
  await page.click('#tabs button:nth-child(7)')
  await page.click('#next')
  await page.click('#mode')
  await page.waitForFunction(
    () => compareFilm.readyState >= 2 && film.readyState >= 2 && film.currentTime > 438
  )
  await page.click('#play')
  await page.waitForTimeout(550)
  console.log(
    'dual',
    await page.evaluate(() => [
      film.currentTime,
      compareFilm.currentTime,
      film.paused,
      compareFilm.paused,
    ])
  )
  assert.ok(await page.evaluate(() => !film.paused && !compareFilm.paused))
  await page.click('#drive')
  const frame = page.frameLocator('#driveFrame')
  await frame.locator('body[data-state="menu"] #review').click()
  await page.waitForSelector('#drive', { state: 'visible' })
  assert.ok(await page.evaluate(() => film.paused && compareFilm.paused && film.currentTime > 438))
  console.log('Returned to the selected lap')
  await page.click('.logo')
  await page.click('.simulator')
  await page.waitForLoadState('domcontentloaded')
  await page.waitForSelector('body[data-state="menu"] #start')
  await page.keyboard.down('w')
  await page.waitForFunction(() => Number(document.getElementById('speed').textContent) > 25)
  await page.keyboard.up('w')
  await page.keyboard.press('p')
  await page.click('#quit')
  await page.click('header .brand')
  await page.waitForSelector('.analyst')
  console.log('Verified both applications at', base, 'errors', errors)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
