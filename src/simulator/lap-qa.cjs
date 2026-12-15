// Launch the test bundle, use real key events and accelerate the animation
// clock. Render at checkpoints, checking for splits and best lap persistence.
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const { tmpdir } = require('node:os')
const screenshot = (name) => path.join(tmpdir(), name + '.jpg')
;(async () => {
  const { keys } = await import('./test-driver.js')
  const { Session } = await import('./physics.js')
  const s = new Session(),
    cmds = []
  for (let i = 0; i < 1500 && s.record.length < 2; i++) {
    const cmd = keys(s.k)
    cmds.push(cmd)
    for (let j = 0; j < 12; j++) s.tick(cmd)
  }
  const b = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const page = await b.newPage({ viewport: { width: 1440, height: 850 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(pathToFileURL(path.resolve(__dirname, 'test.html')).href)
    const ready = () => page.waitForFunction(() => window.driveTest)
    await ready()
    await page.evaluate(() => {
      driveTest.stage.renderer.setAnimationLoop(null)
      window.draw = driveTest.stage.render
      driveTest.stage.render = () => {}
    })
    await page.click('#start')
    await page.evaluate(() => {
      for (let i = 0; i <= 30; i++) driveTest.frame(100 * (i + 1))
    })
    let offset = 0
    for (const [next, label] of [
      [98, 't1'],
      [411, 't7'],
      [815, 't3'],
      [cmds.length, 'two'],
    ]) {
      const report = await page.evaluate(
        ({ cmds, offset }) => {
          const key = (down, code) =>
            window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
          for (let [n, cmd] of cmds.entries()) {
            key(cmd.gas, 'KeyW')
            key(cmd.brake, 'Space')
            key(cmd.steer === -1, 'KeyA')
            key(cmd.steer === 1, 'KeyD')
            driveTest.frame((32 + offset + n) * 100)
          }
          const s = driveTest.session
          driveTest.stage.snap()
          draw(s, false, 0, 0, 1 / 60)
          return {
            lap: s.lap,
            time: s.time,
            s: s.k.road.s,
            times: s.record.map((r) => r.time),
            best: document.querySelector('#best').textContent,
          }
        },
        { cmds: cmds.slice(offset, next), offset },
      )
      offset = next
      console.log(label, report)
      await page.screenshot({ path: screenshot('sim-' + label), quality: 95 })
      if (label === 'two') assert.equal(report.lap, 3)
    }
    await page.keyboard.press('p')
    await page.locator('summary').first().click()
    assert.equal(await page.locator('details[open] .comparison b').count(), 5)
    const best = await page.locator('#best').textContent()
    assert.ok(best.startsWith('1:00'))
    await page.screenshot({ path: screenshot('sim-results'), quality: 95 })
    await page.reload()
    await ready()
    assert.ok((await page.locator('#pb').innerText()).includes(best))
    console.log('Splits and PB OK', best)
    assert.deepEqual(errors, [])
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
