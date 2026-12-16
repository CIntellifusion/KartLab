// Run against a local docs folder or a deployed site. Never send the recording over the network.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const input = process.argv[2] || 'docs'
const base = /^(?:https?|file):/i.test(input) ? new URL(input) : pathToFileURL(resolve(input))
if (!base.pathname.endsWith('.html')) {
  if (!base.pathname.endsWith('/')) base.pathname += '/'
  if (base.protocol === 'file:') base.pathname += 'index.html'
}
const recording = fileURLToPath(new URL('../docs/track-02/onboard.mp4', import.meta.url))

function checkGlb(data) {
  assert.equal(data.toString('ascii', 0, 4), 'glTF')
  assert.equal(data.readUInt32LE(4), 2)
  assert.equal(data.readUInt32LE(8), data.length)
  assert.equal(data.toString('ascii', 16, 20), 'JSON')
  const end = 20 + data.readUInt32LE(12)
  const gltf = JSON.parse(data.toString('utf8', 20, end))
  assert.equal(gltf.asset.version, '2.0')
  assert.ok(
    gltf.meshes.some((mesh) =>
      mesh.primitives.some((p) => gltf.accessors[p.attributes.POSITION].count > 0)
    )
  )
  assert.equal(data.toString('ascii', end + 4, end + 8), 'BIN\0')
  assert.equal(data.readUInt32LE(end), data.length - end - 8)
  assert.ok(gltf.buffers[0].byteLength > 0 && gltf.buffers[0].byteLength <= data.length - end - 8)
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: true })
  const page = await context.newPage()
  const errors = [],
    requests = []
  page.setDefaultTimeout(20000)
  page.setDefaultNavigationTimeout(45000)
  page.on('pageerror', (error) => errors.push(error.message))

  async function checkLayout() {
    for (const width of [320, 390, 820, 1050, 1440]) {
      await page.setViewportSize({ width, height: 880 })
      const content = await page.evaluate(() =>
        Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)
      )
      assert.ok(content <= width, `Page width ${content}px exceeds viewport ${width}px`)
    }
  }

  async function download(format) {
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#' + format)])
    assert.ok(file.suggestedFilename().endsWith('.' + format), file.suggestedFilename())
    return readFile(await file.path())
  }

  await page.goto(base.href)
  await page.click('.import')
  await page.waitForSelector('#pick')
  await page.waitForLoadState('load')
  await checkLayout()

  // Block HTTP(S) and disable connectivity before Chrome can access the selected file.
  await context.route(/^https?:\/\//, (route) => {
    requests.push(route.request().resourceType())
    return route.abort()
  })
  await context.setOffline(true)
  await page.setInputFiles('#file', recording)
  await page.waitForSelector('#mark:enabled')
  const seconds = page.locator('#seconds')
  for (const time of [371.62, 423.62, 474.31]) {
    await seconds.fill(String(time))
    await seconds.blur()
    await page.waitForFunction((t) => {
      const video = document.querySelector('#film')
      return !video.seeking && video.readyState >= 2 && Math.abs(video.currentTime - t) < 0.005
    }, time)
    await page.click('#mark')
  }

  assert.equal(await page.locator('#laps tr').count(), 2)
  assert.match(await page.locator('#laps .best').innerText(), /50\.69/)
  const rows = (await download('csv')).toString('utf8').trim().split(/\r?\n/)
  assert.equal(rows.length, 3)
  assert.ok(rows[0].includes(','))
  assert.match(rows[1], /\b52(?:\.0+)?\b/)
  assert.match(rows[2], /\b50\.690*\b/)
  assert.equal(await page.locator('#lap option').last().getAttribute('value'), '1')
  await page.selectOption('#lap', '1')
  await page.selectOption('#direction', '1')
  await page.fill('#meters', '638')
  await page.click('#build')
  await page.locator('#model').waitFor({ timeout: 60000 })
  const route = JSON.parse(await download('json'))
  assert.equal(route.length, 638)
  assert.ok(
    route.points.length > 3 && route.points.every((p) => p.length === 2 && p.every(Number.isFinite))
  )
  assert.deepEqual(route.points[0], route.points.at(-1))
  const length = route.points
    .slice(1)
    .reduce((sum, [x, y], i) => sum + Math.hypot(x - route.points[i][0], y - route.points[i][1]), 0)
  assert.ok(Math.abs(length - 638) < 0.1, `Unexpected circuit length ${length}`)
  checkGlb(await download('glb'))
  await checkLayout()

  await page.click('#draw')
  const path = page.locator('#path')
  await path.waitFor()
  const { width, height } = await path.boundingBox()
  for (const [u, v] of [
    [0.1, 0.3],
    [0.6, 0.1],
    [0.9, 0.5],
    [0.6, 0.9],
    [0.1, 0.7],
  ]) {
    await path.click({ position: { x: u * width, y: v * height } })
  }
  await page.click('#closeLine')
  await page.locator('#model').waitFor()
  const drawn = JSON.parse(await download('json'))
  assert.equal(drawn.method, 'manual')
  assert.deepEqual(drawn.points[0], drawn.points.at(-1))
  assert.deepEqual(requests, [], 'Network requests attempted after file selection')
  assert.deepEqual(errors, [])
  console.log('Local import OK: 2 laps, best 50.69 s, CSV, 638 m closed circuit, GLB, manual route')
} finally {
  await browser.close()
}
