import { P, at, lookup, sample, bends, refTime, bounds, isBaolong, length } from './track.js'
export const $ = (id) => document.getElementById(id)
const icons = {
  review: '<path d="M3 3v17h18M6 14l5-6 4 4 6-8"/>',
  audio: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5"/>',
  full: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5M4 15v5h5"/>',
  shrink: '<path d="M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9.3 9a2.8 2.8 0 1 1 4.3 2.4c-1 .7-1.6.9-1.6 2.3M12 17v.1"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/>',
  flag: '<path d="M3 21 6 3M6 4h16l-2 11H4"/><path d="M6 4h4l-.7 5.5H5.2zm3.3 5.5h4L12.5 15h-4zM14 4h4l-.7 5.5h-4zm3.3 5.5h4l-1 5.5h-4z" fill="currentColor" stroke="none"/>',
  fast: '<path d="M4 5 11 12 4 19M13 5l7 7-7 7" stroke-width="3.25" stroke-linecap="square" stroke-linejoin="miter"/>',
  tune: '<path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="18" r="2"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  pause: '<path d="M8.5 5v14m7-14v14" stroke-width="3.6"/>',
  camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3Z"/><circle cx="12" cy="13" r="4"/>',
  touch: '<path d="M7 13V5a2 2 0 1 1 4 0v6-2a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v5l-3 5H9l-6-7q0-3 4-1Z"/>',
  left: '<path d="M15 5l-7 7 7 7" stroke-width="3"/>',
  right: '<path d="M9 5l7 7-7 7" stroke-width="3"/>',
  reset: '<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>',
}
export const icon = (name) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
  icons[name] +
  '</svg>'
export function drawUI() {
  document.querySelectorAll('[data-icon]').forEach((o) => (o.innerHTML = icon(o.dataset.icon)))
  for (let i = 0; i < 19; i++) $('gbar').append(document.createElement('i'))
}
export const timeFmt = (s) => {
  if (s == null || !Number.isFinite(s)) return '–:––.––'
  const n = Math.round(s * 100)
  return (
    Math.floor(n / 6000) +
    ':' +
    String(Math.floor(n / 100) % 60).padStart(2, '0') +
    '.' +
    String(n % 100).padStart(2, '0')
  )
}
export const signed = (s) => (s < 0 ? '−' : '+') + Math.abs(s).toFixed(2)
const scale = Math.min(422 / bounds.w, 334 / bounds.h)
const pos = isBaolong
  ? (x, z) => [x * 2.96 + 191, z * 2.96 + 37]
  : (x, z) => [(x - bounds.x) * scale + 245, (z - bounds.z) * scale + 202]
const stripe = sample(0),
  [sx, sz] = pos(stripe.x, stripe.z)
const tx = 15 * Math.sin(stripe.yaw),
  tz = 15 * Math.cos(stripe.yaw)
const route = new Path2D()
P.forEach((p, i) => route[i ? 'lineTo' : 'moveTo'](...pos(p[2], p[3])))
function map(s) {
  const c = $('map').getContext('2d')
  c.clearRect(0, 0, 490, 404)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.lineWidth = 23
  c.strokeStyle = '#071121ca'
  c.stroke(route)
  c.lineWidth = 10
  c.strokeStyle = '#f2f5f8de'
  c.stroke(route)
  c.lineWidth = 6
  c.strokeStyle = 'white'
  c.beginPath()
  c.moveTo(sx + tx, sz - tz)
  c.lineTo(sx - tx, sz + tz)
  c.stroke()
  if (s.opt.ghost && s.lap && s.time < refTime) {
    const p = sample(lookup(s.time, 0), 0, true)
    c.beginPath()
    c.arc(...pos(p.x, p.z), 10, 0, 7)
    c.fillStyle = '#7bfaff'
    c.fill()
    c.strokeStyle = '#123345'
    c.lineWidth = 4
    c.stroke()
  }
  c.save()
  c.translate(...pos(s.k.x, s.k.z))
  c.rotate(s.k.yaw)
  c.fillStyle = '#ffda30'
  c.strokeStyle = '#101527'
  c.lineWidth = 6
  c.beginPath()
  c.moveTo(22, 0)
  c.lineTo(-16, -15)
  c.lineTo(-10, 0)
  c.lineTo(-16, 15)
  c.closePath()
  c.stroke()
  c.fill()
  c.restore()
}
let oldBend = -1
export function telemetry(s, best) {
  const k = s.k
  $('time').textContent = timeFmt(s.time)
  $('lapTitle').textContent = s.lap
    ? 'LAP ' + String(s.lap).padStart(2, '0') + '　/　S' + (s.sector + 1)
    : '发车区'
  $('best').textContent = timeFmt(best)
  $('last').textContent = timeFmt(s.record.at(-1)?.time)
  $('speed').textContent = Math.round(Math.abs(k.v) * 3.6)
  $('gear').textContent = k.v < -0.02 ? 'R' : 'D'
  $('surface').textContent =
    k.grass > 0.16 ? (isBaolong ? '草地' : '缓冲区') : k.curb > 0.1 ? '路肩' : '沥青'
  $('load').textContent = (Math.abs(k.ay) / 9.80665).toFixed(2)
  $('brake').style.transform = 'scaleX(' + k.brake + ')'
  $('gas').style.transform = 'scaleX(' + k.throttle + ')'
  $('warn').textContent = s.wrong > 0.43 ? '逆向行驶 · 请掉头' : k.grass > 0.65 ? '驶离赛道' : ''
  const bars = $('gbar').children
  for (let i = 0; i < bars.length; i++)
    bars[i].style.background =
      i < k.load * 19 - 0.2 ? (i < 14 ? '#78f5d4' : i < 17 ? '#ffda30' : '#fe6a45') : ''
  const b = (isBaolong ? k.road.u >= 590 : k.road.s > length - 7)
    ? 0
    : bends.findLastIndex((q) => k.road.u >= q[1])
  if (b !== oldBend) {
    const code = document.createElement('b')
    code.className = 'accent'
    code.textContent = bends[b][0]
    $('bend').replaceChildren(code, bends[b][3])
    oldBend = b
  }
  const delta = s.delta()
  $('gap').hidden = delta == null
  if (delta != null) {
    $('delta').textContent = signed(delta)
    $('delta').className = Math.abs(delta) < 0.01 ? '' : delta > 0 ? 'red' : 'mint'
  }
  map(s)
}
