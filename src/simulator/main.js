import { initStage } from './stage.js'
import { dt, Session, defaults } from './physics.js'
import { clamp, refTime, sectors, at, angle, mix, venue, isBaolong } from './track.js'
import { makeSound } from './sound.js'
import data from './calibration.json' with { type: 'json' }
import { $, drawUI, telemetry, timeFmt, signed, icon } from './ui.js'
drawUI()
// Keep legacy Baolong bests intact. Storage is otherwise shared across pages on one origin.
const prefix = 'kartlab-drive-v1-' + (isBaolong ? '' : venue + '-')
function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(prefix + key)) ?? fallback
  } catch {
    return fallback
  }
}
function write(key, value) {
  try {
    localStorage.setItem(prefix + key, JSON.stringify(value))
  } catch {}
}
const settings = read('setup', {}),
  opt = { ...defaults }
const sliders = [
  ['grip', '轮胎抓地系数 μ', 0.72, 1.25, 0.01, ''],
  ['braking', '制动减速度', 3, 6, 0.1, ' m/s²'],
  ['power', '动力输出', 75, 125, 1, '%'],
  ['steering', '转向响应', 65, 145, 5, '%'],
]
for (let [key, label, lo, hi, step, suffix] of sliders) {
  if (Number.isFinite(settings[key])) opt[key] = clamp(settings[key], lo, hi)
  const row = document.createElement('label')
  row.innerHTML =
    label +
    '<output></output><input type="range" min="' +
    lo +
    '" max="' +
    hi +
    '" step="' +
    step +
    '" id="' +
    key +
    '" aria-label="' +
    label +
    '">'
  $('sliders').append(row)
  const el = $(key)
  el.oninput = () =>
    (row.querySelector('output').value =
      Number(el.value).toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0) + suffix)
}
$('source').textContent =
  (data.excludedLaps?.length
    ? '标定已排除第 ' +
      data.excludedLaps.map((i) => i + 1).join('、') +
      ' 圈的插值数据。依据其余 ' +
      (data.lapTimeS.length - data.excludedLaps.length) +
      ' 圈、'
    : '依据车载视频的 ' + data.lapTimeS.length + ' 圈、') +
  data.all.count.toLocaleString('en-US') +
  ' 个采样点估算。峰值车速 ' +
  data.all.speedKmh.max +
  ' km/h，横向加速度绝对值的第 99 百分位为 ' +
  data.all.absLateralG.p99 +
  ' g。默认抓地系数和制动力为拟合值，低速动力和转向响应为游戏设定。'
function populate(values) {
  for (const [key] of sliders) {
    $(key).value = values[key]
    $(key).oninput()
  }
}
for (const key of ['ghost', 'line']) if (typeof settings[key] === 'boolean') opt[key] = settings[key]
const sound = makeSound()
let enabled = read('audio', true),
  view = read('camera', 0),
  stage,
  session = new Session(opt),
  state = 'loading',
  dirty = true,
  prev = 0,
  accum = 0,
  count = 0,
  goTime = 0,
  noticeUntil = 0,
  best,
  bestKey
const held = new Set(),
  panel = $('panel')
const touch = matchMedia('(pointer:coarse)').matches
const driving = () => state === 'race'
function muted() {
  sound.setEnabled(enabled)
  $('sound').innerHTML = icon(enabled ? 'audio' : 'mute')
  $('sound').setAttribute('aria-label', enabled ? '静音' : '开启声音')
  $('sound').setAttribute('aria-pressed', enabled)
}
muted()
document.body.dataset.camera = view
$('sound').onclick = () => {
  enabled = !enabled
  muted()
  if (enabled) sound.unlock()
  write('audio', enabled)
}
function refreshBest() {
  bestKey = 'best-' + sliders.map(([key]) => opt[key]).join('-')
  best = read(bestKey, Infinity)
  $('pb').hidden = !Number.isFinite(best)
  $('pb').textContent = '当前调校最佳　' + timeFmt(best)
}
refreshBest()
function syncOpts() {
  document
    .querySelectorAll('[data-toggle]')
    .forEach((b) => b.setAttribute('aria-checked', opt[b.dataset.toggle]))
}
function toggle(key) {
  opt[key] = !opt[key]
  write('setup', opt)
  syncOpts()
  dirty = true
  if (driving()) flash((key === 'ghost' ? '影子车' : '辅助走线') + (opt[key] ? '已开启' : '已关闭'))
}
document.querySelectorAll('[data-toggle]').forEach((b) => (b.onclick = () => toggle(b.dataset.toggle)))
syncOpts()
function dialog(id) {
  for (const section of panel.children) section.classList.toggle('open', section.id === id)
  panel.dataset.view = id
  if (!panel.open) panel.showModal()
  panel.scrollTop = 0
  $(id).querySelector('input,button.primary')?.focus({ preventScroll: true })
}
function clearKeys() {
  held.clear()
  document.querySelectorAll('.pressed').forEach((e) => e.classList.remove('pressed'))
}
function change(value) {
  state = value
  document.body.dataset.state = value
  dirty = true
  prev = 0
  clearKeys()
  if (value !== 'race') sound.update({ active: false })
}
function close() {
  if (panel.dataset.view === 'instructions' && state === 'pause') dialog('break')
  else if (state === 'pause') resume()
  else panel.close()
}
$('close').onclick = close
$('understand').onclick = close
panel.oncancel = (e) => {
  e.preventDefault()
  close()
}
panel.onclick = (e) => {
  if (e.target === panel) {
    const r = panel.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
  }
}
$('setup').onclick = () => {
  populate(opt)
  dialog('tuning')
}
$('restore').onclick = () => populate(defaults)
$('apply').onclick = () => {
  for (const [key] of sliders) opt[key] = Number($(key).value)
  write('setup', opt)
  refreshBest()
  panel.close()
}
$('full').hidden = !document.fullscreenEnabled
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    if (driving()) flash('当前浏览器无法切换全屏')
  }
}
document.addEventListener('fullscreenchange', () => {
  $('full').innerHTML = icon(document.fullscreenElement ? 'shrink' : 'full')
  $('full').setAttribute('aria-label', document.fullscreenElement ? '退出全屏' : '全屏')
  dirty = true
})
function flash(text, duration = 1.6) {
  $('notice').textContent = text
  noticeUntil = session.elapsed + duration
}
function display() {
  stage.render(session, state === 'menu', view, count, 1 / 60)
  if (state !== 'menu') telemetry(session, best)
  dirty = false
}
function start() {
  if (!stage) return
  sound.unlock()
  panel.close()
  session = new Session(opt)
  stage.snap()
  count = 3
  goTime = 0
  accum = 0
  earlier = null
  $('count').textContent = 3
  $('notice').textContent = ''
  $('launch').innerHTML = touch ? '按住油门，过线开始计时' : '<b>W</b> 加速，过线开始计时'
  $('launch').hidden = false
  change('race')
  sound.beep(false)
}
function pause() {
  if (!driving()) return
  change('pause')
  $('summary').textContent =
    (session.lap ? '第 ' + session.lap + ' 圈　' + timeFmt(session.time) : '发车区') +
    '　　 最佳　' +
    timeFmt(best)
  $('results').innerHTML = session.record
    .map((r, i) => {
      let deltas = ''
      for (let j = 0; j < sectors.length - 1; j++) {
        const split = r.splits[j] - (r.splits[j - 1] || 0)
        const reference =
          (j === sectors.length - 2 ? refTime : at(sectors[j + 1], 0)) - at(sectors[j], 0)
        const d = split - reference
        deltas +=
          '<div>S' + (j + 1) + '<b class="' + (d < 0 ? 'mint' : 'red') + '">' + signed(d) + '</b></div>'
      }
      return (
        '<details><summary class="line"><span>第 ' +
        (i + 1) +
        ' 圈</span><b>' +
        timeFmt(r.time) +
        '</b><span class="' +
        (r.time < refTime ? 'mint' : 'red') +
        '">' +
        signed(r.time - refTime) +
        ' s</span><span>' +
        r.peak.toFixed(1) +
        ' km/h</span></summary><div class="comparison">' +
        deltas +
        '</div><small>各段与视频第 ' +
        data.bestLap +
        ' 圈的用时差（秒）　回正 ' +
        r.resets +
        ' 次</small></details>'
      )
    })
    .reverse()
    .join('')
  dialog('break')
}
function resume() {
  if (state !== 'pause') return
  panel.close()
  sound.unlock()
  change('race')
}
function quit() {
  panel.close()
  refreshBest()
  session = new Session(opt)
  count = 0
  change('menu')
}
function reset() {
  if (!driving() || count > 0) return
  session.reset()
  earlier = null
  stage.snap()
  flash('已回正')
}
function camera() {
  view = (view + 1) % 3
  write('camera', view)
  document.body.dataset.camera = view
  dirty = true
  flash(['跟车视角', '头盔视角', '高位视角'][view], 1)
}
$('start').onclick = $('again').onclick = start
$('pause').onclick = pause
$('resume').onclick = resume
$('quit').onclick = quit
$('view').onclick = camera
$('help').onclick = $('guide').onclick = () => {
  if (driving()) pause()
  dialog('instructions')
}
window.addEventListener('resize', () => {
  dirty = true
})
window.addEventListener('blur', () => {
  clearKeys()
  pause()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
const bind = {
  ArrowUp: 'gas',
  KeyW: 'gas',
  ArrowDown: 'brake',
  KeyS: 'brake',
  Space: 'stop',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
}
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || state === 'loading') return
  // A focused course selector owns its navigation and activation keys.
  if (e.target instanceof HTMLSelectElement) return
  const key = e.code
  if (panel.open) {
    if (key === 'KeyP' && state === 'pause' && !e.repeat) resume()
    return
  }
  if (
    state === 'menu' &&
    (key === 'Enter' || key === 'Space') &&
    document.activeElement.tagName === 'BUTTON'
  )
    return
  if (bind[key] || key === 'Escape' || key === 'Enter') e.preventDefault()
  if (e.repeat) return
  if (key === 'KeyM') $('sound').click()
  if (key === 'KeyF') $('full').click()
  if (key === 'KeyH') $('help').click()
  if (state === 'menu' && ['Enter', 'Space', 'KeyW', 'ArrowUp'].includes(key)) start()
  if (!driving()) return
  if (bind[key]) held.add(key)
  if (key === 'KeyP' || key === 'Escape') pause()
  if (key === 'KeyR') reset()
  if (key === 'KeyC') camera()
  if (key === 'KeyG') toggle('ghost')
  if (key === 'KeyL') toggle('line')
})
window.addEventListener('keyup', (e) => held.delete(e.code))
for (const b of document.querySelectorAll('[data-drive]')) {
  const input = b.dataset.drive
  b.onpointerdown = (e) => {
    e.preventDefault()
    b.setPointerCapture(e.pointerId)
    if (input === 'reset') {
      reset()
      return
    }
    held.add(input)
    b.classList.add('pressed')
  }
  b.onpointerup =
    b.onpointercancel =
    b.onlostpointercapture =
      () => {
        held.delete(input)
        b.classList.remove('pressed')
      }
  b.oncontextmenu = (e) => e.preventDefault()
}
const has = (control) =>
  held.has(control) || Object.keys(bind).some((k) => bind[k] === control && held.has(k))
let suspended = false
if (parent !== window && location.hash === '#kartlab') {
  for (const link of document.querySelectorAll('.reviewLink')) {
    link.onclick = (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      e.preventDefault()
      parent.postMessage('kartlab:review', '*')
    }
  }
  window.addEventListener('message', (e) => {
    if (e.source !== parent) return
    if (e.data === 'kartlab:hide') {
      suspended = true
      clearKeys()
      pause()
    } else if (e.data === 'kartlab:show') {
      suspended = false
      dirty = true
      prev = 0
      window.focus()
    }
  })
}
let buttons = []
function controls() {
  let steer = +has('right') - has('left'),
    gas = +has('gas'),
    back = +has('brake')
  let gp
  try {
    gp = Array.from(navigator.getGamepads?.() || []).find((g) => g && g.mapping === 'standard')
  } catch {}
  if (gp) {
    const hit = (i) => gp.buttons[i]?.pressed && !buttons[i]
    if (hit(9)) {
      if (state === 'pause') resume()
      else pause()
    } else if (!panel.open && state === 'menu' && hit(0)) start()
    else if (driving()) {
      if (hit(3)) camera()
      if (hit(1)) reset()
    }
    buttons = gp.buttons.map((b) => b.pressed)
    const x = gp.axes[0]
    steer = steer || (Math.abs(x) > 0.11 ? (Math.sign(x) * (Math.abs(x) - 0.11)) / 0.89 : 0)
    gas = gas || gp.buttons[7].value
    back = back || gp.buttons[6].value
  } else buttons = []
  return { steer, gas, back: back > 0.4, brake: has('stop') ? 1 : back }
}
function event(name) {
  if (name === 'reset') {
    stage.snap()
    flash('已返回赛道')
  }
  if (name === 'start') flash('计时开始')
  if (name === 'split')
    flash(
      'S' +
        session.sector +
        '　' +
        timeFmt(session.time) +
        '　' +
        signed(session.time - at(sectors[session.sector], 0)) +
        ' s',
      2.3
    )
  if (name === 'lap') {
    const lap = session.record.at(-1),
      pb = lap.time < best
    if (pb) {
      best = lap.time
      write(bestKey, best)
    }
    flash(
      (pb ? '个人最佳' : '完成一圈') +
        '　' +
        timeFmt(lap.time) +
        '　' +
        signed(lap.time - refTime) +
        ' s',
      4
    )
    sound.beep(true)
  }
}
let earlier = null,
  slow = 0,
  quality = Math.min(devicePixelRatio || 1, 1.5)
function frame(t) {
  if (suspended) return
  const elapsed = prev ? Math.max(0, (t - prev) / 1000) : 0
  prev = t
  const cmd = controls()
  if (!driving()) {
    if (dirty) display()
    return
  }
  let elapsedSim = Math.min(0.25, elapsed)
  if (count > 0) {
    const old = Math.ceil(count)
    count -= elapsedSim
    elapsedSim = Math.max(0, -count)
    count = Math.max(0, count)
    if (old !== Math.ceil(count)) {
      sound.beep(count === 0)
      $('count').textContent = Math.ceil(count) || 'GO'
      if (count === 0) goTime = 0.78
    }
  }
  let hit = 0
  if (count === 0) {
    accum += elapsedSim
    while (accum >= dt) {
      const { x, z, yaw, distance, steer } = session.k
      earlier = { x, z, yaw, distance, steer }
      const msg = session.tick(cmd)
      if (msg === 'reset') earlier = null
      if (msg) event(msg)
      hit = Math.max(hit, session.k.hit)
      accum -= dt
    }
    if (session.elapsed > goTime) $('count').textContent = ''
    if (session.elapsed > noticeUntil) $('notice').textContent = ''
    $('launch').hidden = session.lap !== 0 || session.k.v > 1.5
  }
  const k = session.k
  sound.update({
    speed: k.v,
    throttle: k.throttle,
    brake: k.brake,
    slip: k.slip,
    curb: k.curb,
    grass: k.grass,
    active: count === 0,
  })
  if (hit > 0.05) sound.impact(hit)
  telemetry(session, best)
  const t0 = clamp(accum / dt, 0, 1),
    pose = { ...k }
  if (earlier) {
    for (const prop of ['x', 'z', 'distance', 'steer']) pose[prop] = mix(earlier[prop], k[prop], t0)
    pose.yaw = earlier.yaw + angle(k.yaw - earlier.yaw) * t0
  }
  stage.render(session, false, view, count, Math.min(elapsed, 0.1), pose)
  dirty = false
  if (elapsed > 1 / 38) slow++
  else slow = Math.max(0, slow - 1)
  if (slow > 20 && quality > 0.75) {
    quality = Math.max(0.75, quality - 0.25)
    stage.quality(quality)
    slow = 0
  }
}
initStage($('road'))
  .then((s) => {
    stage = s
    state = 'menu'
    display()
    change('menu')
    dirty = false
    if (__TEST__)
      window.driveTest = {
        get session() {
          return session
        },
        opt,
        get state() {
          return state
        },
        get count() {
          return count
        },
        stage,
        frame,
        display,
      }
    stage.renderer.setAnimationLoop(frame)
  })
  .catch((e) => {
    console.error(e)
    $('loadingText').textContent =
      '赛道载入失败。请使用支持 WebGL 2 的新版 Chrome、Edge 或 Safari 打开。'
  })
