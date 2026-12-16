// Keep navigation shareable and restore the active circuit after returning from a lap.
const $ = (selector) => document.querySelector(selector)
const buttons = catalog.map((c) => {
  const link = document.createElement('a')
  link.href = '#track-' + c.code
  link.dataset.track = c.id
  link.innerHTML =
    '<img aria-hidden="true" alt="" src="assets/track-' + c.code + '.svg"><span>' + c.name + '</span>'
  link.title = c.title + ' · ' + c.date
  $('#circuits').append(link)
  return link
})
function selectCircuit() {
  const hash = location.hash.slice(1)
  const selected = catalog.find((c) => hash === 'track-' + c.code || hash === c.id) || catalog[0]
  if (selected.id === hash) history.replaceState(null, '', '#track-' + selected.code)
  const { id, name, title, label, laps, length, count, clock, folder, best, code } = selected
  for (const link of buttons)
    link.setAttribute('aria-current', link.dataset.track === id ? 'page' : 'false')
  document.title = '__PROJECT__ · ' + title + ' | 赛道复盘与模拟驾驶'
  $('.kicker').lastChild.textContent = label
  $('h1').textContent = title
  document
    .querySelectorAll('dd')
    .forEach((el, i) => (el.innerHTML = [laps, length + ' <small>m</small>', count, clock][i]))
  $('.analyst').href = folder + '/index.html'
  $('.simulator').href = folder + '/drive.html'
  $('.analyst img').alt = name + ' 的重建路线和弯道标记'
  $('.simulator img').alt = '卡丁车模拟器 · ' + name
  const prefix = 'track-' + code + '-'
  $('.analyst img').src = 'assets/' + prefix + 'analyst.jpg'
  $('.simulator img').src = 'assets/' + prefix + 'simulator.jpg'
  $('.analyst p').textContent = '对照 ' + laps + ' 圈车载画面，看每个弯的走线和速度变化。'
  $('.simulator p').textContent = '在 ' + name + ' 上挑战第 ' + best + ' 圈的最快成绩。'
  $('footer a').href = folder + '/fastest-lap.mp4'
}
window.addEventListener('hashchange', selectCircuit)
selectCircuit()
