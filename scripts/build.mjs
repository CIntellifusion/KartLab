// Build two portable HTML files. Both are safe to open using file://.
import { buildSync } from 'esbuild'
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { bends } from '../src/analyst/bends.js'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const web = 'docs/analyst'
const read = (path) => readFileSync(path, 'utf8')
const points = read(web + '/data/model.csv')
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((r) => r.split(',').map(Number))
const landmarks = bends.map(({ code, start, peak, name }) => [code, start, peak, name])
if (landmarks.length !== 14 || points.some((row) => row.length !== 9 || !row.every(Number.isFinite)))
  throw new Error('Invalid circuit reconstruction')
writeFileSync('src/simulator/track.json', JSON.stringify({ points, bends: landmarks }))
copyFileSync('src/simulator/calibration.json', web + '/data/calibration.json')
const testing = process.argv.includes('--test')
const license = read(web + '/data/three-LICENSE.txt')
function bundle(dir, entry, out) {
  const src = 'src/' + dir + '/'
  const js = buildSync({
    entryPoints: [src + entry],
    bundle: true,
    minify: true,
    format: 'iife',
    write: false,
    legalComments: 'none',
    loader: { '.glb': 'base64' },
    define: { __TEST__: String(testing) },
  }).outputFiles[0].text
  const html = read(src + 'index.src')
    .replace('__CSS__', () => read(src + 'style.css'))
    .replace('__CODE__', () => js.replace(/<\/script/gi, '<\\/script'))
    .replace('__LICENSE__', () => license)
  if (!html.includes(license) || /__CODE__|__CSS__|__LICENSE__/.test(html))
    throw new Error('Unresolved placeholders in ' + out)
  writeFileSync(out, html)
  console.log(out)
}
if (!testing) bundle('analyst', 'app.js', web + '/index.html')
bundle('simulator', 'main.js', testing ? 'src/simulator/test.html' : web + '/drive.html')
