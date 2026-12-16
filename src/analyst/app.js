import { setupDrive } from './drive.js'
import D from './d.json'
import { loadIcons, icon } from './icons.js'
import { makeStage } from './stage.js'
import { bends, bendNote } from './bends.js'
import { createTimeline } from './timeline.js'
import { setupReport } from './report.js'
loadIcons()
const $ = (id) => document.getElementById(id)
const v = $('film'),
  cv = $('compareFilm'),
  N = D.u.length - 1
const pad = (k) => String(k).padStart(2, '0')
const time = (s) => {
  const n = Math.round(s * 100)
  return pad(Math.floor(n / 6000)) + ':' + pad(Math.floor(n / 100) % 60) + '.' + pad(n % 100)
}
const get = (a, i) => {
  let x = Math.max(0, Math.min(N - 1, Math.floor(i)))
  return a[x] + (i - x) * (a[x + 1] - a[x])
}
const at = (k, i) => get(D.t[k], i),
  dur = (k) => D.cross[k + 1] - D.cross[k]
const colors = ['#55f0ca', '#f9be62', '#ff756b', '#88909f']
const motions = ['加速', '平稳', '减速', '不确定']
const best = D.best ?? 3
const alternate = best === 0 ? 1 : 0
let lap = best,
  ref = alternate,
  idx = 16,
  playing = false,
  failed = false,
  dual = false,
  repeat = false,
  lastMs = 0,
  bendIndex = 0
const stage = makeStage({ D, bends, colors, seek: locate })
const draw = createTimeline($('chart'), { D, seek: locate, colors })
const open = setupReport({
  D,
  jump: (k, i, r) => jump(k, i, r, false),
  inspect: (k, i, r) => jump(k, i, r, true),
  pause: () => play(false),
})
$('report').onclick = () => open('report')
$('info').onclick = $('mapInfo').onclick = () => open('info')
function locate(i) {
  play(false)
  seek(i)
}
function position(t) {
  const clock = D.t[lap]
  let l = 0,
    h = N
  while (h - l > 1) {
    let m = (h + l) >> 1
    if (clock[m] > t) h = m
    else l = m
  }
  return Math.max(0, Math.min(N, l + (t - clock[l]) / (clock[h] - clock[l])))
}
function syncOther(force = false) {
  if (!dual) return
  let goal = at(ref, idx),
    d = goal - cv.currentTime,
    a = Math.max(0, idx - 2),
    b = Math.min(N, idx + 2)
  if (cv.readyState >= 1) {
    if (force || (!playing && Math.abs(d) > 0.01) || (Math.abs(d) > 0.2 && !cv.seeking))
      cv.currentTime = goal
    let rate = (at(ref, b) - at(ref, a)) / (at(lap, b) - at(lap, a))
    if (playing) cv.playbackRate = Math.max(0.32, Math.min(3.8, v.playbackRate * rate + d * 1.2))
  }
  const delta = at(lap, idx) - D.cross[lap] - (goal - D.cross[ref])
  $('otherStamp').textContent = '对照 · 第 ' + pad(ref + 1) + ' 圈　原片 ' + time(goal)
  $('otherSpeed').textContent =
    D.id && D.state[ref][Math.round(idx)] === 3 ? '估速不确定' : Math.round(get(D.v[ref], idx)) + ' km/h'
  $('delta').textContent =
    (delta > 0.005 ? '+' : '') + (Math.abs(delta) < 0.005 ? 0 : delta).toFixed(2) + ' s'
  $('delta').style.color = Math.abs(delta) < 0.05 ? '#fff' : delta < 0 ? colors[0] : colors[2]
}
function showDual(value) {
  dual = value && !failed
  $('workspace').classList.toggle('isDual', dual)
  $('stage').classList.toggle('isDual', dual)
  $('mode').setAttribute('aria-pressed', dual)
  $('mode').title = dual ? '返回赛道' : '双圈画面对比'
  if (dual) {
    if (cv.readyState === 0) cv.load()
    syncOther(true)
    if (playing) cv.play().catch(() => {})
  } else cv.pause()
  refresh()
}
function refresh() {
  const j = Math.round(idx),
    s = D.state[lap][j],
    omega = get(D.omega[lap], idx)
  bendIndex = bends.findLastIndex((b) => idx >= b.start)
  const bend = bends[bendIndex]
  $('elapsed').textContent = time(at(lap, idx) - D.cross[lap])
  $('stamp').textContent = time(at(lap, idx))
  const uncertain = D.id && s === 3
  $('km').textContent = uncertain ? '—' : Math.round(get(D.v[lap], idx))
  $('motion').textContent = motions[s]
  $('motion').style.color = colors[s]
  $('direction').textContent = uncertain
    ? '不确定'
    : Math.abs(omega) < 6
      ? '近直行'
      : (Math.abs(omega) < 16 ? '微' : '') + (omega > 0 ? '右转' : '左转')
  $('turnID').textContent = bend.code
  $('turnTitle').textContent = bend.name
  $('turnNote').textContent = bendNote(lap, idx, bend)
  const seg = Math.min(
    4,
    D.edge.findLastIndex((a) => idx >= a)
  )
  $('sectorTag').textContent = 'S' + (seg + 1) + ' · ' + D.names[seg]
  $('split').textContent = '分段约 ' + D.s[lap][seg].toFixed(1) + ' s'
  draw(lap, idx, ref, dual)
  if (!dual) stage.update(lap, idx, bendIndex)
  else syncOther()
}
function seek(i, updateVideo = true) {
  idx = Math.max(0, Math.min(N, i))
  if (updateVideo && !failed && v.readyState >= 1) v.currentTime = at(lap, idx)
  refresh()
}
function play(on) {
  playing = on
  lastMs = performance.now()
  if (on && idx >= N - 0.16) seek(0)
  if (on && !failed)
    v.play().catch((e) => {
      if (e.name !== 'AbortError') play(false)
    })
  if (on && dual) cv.play().catch(() => {})
  if (!on) {
    v.pause()
    cv.pause()
    syncOther(true)
  }
  $('play').innerHTML = $('videoPlay').innerHTML = icon(on ? 'pause' : 'play')
  for (const key of ['play', 'videoPlay']) {
    $(key).setAttribute('aria-label', on ? '暂停' : '播放')
    $(key).title = on ? '暂停' : '播放'
  }
}
function jump(k, i, r, compare = dual) {
  play(false)
  let prior = lap
  lap = k
  const want = r ?? (compare ? ref : lap === best ? alternate : best)
  ref = want !== k ? want : prior !== k ? prior : k === best ? alternate : best
  $('tabs')
    .querySelectorAll('button')
    .forEach((el, j) => el.setAttribute('aria-pressed', j === k))
  const tabs = $('tabs')
  const tab = tabs.children[k]
  if (tabs.scrollWidth > tabs.clientWidth)
    tabs.scrollLeft = tab.offsetLeft - tabs.offsetLeft + (tab.offsetWidth - tabs.clientWidth) / 2
  $('lapTag').textContent = '第 ' + pad(k + 1) + ' 圈'
  $('duration').textContent = time(dur(k))
  $('maplabel').textContent = D.id ? '估算轨迹' : lap === best ? '赛道走线' : '赛道中线'
  $('ref').innerHTML = D.t
    .map((a, j) => (j === k ? '' : '<option value="' + j + '">第 ' + pad(j + 1) + ' 圈</option>'))
    .join('')
  $('ref').value = ref
  seek(i)
  if (dual !== compare) showDual(compare)
  if (dual) syncOther(true)
}
$('tabs').classList.toggle('many', D.t.length > 7)
D.t.forEach((a, k) => {
  const btn = document.createElement('button')
  btn.className = 'tab'
  btn.setAttribute(
    'aria-label',
    '第 ' + (k + 1) + ' 圈，' + dur(k).toFixed(2) + ' 秒' + (k === best ? '，最快圈' : '')
  )
  btn.title = '第 ' + (k + 1) + ' 圈 · ' + time(dur(k)) + (k === best ? ' · 最快圈' : '')
  btn.innerHTML =
    '<span class="long">第 ' +
    pad(k + 1) +
    ' 圈</span><span class="short">L' +
    pad(k + 1) +
    '</span><b>' +
    dur(k).toFixed(2) +
    '</b>' +
    (k === best ? icon('trophy') : '')
  btn.onclick = () => jump(k, idx, ref)
  $('tabs').append(btn)
})
function volume() {
  $('mute').innerHTML = icon(v.muted ? 'mute' : 'vol')
  $('mute').setAttribute('aria-label', v.muted ? '开启声音' : '静音')
  $('mute').title = $('mute').getAttribute('aria-label')
}
$('mute').onclick = () => {
  v.muted = !v.muted
  volume()
}
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else if ($('movie').requestFullscreen) await $('movie').requestFullscreen()
    else v.webkitEnterFullscreen?.()
  } catch {}
}
$('prev').onclick = () => locate(bends[(bendIndex + bends.length - 1) % bends.length].peak)
$('next').onclick = () => locate(bends[(bendIndex + 1) % bends.length].peak)
$('rate').onchange = (e) => {
  v.playbackRate = Number(e.target.value)
}
$('ref').onchange = (e) => {
  ref = Number(e.target.value)
  syncOther(true)
  refresh()
}
$('mode').onclick = () => showDual(!dual)
$('return').onclick = () => showDual(false)
$('play').onclick = v.onclick = cv.onclick = $('videoPlay').onclick = () => play(!playing)
$('restart').onclick = () => {
  seek(0)
  syncOther(true)
}
$('loop').onclick = () => {
  repeat = !repeat
  $('loop').setAttribute('aria-pressed', repeat)
}
v.addEventListener('loadedmetadata', () => seek(idx))
cv.addEventListener('loadedmetadata', () => syncOther(true))
function onError() {
  failed = true
  $('unavailable').style.display = 'block'
  $('mode').disabled = $('mute').disabled = true
  showDual(false)
}
v.addEventListener('error', onError)
document.addEventListener('keydown', (e) => {
  if (
    $('app').inert ||
    e.defaultPrevented ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    document.querySelector('dialog[open]') ||
    e.target.matches('select,input,textarea,a')
  )
    return
  if (e.code === 'Space' && e.target.tagName !== 'BUTTON') {
    e.preventDefault()
    play(!playing)
  }
  if (['ArrowLeft', 'ArrowRight'].includes(e.code)) {
    e.preventDefault()
    locate(position(at(lap, idx) + (e.code === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 5 : 0.5)))
  }
})
function tick(ms) {
  if (playing) {
    let sec = failed ? at(lap, idx) + ((ms - lastMs) * v.playbackRate) / 1000 : v.currentTime
    if (sec >= D.cross[lap + 1] - 0.008 && !v.seeking) {
      if (repeat) seek(0)
      else {
        play(false)
        seek(N)
      }
    } else if ((!v.seeking || failed) && Math.abs(sec - at(lap, idx)) > 0.002) seek(position(sec), false)
  }
  lastMs = ms
  if (!dual) stage.render()
}
play(false)
volume()
jump(lap, idx, ref)
if (v.error) onError()
stage.animate(tick)

setupDrive(() => play(false))
