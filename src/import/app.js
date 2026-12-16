import { sample } from './sample.js'
import { estimate } from './estimate.js'
import { createScene } from './scene.js'

const $ = (id) => document.getElementById(id)
const film = $('film')
const position = $('seconds')
const status = $('status')
const defaultStatus = status.textContent
const message = $('message')
const instructions = message.textContent
const path = $('path')
const demo = $('demo')
const fixed = (n) => n.toFixed(2)
const clock = (n) => Math.floor(n / 60) + ':' + fixed(n % 60).padStart(5, '0')
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
let source,
  marks = [],
  laps = [],
  stopAt,
  request,
  job,
  scene,
  route,
  anchors = []
let fastest = Infinity

// Only the optional, public example is fetched. Files selected by the visitor
// remain local Blob URLs. Exports omit file names, camera metadata and frames.
demo.hidden = location.protocol === 'file:'
demo.onclick = async () => {
  request = new AbortController()
  const pending = request
  demo.disabled = true
  message.textContent = '正在加载赛道 02 的最快圈示例…'
  try {
    const response = await fetch('../track-02/fastest-lap.mp4', { signal: pending.signal })
    if (!response.ok) throw new Error()
    const clip = await response.blob()
    if (request === pending) openClip(clip, true)
  } catch {
    if (request === pending) message.textContent = '示例加载失败，请重试或选择本地视频。'
  } finally {
    demo.disabled = false
  }
}
$('pick').onclick = $('replace').onclick = () => $('file').click()
$('file').onchange = () => {
  const file = $('file').files[0]
  if (file) openClip(file)
  $('file').value = ''
}
const drop = $('drop')
drop.ondragover = (e) => {
  e.preventDefault()
  drop.classList.add('over')
}
drop.ondragleave = () => drop.classList.remove('over')
drop.ondrop = (e) => {
  e.preventDefault()
  drop.classList.remove('over')
  if (e.dataTransfer.files[0]) openClip(e.dataTransfer.files[0])
}
function openClip(blob, example = false) {
  request?.abort()
  request = null
  demo.disabled = false
  stopAt = null
  film.pause()
  marks = []
  renderLaps()
  $('controls').disabled = true
  $('meters').value = ''
  $('direction').value = '1'
  message.textContent = '正在打开视频…'
  film.onloadedmetadata = () => {
    if (!film.videoWidth || !Number.isFinite(film.duration)) return film.onerror()
    film.hidden = false
    $('empty').hidden = true
    $('replace').hidden = false
    $('controls').disabled = false
    position.max = film.duration
    message.textContent = instructions
    if (example) {
      marks = [0, Math.min(50.69, film.duration)]
      $('meters').value = '638'
      message.textContent = '赛道 02 示例已标出首尾两次过线。点击「生成 3D 草图」查看路线。'
      renderLaps()
    }
  }
  film.onerror = () => {
    $('controls').disabled = true
    film.hidden = $('replace').hidden = true
    $('empty').hidden = false
    message.textContent = '浏览器无法解码这个视频。请转为 MP4（H.264）后重试。'
    marks = []
    renderLaps()
  }
  if (source) URL.revokeObjectURL(source)
  source = URL.createObjectURL(blob)
  film.src = source
}
function seek(t) {
  stopAt = null
  film.pause()
  film.currentTime = clamp(t, 0, film.duration)
  position.value = fixed(film.currentTime)
}
function sync() {
  if (stopAt != null && film.currentTime >= stopAt) seek(stopAt)
  if (document.activeElement !== position) position.value = fixed(film.currentTime)
  if (route) scene?.move((film.currentTime - route.start) / (route.end - route.start))
}
film.ontimeupdate = film.onseeked = sync
film.onpause = () => {
  if (film.paused) stopAt = null
}
position.onfocus = () => film.pause()
position.onchange = () =>
  seek(Number.isFinite(position.valueAsNumber) ? position.valueAsNumber : film.currentTime)
position.onkeydown = (e) => {
  if (e.key === 'Enter') position.blur()
}
$('back').onclick = () => seek(film.currentTime - 0.05)
$('next').onclick = () => seek(film.currentTime + 0.05)
$('mark').onclick = () => {
  const time = Number(fixed(film.currentTime))
  if (marks.some((t) => Math.abs(t - time) < 0.001)) {
    message.textContent = '这个时间已经标记过了。请移到下一次过线。'
    return
  }
  marks.push(time)
  marks.sort((a, b) => a - b)
  message.textContent = instructions
  renderLaps()
}
window.addEventListener('keydown', (e) => {
  if (
    e.key.toLowerCase() === 'm' &&
    !e.repeat &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    !e.target.matches('input,select')
  ) {
    e.preventDefault()
    $('mark').click()
  }
})
async function replay({ start, end }) {
  seek(start)
  stopAt = end
  try {
    await film.play()
  } catch {
    message.textContent = '已定位到圈首。请点击视频播放。'
  }
}
function button(label, fn, aria) {
  const b = document.createElement('button')
  b.textContent = label
  b.onclick = fn
  if (aria) b.setAttribute('aria-label', aria)
  return b
}
function renderLaps() {
  clearResult()
  $('markers').replaceChildren()
  marks.forEach((time, i) => {
    const marker = document.createElement('span')
    marker.append(
      button(fixed(time) + ' s', () => seek(time)),
      button(
        '×',
        () => {
          marks.splice(i, 1)
          renderLaps()
        },
        '删除 ' + fixed(time) + ' 秒标记'
      )
    )
    $('markers').append(marker)
  })
  laps = marks
    .slice(1)
    .map((end, i) => ({ start: marks[i], end, seconds: Number(fixed(end - marks[i])) }))
  fastest = Math.min(...laps.map((l) => l.seconds))
  const best = laps.findIndex((l) => l.seconds === fastest)
  $('summary').textContent = laps.length
    ? laps.length + ' 个完整圈　·　最快 L' + (best + 1) + '　' + clock(fastest)
    : marks.length
      ? '已标记一次。请再标记下一次过线。'
      : '相邻两次过线组成一个完整圈。'
  $('csv').disabled = $('options').disabled = !laps.length
  $('laps').replaceChildren()
  $('lap').replaceChildren()
  if (!laps.length) $('lap').add(new Option('等待标记', ''))
  laps.forEach((lap, i) => {
    const row = $('laps').insertRow()
    if (lap.seconds === fastest) row.className = 'best'
    row.insertCell().textContent = 'L' + (i + 1)
    row.insertCell().textContent = clock(lap.seconds)
    row.insertCell().textContent =
      lap.seconds === fastest ? '最快' : '+' + fixed(lap.seconds - fastest) + ' s'
    const play = button('回放', () => replay(lap), '回放第 ' + (i + 1) + ' 圈')
    play.className = 'text'
    row.insertCell().append(play)
    $('lap').add(new Option('第 ' + (i + 1) + ' 圈', i, false, i === best))
  })
}
function download(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
$('csv').onclick = () => {
  const rows = laps.map(({ start, end, seconds }, i) =>
    [i + 1, fixed(start), fixed(end), fixed(seconds), fixed(seconds - fastest)].join(',')
  )
  rows.unshift('lap,start_s,end_s,lap_s,delta_best_s')
  download(new Blob([rows.join('\r\n') + '\r\n'], { type: 'text/csv' }), 'laps.csv')
}

function clearResult() {
  job?.abort()
  job = null
  route = null
  anchors = []
  $('result').hidden = $('cancel').hidden = true
  $('options').disabled = !laps.length
  status.textContent = defaultStatus
}
$('cancel').onclick = clearResult
$('options').onchange = clearResult
function settings() {
  if (!$('meters').reportValidity()) return
  const lap = Number($('lap').value)
  const { start, end } = laps[lap]
  const length = $('meters').valueAsNumber || null
  return {
    lap: lap + 1,
    start,
    end,
    length,
    units: length ? 'm' : 'normalized',
    direction: Number($('direction').value),
  }
}
$('build').onclick = async () => {
  const options = settings()
  if (!options) return
  clearResult()
  const task = (job = new AbortController())
  $('options').disabled = true
  $('cancel').hidden = false
  film.pause()
  status.textContent = '正在读取本地画面…'
  try {
    const frames = await sample(
      source,
      options.start,
      options.end,
      task.signal,
      (p) => (status.textContent = '正在采样第 ' + options.lap + ' 圈　' + p + '%')
    )
    status.textContent = '正在估算方向变化并校正闭合误差…'
    await new Promise((resolve) => setTimeout(resolve, 30))
    task.signal.throwIfAborted()
    const { points, quality } = estimate(frames, options)
    display({ ...options, method: 'optical-flow', points, quality })
  } catch (error) {
    if (!task.signal.aborted) status.textContent = error.message
  } finally {
    if (task === job) {
      job = null
      $('options').disabled = false
      $('cancel').hidden = true
    }
  }
}

function display(data) {
  route = data
  const manual = data.method === 'manual'
  $('result').hidden = $('exports').hidden = $('model').hidden = false
  $('drawing').hidden = path.hidden = true
  $('resultTitle').textContent = '第 ' + data.lap + ' 圈　/　' + (manual ? '手绘路线' : '光流估算')
  $('quality').textContent = data.quality + (data.length ? '' : ' · GLB 示意周长设为 500 米')
  $('hint').textContent =
    '拖动旋转，滚轮或双指缩放。光点按' +
    (manual ? '匀速假设' : '估算位置') +
    '移动，实际走线以录像为准。'
  $('glb').disabled = false
  try {
    scene ??= createScene($('model'))
    scene.show(data.points, { length: data.length })
  } catch {
    $('model').hidden = $('glb').disabled = true
    path.hidden = false
    paint(data.points)
    $('hint').textContent = '当前设备未能启动 3D 预览，已切换至俯视图。可导出 JSON。'
  }
  status.textContent = '已生成草图。请核对弯向与地标，偏差过大时可手动画线。'
  seek(data.start)
  $('result').scrollIntoView({ block: 'nearest' })
}
$('replay').onclick = () => replay(route)
$('json').onclick = () =>
  download(
    new Blob([JSON.stringify({ ...route, crossings: marks }, null, 2)], { type: 'application/json' }),
    'track.json'
  )
$('glb').onclick = async () => {
  const current = route
  $('glb').disabled = true
  try {
    const blob = await scene.exportGlb()
    if (route === current) download(blob, 'track.glb')
  } catch {
    if (route === current) $('hint').textContent = 'GLB 导出失败，可先保存 JSON。'
  } finally {
    if (route === current) $('glb').disabled = false
  }
}

function paint(points) {
  const ctx = path.getContext('2d')
  ctx.clearRect(0, 0, path.width, path.height)
  ctx.fillStyle = '#354955'
  for (let x = 0; x < path.width; x += 30)
    for (let y = 0; y < path.height; y += 30) ctx.fillRect(x, y, 2, 2)
  if (!points.length) return
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1])
  const x0 = Math.min(...xs),
    y0 = Math.min(...ys)
  const scale = Math.min(1120 / (Math.max(...xs) - x0), 460 / (Math.max(...ys) - y0))
  const pts = route ? points.map(([x, y]) => [40 + (x - x0) * scale, 40 + (y - y0) * scale]) : points
  ctx.lineWidth = 6
  ctx.strokeStyle = '#66f4d3'
  ctx.beginPath()
  for (const [x, y] of pts) ctx.lineTo(x, y)
  ctx.stroke()
  pts.forEach(([x, y], i) => {
    ctx.fillStyle = i ? '#66f4d3' : '#ffda30'
    if (!route || i === 0) {
      ctx.beginPath()
      ctx.arc(x, y, i ? 6 : 10, 0, 2 * Math.PI)
      ctx.fill()
    }
  })
}
$('draw').onclick = () => {
  if (!settings()) return
  clearResult()
  $('result').hidden = $('drawing').hidden = path.hidden = false
  $('exports').hidden = $('model').hidden = true
  $('resultTitle').textContent = '手动画线'
  $('quality').textContent = '从起点开始，按行驶顺序点击下方网格添加路线点。弯道处多点几次。'
  $('hint').textContent = '至少标出三个点，最后点击「闭合路线」。行驶方向按落点顺序确定。'
  paint(anchors)
  $('result').scrollIntoView({ block: 'nearest' })
}
path.onclick = (e) => {
  if (route) return
  const r = path.getBoundingClientRect()
  const p = [
    ((e.clientX - r.left) * path.width) / r.width,
    ((e.clientY - r.top) * path.height) / r.height,
  ]
  if (anchors.every(([x, y]) => Math.hypot(p[0] - x, p[1] - y) > 4)) anchors.push(p)
  paint(anchors)
}
$('undo').onclick = () => {
  anchors.pop()
  paint(anchors)
}
$('closeLine').onclick = () => {
  const options = settings()
  if (!options) return
  const closed = [...anchors, anchors[0]]
  const arc = [0]
  let area = 0
  anchors.forEach(([x, y], i) => {
    const [u, v] = closed[i + 1]
    area += x * v - y * u
    arc.push(arc[i] + Math.hypot(x - u, y - v))
  })
  if (anchors.length < 3 || Math.abs(area) < 100) {
    $('hint').textContent = '请至少标出三个不在同一直线上的点，避免交叉。'
    return
  }
  const scale = (options.length ?? 1) / arc.at(-1)
  const n = Math.max(360, anchors.length * 3)
  let j = 1
  const points = Array.from({ length: n }, (_, i) => {
    const d = (i * arc.at(-1)) / n
    while (arc[j] < d) j++
    const t = (d - arc[j - 1]) / (arc[j] - arc[j - 1])
    return closed[j - 1].map((x, k) => (x + (closed[j][k] - x) * t - closed[0][k]) * scale)
  })
  points.push(points[0])
  display({
    ...options,
    direction: Math.sign(area),
    method: 'manual',
    points,
    quality:
      '手绘轮廓，按等距点回放' + (options.length ? ' · 全长 ' + options.length + ' 米' : ' · 无标尺'),
  })
}
