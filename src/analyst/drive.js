// Keep both tools in the same tab. Load the game only when requested so
// opening a replay never incurs a second WebGL scene or audio context.
export function setupDrive(pauseReplay) {
  const app = document.getElementById('app')
  const link = document.getElementById('drive')
  const title = document.title
  const driveTitle = title.replace('卡丁车复盘', '模拟驾驶')
  let frame
  function sync() {
    const active = location.hash === '#drive'
    if (active) {
      pauseReplay()
      if (!frame) {
        frame = document.createElement('iframe')
        frame.id = 'driveFrame'
        frame.title = driveTitle
        frame.allowFullscreen = true
        frame.allow = 'gamepad *'
        frame.src = link.getAttribute('href') + '#kartlab'
        frame.onload = () => {
          if (!frame.hidden) frame.focus()
        }
        document.body.append(frame)
      }
    }
    app.inert = active
    document.body.classList.toggle('driving', active)
    document.title = active ? driveTitle : title
    if (!frame) return
    if (!active && document.fullscreenElement === frame) document.exitFullscreen().catch(() => {})
    frame.hidden = !active
    // Local files may have opaque origins. Only send mode changes to this
    // exact frame and process requests from its own browsing context.
    frame.contentWindow.postMessage(active ? 'kartlab:show' : 'kartlab:hide', '*')
    if (active) frame.focus()
    else link.focus({ preventScroll: true })
  }
  link.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return
    e.preventDefault()
    history.pushState({ kartlab: 'drive' }, '', '#drive')
    sync()
  })
  window.addEventListener('message', (event) => {
    if (
      !frame ||
      frame.hidden ||
      event.source !== frame.contentWindow ||
      event.data !== 'kartlab:review'
    )
      return
    if (history.state?.kartlab === 'drive') history.back()
    else {
      history.replaceState(null, '', location.href.split('#')[0])
      sync()
    }
  })
  window.addEventListener('popstate', sync)
  if (location.hash === '#drive') sync()
}
