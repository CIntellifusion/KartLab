import { contents } from './baolong-report.js'
// Two views of the same native modal. All lap indices passed to the viewer are zero-based.
const reportStyles = `
dialog.kl-report {
  --kl-fg:#eef2f8; --kl-muted:#a3aabd; --kl-text:#cbd2e0; --kl-line:#292e3c; --kl-ink:#10131c; --kl-mint:#62efd0;
  width:min(900px,calc(100vw - 32px));max-width:none;max-height:min(90vh,1050px);
  max-height:min(90dvh,1050px);margin:auto;padding:0;color:var(--kl-fg);
  background:var(--kl-ink);border:1px solid #32394b;box-shadow:0 28px 100px #0009;
  border-radius:16px;font:14px/1.65 "PingFang SC","Microsoft YaHei",sans-serif;
  font-variant-numeric:tabular-nums;overflow:hidden;overscroll-behavior:contain;
}
dialog.kl-report[open]{display:flex;flex-direction:column}
.kl-report::backdrop{background:#04070cbe;backdrop-filter:blur(7px)}
.kl-report *{box-sizing:border-box}
.kl-report :is(h2,h3,p,figure){margin:0}
.kl-report :is(button,a){font:inherit;text-decoration:none;cursor:pointer;white-space:normal;touch-action:manipulation}
.kl-report :is(button,a):focus-visible{outline:2px solid var(--kl-mint);outline-offset:-2px;border-radius:5px}
.kl-report button{color:inherit;background:none;border:0;padding:0}
.kl-report a{color:var(--kl-mint)}
.kl-report a:hover{text-decoration:underline}
.kl-report .kl-top{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 24px;border-bottom:1px solid var(--kl-line);background:#141824}
.kl-report h2{font-size:19px;font-weight:620;line-height:1.35}
.kl-report h3{font-size:16px;font-weight:600;margin:0 0 6px}
.kl-report .kl-top small{font-size:12px;color:var(--kl-muted);margin-left:12px}
.kl-report .kl-tools{display:flex;gap:12px;align-items:center;flex:none}
.kl-report button.kl-other{color:var(--kl-text);font-size:13px;padding:6px 9px;border-radius:6px}
.kl-report .kl-close{display:grid;place-items:center;min-width:34px;min-height:34px;color:var(--kl-text);border-radius:6px}
.kl-report .kl-tools button:hover{background:#252a38;color:var(--kl-mint)}
.kl-report .kl-body{min-width:0;overflow:auto;overscroll-behavior:contain;scrollbar-color:#3b4155 transparent;padding:24px 26px 18px}
.kl-report .kl-body p{color:var(--kl-text);line-height:1.8}
.kl-report .kl-body b{color:var(--kl-fg);font-weight:600}
.kl-report .kl-body strong{color:var(--kl-mint);font-weight:600}
.kl-report .kl-body .kl-caption{font-size:12px;color:var(--kl-muted);margin-top:7px}
.kl-report .kl-block{margin-top:21px;padding-top:20px;border-top:1px solid var(--kl-line)}
.kl-report .kl-tablebox{overflow-x:auto;margin-top:12px;scrollbar-color:#3b4155 transparent}
.kl-report table{border-spacing:0;border-collapse:separate;white-space:nowrap;text-align:right;min-width:685px;width:100%;font-size:13px}
.kl-report :is(th,td){text-align:right;line-height:1.6;border:0;border-bottom:1px solid var(--kl-line);padding:0 7px;font-weight:450}
.kl-report thead th{font-size:12px;padding:7px;color:var(--kl-muted)}
.kl-report th:first-child{text-align:left;position:sticky;left:0;z-index:1;background:var(--kl-ink)}
.kl-report tr.kl-best :is(th,td){background:#163031;color:var(--kl-mint)}
.kl-report tr:hover :is(th,td){background:#202737}
.kl-report table button{display:block;white-space:nowrap;padding:8px 3px;min-width:44px;width:100%;text-align:inherit;border-radius:5px;font-weight:inherit;line-height:1.5}
.kl-report table button:hover{background:#2c3744;color:var(--kl-mint)}
.kl-report .kl-fast{font-size:10px;padding:1px 4px;margin-left:5px;border-radius:4px;background:#62efd021}
.kl-report .kl-grid{display:grid;grid-template-columns:1.05fr 1fr;gap:22px;align-items:start}
.kl-report .kl-grid img{display:block;width:100%;border:1px solid var(--kl-line);border-radius:9px}
.kl-report .kl-grid figure a{display:block;font-size:12px;text-align:center}
.kl-report figcaption{padding-top:6px}
.kl-report .kl-grid h3:not(:first-child){margin-top:17px}
.kl-report .kl-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;align-items:center}
.kl-report .kl-actions :is(button,a){display:inline-flex;gap:7px;align-items:center;justify-content:center;padding:6px 10px;font-size:13px;border-radius:6px;color:#dbe3ee;border:1px solid #32394b;background:#191e2b}
.kl-report .kl-actions button{color:var(--kl-mint);border-color:#27504e;background:#163031}
.kl-report .kl-actions :is(button,a):hover{color:#dffbf5;border-color:#5fb4aa;background:#204543;text-decoration:none}
.kl-report .kl-actions svg{width:15px;height:15px;flex:none}
.kl-report .kl-list{display:grid;gap:13px}
.kl-report .kl-credit{color:var(--kl-muted);font-size:12px;margin-top:18px}
.kl-report .kl-credit a{color:inherit;text-decoration:underline}
@media(max-width:720px){
 dialog.kl-report{width:calc(100vw - 16px);max-height:95vh;max-height:95dvh;border-radius:12px}
 .kl-report .kl-top{padding:10px 12px 10px 16px}
 .kl-report h2{font-size:17px}
 .kl-report .kl-top small{display:none}
 .kl-report .kl-tools{gap:4px}
 .kl-report .kl-body{padding:16px}
 .kl-report .kl-grid{grid-template-columns:1fr;gap:16px}
 .kl-report .kl-grid figure{order:2}
 .kl-report .kl-actions :is(button,a),.kl-report table button,.kl-report .kl-close{min-height:40px}
 .kl-report .kl-block{margin-top:16px;padding-top:16px}
}
`

export function setupReport({ D, jump, inspect, pause }) {
  const style = document.createElement('style')
  style.textContent = reportStyles
  document.head.append(style)
  const panel = document.createElement('dialog')
  panel.className = 'kl-report'
  panel.setAttribute('aria-labelledby', 'kl-heading')
  panel.innerHTML = `
    <div class="kl-top">
      <div><h2 id="kl-heading"></h2></div>
      <div class="kl-tools">
        <button type="button" class="kl-other"></button>
        <button type="button" class="kl-close" autofocus aria-label="关闭">
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="m4 4 12 12M16 4 4 16"/></svg>
        </button>
      </div>
    </div>
    <div class="kl-body"></div>`
  document.body.append(panel)
  const body = panel.querySelector('.kl-body')
  const heading = panel.querySelector('#kl-heading')
  const other = panel.querySelector('.kl-other')
  const close = panel.querySelector('.kl-close')
  const { report, explanation, files } = contents(D)
  let detail = false
  function open(kind = 'report') {
    pause()
    detail = kind === 'info'
    heading.innerHTML =
      (detail ? '数据说明' : '复盘报告') +
      '<small>' +
      __TRACK__.title +
      '　' +
      __TRACK__.date.replaceAll('-', '.') +
      '</small>'
    other.textContent = detail ? '复盘报告' : '数据说明'
    body.innerHTML = (detail ? explanation : report) + files
    if (!panel.open) panel.showModal()
    body.scrollTop = 0
  }
  other.onclick = () => open(detail ? 'report' : 'info')
  close.onclick = () => panel.close()
  panel.addEventListener('click', (event) => {
    if (event.target === panel) {
      const b = panel.getBoundingClientRect()
      if (
        event.clientX < b.left ||
        event.clientX > b.right ||
        event.clientY < b.top ||
        event.clientY > b.bottom
      )
        panel.close()
      return
    }
    const trigger = event.target.closest('[data-kl-jump],[data-kl-compare]')
    if (!trigger) return
    const { klJump, klCompare } = trigger.dataset
    panel.close()
    const navigate = klCompare ? inspect : jump
    navigate(...(klCompare || klJump).split(',').map(Number))
  })
  // Keep replay hotkeys out of the modal while retaining native Esc dismissal.
  panel.addEventListener('keydown', (event) => event.stopPropagation())
  return open
}
