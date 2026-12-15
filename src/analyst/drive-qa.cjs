const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const path = require('node:path'),
  { pathToFileURL } = require('node:url')
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const url = process.argv[2]?.startsWith('http')
    ? process.argv[2]
    : pathToFileURL(
        path.resolve(process.argv[2] || path.join(__dirname, '../../docs/analyst/index.html'))
      ).href
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 850 } })
    p.setDefaultTimeout(11000)
    let errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 400))
    })
    p.on('request', (r) => {
      if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== new URL(url).origin)
        errors.push(r.url())
    })
    await p.goto(url, { waitUntil: 'domcontentloaded' })
    await p.waitForFunction(() => film.readyState >= 2 && film.currentTime > 250)
    await p.waitForTimeout(480)
    await p.screenshot({ path: '/tmp/kl-combined.jpg', quality: 94 })
    const game = p.frameLocator('#driveFrame')
    const checkWidth = async () => {
      for (let [width, height] of [
        [1440, 850],
        [981, 755],
        [825, 655],
        [620, 744],
        [462, 900],
        [390, 844],
        [340, 800],
        [320, 670],
      ]) {
        await p.setViewportSize({ width, height })
        const [over, overlap] = await p.evaluate(() => {
          const rect = (s) => document.querySelector(s).getBoundingClientRect()
          return [
            document.querySelector('#head').scrollWidth - innerWidth,
            rect('.head-brand').right - rect('.head-meta').left,
          ]
        })
        assert.ok(
          over < 1 && overlap <= 0,
          'Analysis header overflow ' + width + ': ' + over + ' / ' + overlap
        )
      }
      await p.setViewportSize({ width: 1440, height: 850 })
    }
    await checkWidth()
    await p.click('#tabs button:nth-child(2)')
    await p.click('#next')
    await p.click('#mode')
    await p.selectOption('#ref', '4')
    await p.click('#play')
    await p.waitForFunction(() => !film.paused)
    await p.click('#drive')
    await game.locator('#start').waitFor()
    const read = () =>
      p.evaluate(() => [
        lapTag.textContent,
        turnID.textContent,
        elapsed.textContent,
        document.querySelector('#mode').getAttribute('aria-pressed'),
        document.querySelector('#ref').value,
        film.paused,
        compareFilm.paused,
      ])
    const first = await read()
    console.log('Before', first)
    assert.ok(first[5] && first[6])
    await p.waitForTimeout(300)
    await p.screenshot({ path: '/tmp/kl-game.jpg', quality: 94 })
    for (let width of [1440, 1050, 845, 820, 640, 476, 390, 360, 320]) {
      await p.setViewportSize({ width, height: width > 600 ? 720 : 844 })
      const overlap = await game
        .locator('#tools')
        .evaluate(
          (el) =>
            document.querySelector('header').getBoundingClientRect().right -
            el.getBoundingClientRect().left
        )
      assert.ok(overlap <= 0, 'Game header overlap ' + width + ': ' + overlap)
    }
    await p.setViewportSize({ width: 1200, height: 770 })
    await game.locator('#review').click()
    await p.waitForSelector('#drive', { state: 'visible' })
    console.log('Returned', await read())
    assert.deepEqual(await read(), first)
    await p.click('#drive')
    await game.locator('#start').click()
    await p.keyboard.down('w')
    await game.locator('#speed').evaluate(async (el) => {
      for (let i = 0; i < 65 && Number(el.textContent) < 9; i++)
        await new Promise((r) => setTimeout(r, 100))
    })
    assert.ok(Number(await game.locator('#speed').innerText()) > 6)
    await p.keyboard.up('w')
    await p.keyboard.press('Escape')
    await game.locator('#break .reviewLink').click()
    await p.waitForSelector('#drive', { state: 'visible' })
    assert.deepEqual(await read(), first)
    await p.click('#drive')
    await game.locator('#resume').waitFor()
    await game.locator('#resume').click()
    await p.goBack()
    await p.waitForSelector('#drive', { state: 'visible' })
    await p.goForward()
    await game.locator('#resume').waitFor()
    console.log('Pause and back/forward OK')
    await game.locator('#quit').click()
    await game.locator('#review').click()
    await p.click('#return')
    await p.click('#play')
    await p.waitForFunction(() => !film.paused)
    await p.click('#play')
    await p.reload({ waitUntil: 'domcontentloaded' })
    await p.goto(url + '#drive', { waitUntil: 'domcontentloaded' })
    await game.locator('#review').click()
    await p.waitForSelector('#drive', { state: 'visible' })
    console.log('Deep link OK', errors)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
