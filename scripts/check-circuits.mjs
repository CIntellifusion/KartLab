// Exercise offline files or a deployed site through normal UI controls and verify the time base.
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const catalog = read('src/tracks/config.json')
const input = process.argv[2] || 'docs'
const base = /^(?:https?|file):/i.test(input)
  ? new URL(input)
  : pathToFileURL(resolve(input, input.endsWith('.html') ? '' : 'index.html'))
if (!base.pathname.endsWith('.html') && !base.pathname.endsWith('/')) base.pathname += '/'
const remote = base.protocol !== 'file:'
const timeout = remote ? 45000 : 25000
const media = { timeout: remote ? 90000 : 25000 }
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 880 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 150))
  })
  page.setDefaultTimeout(timeout)
  const navigation = { waitUntil: 'domcontentloaded' }
  const home = (id) => page.locator('[data-track="' + id + '"][aria-current=page]').waitFor()
  const readyImages = () => page.waitForFunction(() =>
    Array.from(document.images).every((i) => i.complete && i.naturalWidth && i.currentSrc === i.src)
  )
  async function checkLink(link) {
    if (!remote) return assert.ok(existsSync(fileURLToPath(link)), link)
    // HEAD checks availability without transferring the report's video and model.
    const response = await page.request.head(link, { timeout: 20000, maxRedirects: 5 })
    assert.ok(response.ok(), response.status() + ' ' + link)
  }
  const waitPaused = () => page.waitForFunction(
    () => [film, compareFilm].every((v) => v.paused && !v.seeking && v.readyState >= 2),
    null, media
  )
  await page.goto(base.href, navigation)
  await page.locator('#circuits [aria-current=page]').waitFor()
  await readyImages()
  // Existing bookmarks should select the same track and expose only its public code.
  for (const c of catalog) {
    await page.goto(new URL('#' + c.id, base).href, navigation)
    await home(c.id)
    await page.waitForURL((url) => url.hash === '#track-' + c.code)
    assert.equal(await page.locator('h1').textContent(), c.name)
    assert.equal(await page.locator('.analyst').getAttribute('href'), c.folder + '/index.html')
    assert.equal(await page.locator('.simulator').getAttribute('href'), c.folder + '/drive.html')
  }
  for (const c of catalog.slice(1)) {
    const D = read('src/tracks/' + c.id + '/d.json')
    const fastest = D.cross[D.best + 1] - D.cross[D.best]
    assert.ok(
      D.t.every(
        (row, k) =>
          row.every((v, j) => j === 0 || v > row[j - 1]) &&
          Math.abs(D.s[k].reduce((a, b) => a + b, 0) - (row.at(-1) - row[0])) < 0.001
      )
    )
    await page.click('[data-track="' + c.id + '"]')
    await page.waitForFunction((name) => document.querySelector('h1').textContent === name, c.title)
    await home(c.id)
    await readyImages()
    for (const [width, height] of [
      [320, 680],
      [390, 844],
      [825, 810],
      [1060, 750],
      [1440, 880],
    ]) {
      await page.setViewportSize({ width, height })
      const fit = await page.evaluate(() => {
        const box = (key) => document.querySelector(key).getBoundingClientRect()
        const nav = box('#circuits')
        return (
          document.body.scrollWidth <= innerWidth &&
          (nav.top >= box('.logo').bottom ||
            (nav.left >= box('.logo').right && nav.right <= box('.external').left))
        )
      })
      assert.ok(fit, 'Home page overflow ' + width)
    }
    await page.click('.analyst')
    await page.waitForSelector('#film', { state: 'attached' })
    await page.waitForFunction(
      (pos) => film.readyState >= 2 && Math.abs(film.currentTime - pos) < 0.2,
      D.t[D.best][16], media
    )
    assert.equal(await page.locator('#tabs button').count(), D.t.length)
    assert.equal(await page.locator('#pins button').count(), D.bends.length)
    assert.ok((await page.locator('#tabs [aria-pressed=true]').innerText()).includes(fastest.toFixed(2)))
    for (const width of [320, 390, 820, 1050, 1360]) {
      await page.setViewportSize({ width, height: 830 })
      assert.ok(
        await page.evaluate(() => document.querySelector('#head').scrollWidth <= innerWidth),
        'Analysis header ' + width
      )
    }
    await page.click('#top')
    await page.click('#follow')
    await page.click('#reset')
    await page.click('#report')
    assert.equal(await page.locator('dialog tbody tr').count(), D.t.length)
    assert.ok((await page.innerText('dialog')).includes('第 ' + (D.best + 1) + ' 圈最快'))
    const links = await page.locator('dialog a').evaluateAll((a) => a.map((link) => link.href))
    assert.ok(links.length, 'Missing report links')
    await Promise.all([...new Set(links)].map(checkLink))
    await page.locator('[data-kl-compare]').filter({ hasText: '与最快圈对照' }).click()
    await waitPaused()
    const location = await page.evaluate(() => [film.currentTime, compareFilm.currentTime])
    assert.ok(Math.abs(location[0] - c.event.start) < 1.5, location)
    await page.click('#play')
    await page.waitForFunction((t) => film.currentTime > t + 0.22 && !compareFilm.paused, location[0], media)
    await page.click('#play')
    await waitPaused()
    assert.equal(await page.locator('#km').textContent(), '—')
    const before = await page.evaluate(() => [film.currentTime, compareFilm.currentTime])
    await page.click('#drive')
    const frame = page.frameLocator('#driveFrame')
    await frame.locator('body[data-state="menu"] #review').waitFor()
    assert.ok((await frame.locator('#specs').innerText()).includes(fastest.toFixed(2)))
    await frame.locator('#review').click()
    await page.locator('#driveFrame').waitFor({ state: 'hidden' })
    await page.waitForSelector('#drive', { state: 'visible' })
    await waitPaused()
    const after = await page.evaluate(() => [film.currentTime, compareFilm.currentTime])
    assert.ok(after.every((t, i) => Math.abs(t - before[i]) < 0.15))
    await page.click('.logo')
    await home(c.id)
    await page.click('.simulator')
    await page.waitForSelector('body[data-state=menu] #start')
    await page.keyboard.down('w')
    await page.waitForFunction(() => Number(document.querySelector('#speed').textContent) > 20)
    await page.keyboard.up('w')
    await page.keyboard.press('p')
    await page.click('#quit')
    await page.click('header .brand')
    await home(c.id)
    console.log(c.name, D.t.length, 'laps, fastest', fastest.toFixed(2), 'incident', location, 'OK')
  }
  await page.click('.analyst')
  await page.waitForSelector('#chooseTrack', { state: 'attached' })
  await page.selectOption('#chooseTrack', '../track-02/index.html')
  await page.waitForURL(new URL('track-02/index.html', base).href, navigation)
  await page.click('#drive')
  const iframe = page.frameLocator('#driveFrame')
  await iframe.locator('body[data-state="menu"] #start').waitFor()
  await iframe.locator('#chooseTrack').selectOption('../track-03/drive.html')
  await page.waitForURL(new URL('track-03/drive.html', base).href, navigation)
  await page.waitForSelector('body[data-state=menu] #start')
  await page.selectOption('#chooseTrack', '../analyst/drive.html')
  await page.waitForURL(new URL('analyst/drive.html', base).href, navigation)
  await page.waitForSelector('body[data-state=menu] #start')
  console.log('Track switching OK', errors)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
