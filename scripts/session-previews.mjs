// Capture the actual models and compare frames at a shared set of circuit indices.
import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const id = process.argv[2]
const D = JSON.parse(readFileSync('src/tracks/' + id + '/d.json'))
const track = JSON.parse(readFileSync('src/tracks/config.json')).find(t => t.id === id)
const local = 'docs/' + track.folder + '/'
const source = process.argv[3] ?? 'work/media/' + id + '.mp4'
const img = (t) =>
  'data:image/jpeg;base64,' +
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-nostdin',
    '-ss',
    String(t),
    '-i',
    source,
    '-map',
    '0:v:0',
    '-frames:v',
    '1',
    '-vf',
    'scale=768:432',
    '-q:v',
    '2',
    '-f',
    'image2pipe',
    '-c:v',
    'mjpeg',
    'pipe:1',
  ]).toString('base64')
const timer = (t) => Math.floor(t / 60) + ':' + (t % 60).toFixed(2).padStart(5, '0')
const css = `
html {color-scheme:dark;font-family:Arial,"PingFang SC",sans-serif}
body {margin:0;color:#eff4ff;background:#0d131d;padding:28px}
h1 {font-size:25px;margin:0 0 6px;letter-spacing:1.2px}
p {color:#91a2b7;margin:0 0 24px;font-size:17px}
main {display:grid;gap:16px}
figure {margin:0; background:#171f2c; border-radius:9px;overflow:hidden}
img {display:block;width:100%}
figcaption {display:flex;justify-content:space-between;align-items:center;font-size:19px; font-variant-numeric:tabular-nums;color:#aabae0;padding:12px 15px}
b {color:#77f7d6}
`
function card(t, name) {
  return `<figure><img src="${img(t)}"><figcaption><b>${name}</b><span>${timer(t)}</span></figcaption></figure>`
}
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 850 }, deviceScaleFactor: 1.35 })
  const title = track.name
  async function figure(head, sub, cols, cards, path) {
    await p.setContent(
      `<meta charset="utf-8"><style>${css}</style><h1>${title}　/　${head}</h1><p>${sub}</p><main style="grid-template-columns:repeat(${cols},1fr)">${cards.join('')}</main>`
    )
    await p.screenshot({ path: local + path, fullPage: true, quality: 91, scale: 'css' })
  }
  const gates = D.cross.map((t, i) =>
    card(t - (id === 'xingang' ? 0.38 : 0.48), '#' + (i + 1) + '　过线约 ' + timer(t))
  )
  await figure(
    '计时参照',
    '取计时位置之前的画面，右侧数字为画面在原片中的时刻。',
    gates.length === 8 ? 2 : 3,
    gates,
    'data/finish-frames.jpg'
  )
  const [first, second] = D.t.map((t, k) => ({ k, sec: t.at(-1) - t[0] })).sort((a, b) => a.sec - b.sec)
  const gain = D.s[first.k].map((x, j) => D.s[second.k][j] - x)
  const j = gain.indexOf(Math.max(...gain))
  const cards = []
  for (const f of [0.12, 0.51, 0.88]) {
    const i = Math.round(D.edge[j] * (1 - f) + D.edge[j + 1] * f)
    for (const lap of [first, second]) {
      cards.push(card(D.t[lap.k][i], 'L' + (lap.k + 1) + '　·　约 ' + Math.round(D.d[i]) + ' m'))
    }
  }
  await figure(
    'S' + (j + 1) + '　' + D.names[j] + '　走线对照',
    '左侧为最快圈，右侧为次快圈。按模型位置近似对齐，时间取自原片。',
    2,
    cards,
    'lines.jpg'
  )
  await p.goto(pathToFileURL(resolve(local + 'index.html')).href, { waitUntil: 'domcontentloaded' })
  await p.waitForFunction(
    () => document.querySelectorAll('#pins button').length > 4 && film.readyState >= 2
  )
  await p.waitForTimeout(650)
  await p.screenshot({ path: local + 'preview.jpg', quality: 93, scale: 'css' })
  await p.addStyleTag({
    content:
      '.mapTitle,.mapFooter,.camera-modes,.mapTools{display:none!important}#stage{border-radius:0;border:none;background:#121922}',
  })
  await p.locator('#stage').screenshot({ path: 'docs/assets/track-' + track.code + '-analyst.jpg', quality: 93 })
  await p.setViewportSize({ width: 1440, height: 915 })
  await p.goto(pathToFileURL(resolve(local + 'drive.html')).href)
  await p.waitForSelector('body[data-state=menu] #start')
  await p.waitForTimeout(450)
  await p.screenshot({ path: local + 'drive-preview.jpg', quality: 93, scale: 'css' })
  await p.addStyleTag({
    content:
      '#home,#tools,body[data-state=menu] #home,body:not([data-state=loading]) #tools{display:none!important}',
  })
  await p.screenshot({
    path: 'docs/assets/track-' + track.code + '-simulator.jpg',
    quality: 93,
    clip: { x: 489, y: 191, width: 944, height: 624 },
  })
  console.log('Captured ' + id)
} finally {
  await browser.close()
}
