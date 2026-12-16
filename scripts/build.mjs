// One directory per recording, with all application code and 3D data inlined.
// Keep the original analyst/ URLs stable and support offline file:// use.
import { build } from 'esbuild'
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bends } from '../src/analyst/bends.js'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const read = (path) => readFileSync(path, 'utf8')
const json = (path) => JSON.parse(read(path))
const catalog = json('src/tracks/config.json')
const { name } = json('src/brand.json')
const label = name.replace(/ Lab$/, ' <em>Lab</em>')
const wordmark = `<svg viewBox="0 0 41 30" aria-hidden="true"><path d="M0 27 16 3h6L6 27Z" fill="currentColor"/><path d="M10 27 26 3h7L17 27ZM31.5 9.7 41 27h-8.5l-5.6-10Z" fill="var(--brand-accent)"/></svg><strong class="wordmark">${label}</strong>`
function brand(html) {
  return html.replaceAll('__PROJECT__', name).replaceAll('__WORDMARK__', wordmark)
}
const testing = process.argv.includes('--test')
const only = process.argv.find((x) => x.startsWith('--track='))?.split('=')[1]
const license = read('docs/analyst/data/three-LICENSE.txt')
const laptime = (sec) => {
  const cs = Math.round(sec * 100)
  return Math.floor(cs / 6000) + ':' + ((cs % 6000) / 100).toFixed(2).padStart(5, '0')
}
if (
  new Set(catalog.map((c) => c.id)).size !== catalog.length ||
  (only && !catalog.find((c) => c.id === only))
)
  throw new Error('Invalid circuit selection')
const summaries = []
for (const track of catalog) {
  const { id, folder } = track
  const original = id === 'baolong'
  if ((only && id !== only) || (testing && !only && !original)) continue
  const src = 'src/tracks/' + id
  const web = 'docs/' + folder
  mkdirSync(web + '/data', { recursive: true })
  const D = json(original ? 'src/analyst/d.json' : src + '/d.json')
  const turns = D.bends ?? bends
  const laps = D.t.length
  const durations = D.t.map((_, i) => D.cross[i + 1] - D.cross[i])
  const record = Math.min(...durations)
  const best = durations.indexOf(record) + 1
  const length = Math.round(D.d.at(-1))
  const clock = laptime(record)
  const count = turns.length - 1
  const date = track.date.replaceAll('-', '.')
  summaries.push({ ...track, length, clock, count, laps, best })
  if (original) {
    const points = read(web + '/data/model.csv')
      .trim()
      .split(/\r?\n/)
      .slice(1)
      .map((r) => r.split(',').map(Number))
    const landmarks = bends.map(({ code, start, peak, name }) => [code, start, peak, name])
    if (points.some((row) => row.length !== 9 || !row.every(Number.isFinite)))
      throw new Error('Invalid model')
    writeFileSync('src/simulator/track.json', JSON.stringify({ points, bends: landmarks }))
  }
  const xs = D.ctr.map((p) => p[0]),
    zs = D.ctr.map((p) => p[1])
  const x0 = Math.min(...xs),
    z0 = Math.min(...zs)
  const w = Math.max(...xs) - x0,
    h = Math.max(...zs) - z0
  const ratio = Math.min(65 / w, 39 / h)
  const path = D.ctr
    .filter((_, j) => j % 3 === 0)
    .map(([x, z]) =>
      [(36 + (x0 + w / 2 - x) * ratio).toFixed(1), (23 + (z0 + h / 2 - z) * ratio).toFixed(1)].join(',')
    )
    .join(' ')
  writeFileSync(
    'docs/assets/' + id + '.svg',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 46"><path d="M' +
      path +
      ' Z" stroke="#eaf5ff" fill="none" stroke-width="2.5" stroke-linejoin="round"/></svg>'
  )
  const root = original ? 'src/simulator' : src
  const sim = json(root + '/track.json')
  if (
    sim.points.length !== D.ctr.length ||
    sim.bends.length !== turns.length ||
    Math.abs(sim.points.at(-1)[0] - record) > 0.02 ||
    D.edge.length !== 6 ||
    D.t.some(
      (row, k) =>
        Math.abs(row[0] - D.cross[k]) > 0.01 ||
        Math.abs(row.at(-1) - D.cross[k + 1]) > 0.01 ||
        row.some((v, i) => !Number.isFinite(v) || (i && v <= row[i - 1]))
    )
  )
    throw new Error('Inconsistent reconstruction: ' + id)
  copyFileSync(root + '/calibration.json', web + '/data/calibration.json')
  async function bundle(app, entry, out) {
    const isGame = app === 'simulator'
    const target = isGame ? 'drive.html' : 'index.html'
    const selector =
      '<select id="chooseTrack" aria-label="切换赛道">' +
      catalog
        .map(
          (c) =>
            '<option value="../' +
            c.folder +
            '/' +
            target +
            '"' +
            (id === c.id ? ' selected' : '') +
            '>' +
            c.name +
            ' · ' +
            c.date +
            '</option>'
        )
        .join('') +
      '</select>'
    const selectorCss = `
      .circuit-select { position:relative; cursor:pointer }
      .circuit-select:after { content:''; width:6px; height:6px; transform:translateY(-2px) rotate(45deg); border-right:1.6px solid; border-bottom:1.6px solid; margin-left:3px }
      .circuit-select:focus-within { outline:2px solid currentColor; outline-offset:4px }
      .circuit-select:hover { color:${isGame ? '#ffde39' : '#61f4d4'} }
      #chooseTrack { opacity:0; cursor:pointer; position:absolute; inset:0; width:100%; height:100%; margin:0 }
      @media (min-width:651px) and (max-width:980px){.location.circuit-select {font-size:12px; letter-spacing:0; padding-left:12px}}
    `
    const switcher = `
      document.getElementById('chooseTrack').addEventListener('change', e => {
        const next = new URL(e.target.value, location.href)
        e.target.value = '../${folder}/${target}'
        window.top.location.href = next.href
      })
    `
    const dir = 'src/' + app + '/'
    const js = (
      await build({
        entryPoints: [dir + entry],
        bundle: true,
        minify: true,
        format: 'iife',
        write: false,
        legalComments: 'none',
        loader: { '.glb': 'base64' },
        define: { __TEST__: String(testing), __TRACK__: JSON.stringify(track) },
        plugins: original
          ? []
          : [
              {
                name: 'circuit-data',
                setup(builder) {
                  builder.onResolve({ filter: /^\.\/(d|track|calibration)\.json$/ }, (args) => ({
                    path: resolve(src, args.path),
                  }))
                  builder.onResolve({ filter: /^\.\/(bends|baolong-report)\.js$/ }, (args) => ({
                    path: resolve(
                      'src/analyst',
                      args.path.includes('report') ? 'session-report.js' : 'session-bends.js'
                    ),
                  }))
                  builder.onResolve({ filter: /baolong\.glb$/ }, () => ({
                    path: resolve(web, id + '.glb'),
                  }))
                },
              },
            ],
      })
    ).outputFiles[0].text
    let html = brand(read(dir + 'index.src'))
    if (!original)
      html = html
        .replaceAll('深圳宝龙竞速', track.title)
        .replaceAll('2026.12.13', date)
        .replaceAll(
          '深圳 · 宝龙竞速卡丁车公园',
          track.name + ' · ' + date + (track.temporaryName ? ' · 场名待确认' : '')
        )
        .replaceAll('深圳宝龙卡丁车赛道', track.name + '卡丁车赛道')
        .replaceAll('宝龙<em>竞速</em>', track.name + '<em>竞速</em>')
        .replaceAll('宝龙', track.name)
        .replaceAll('第 4 圈', '第 ' + best + ' 圈')
        .replace('797 <small>', length + ' <small>')
        .replace('弯道组<strong>13', '弯道组<strong>' + count)
        .replaceAll('1:00.38', clock)
    html = html.replace(
      isGame
        ? /<span class="location">([^<]*<i[^>]+><\/i>[^<]+)<\/span>/
        : /<span class="hgroup">(<i data-icon="helmet"><\/i>[^<]+)<\/span>/,
      (_, label) =>
        '<span class="' +
        (isGame ? 'location' : 'hgroup') +
        ' circuit-select">' +
        label +
        selector +
        '</span>'
    )
    if (!html.includes('id="chooseTrack"')) throw new Error('Missing circuit selector: ' + id)
    html = html
      .replaceAll('../index.html', '../index.html#' + id)
      .replace('__CSS__', () => read(dir + 'style.css') + selectorCss)
      .replace('__CODE__', () => switcher + ';' + js.replace(/<\/script/gi, '<\\/script'))
      .replace('__LICENSE__', () => license)
    if (!html.includes(license) || /__CODE__|__CSS__|__LICENSE__/.test(html))
      throw new Error('Unresolved placeholders in ' + out)
    writeFileSync(out, html)
    console.log(out)
  }
  if (!testing) await bundle('analyst', 'app.js', web + '/index.html')
  await bundle('simulator', 'main.js', testing ? 'src/simulator/test.html' : web + '/drive.html')
}
if (!testing && !only) {
  const { outputFiles } = await build({
    entryPoints: ['src/import/app.js'],
    bundle: true,
    write: false,
    format: 'iife',
    target: 'es2022',
    minify: true,
  })
  const importer = brand(read('src/import/index.src'))
    .replace('__CSS__', () => read('src/import/style.css'))
    .replace('__LICENSE__', () => license)
    .replace('__CODE__', () => outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))
  mkdirSync('docs/import', { recursive: true })
  writeFileSync('docs/import/index.html', importer)
  console.log('docs/import/index.html')
  const home = read('src/tracks/home.src')
    .replace('__VERSION__', json('package.json').version)
    .replace('__ARCHIVE__', name.replaceAll(' ', '-'))
    .replace('__CATALOG__', () => JSON.stringify(summaries))
    .replace('__HOME__', () => read('src/tracks/home.js'))
  writeFileSync('docs/index.html', brand(home))
  console.log('docs/index.html')
}
