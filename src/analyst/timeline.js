// Time runs at the selected lap's rate. Other laps are matched by course index.
export function createTimeline(canvas, { D, seek, colors }) {
  const ctx = canvas.getContext('2d')
  const backdrop = document.createElement('canvas')
  const bg = backdrop.getContext('2d')
  const speedInk = '#95efdb',
    turnInk = '#bfafff',
    muted = '#909aaf'
  const stateInk = colors || ['#4fe4c5', '#f4bd66', '#f4837d', '#60697e']
  const stateName = ['加速', '平稳', '减速', '不确定']
  const font = (size, weight = 500) =>
    weight +
    ' ' +
    size +
    'px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif'
  const fixed = (size, weight = 500) => weight + ' ' + size + 'px "SF Mono",Menlo,Consolas,monospace'
  const clamp = (v, a, b) => Math.max(a, Math.min(v, b))
  const n = D.t[0].length - 1
  function sample(a, i) {
    const j = clamp(Math.floor(i), 0, n - 1)
    return a[j] + (a[j + 1] - a[j]) * (i - j)
  }
  function line(c, x1, y1, x2, y2, color, weight = 1) {
    c.beginPath()
    c.moveTo(x1, y1)
    c.lineTo(x2, y2)
    c.strokeStyle = color
    c.lineWidth = weight
    c.stroke()
  }
  function text(c, s, x, y, color, f, align = 'left') {
    c.font = f
    c.textBaseline = 'middle'
    c.textAlign = align
    c.fillStyle = color
    c.fillText(s, x, y)
  }

  const unknown = (lap, i) => D.id && D.state[lap][Math.round(i)] === 3
  const valid = (rows) => rows.flatMap((r, k) => r.filter((_, j) => !unknown(k, j)))
  const speeds = valid(D.v),
    rates = valid(D.omega).map(Math.abs)
  const low = Math.max(0, Math.min(...speeds) - 2)
  const range = Math.max(...speeds) + 2 - low
  const maxRate = Math.max(45, ...rates)
  let key = '',
    current,
    hoverX = null,
    active = null,
    layout,
    lastAria = ''
  function setup(k, ref, compare, w, h, dpr) {
    const narrow = w < 600,
      mini = w < 385
    const margin = narrow ? 7 : 17
    const x0 = margin + (mini ? 67 : narrow ? 86 : w < 860 ? 112 : 126)
    const x1 = w - (narrow ? 13 : 20)
    const span = Math.max(1, x1 - x0)
    const t = D.t[k],
      duration = t[n] - t[0]
    const timeX = (seconds) => x0 + (span * seconds) / duration
    const toX = (i) => timeX(sample(t, i) - t[0])
    function atX(x) {
      const target = t[0] + duration * clamp((x - x0) / span, 0, 1)
      let a = 0,
        b = n
      while (b - a > 1) {
        const m = (a + b) >> 1
        if (target < t[m]) b = m
        else a = m
      }
      return a + (target - t[a]) / (t[b] - t[a])
    }
    // Reserve physical space for the pointer head and the time scale.
    const barH = clamp(Math.round(h * 0.078), 8, 13)
    const barY = h - 24 - barH
    const height = (barY - 15) * 0.5
    const y0 = 9,
      y1 = y0 + height,
      y2 = y1 + height
    const speedY = (v) => y1 - 3 - (height - 6) * clamp((v - low) / range, 0, 1)
    const turnY = (rate) => y1 + height / 2 - (height - 5) * clamp(rate / (2 * maxRate), -0.5, 0.5)
    const centers = [(y0 + y1) / 2, (y1 + y2) / 2, barY + barH / 2]
    layout = {
      x0,
      x1,
      atX,
      toX,
      speedY,
      turnY,
      centers,
      barY,
      barH,
      y0,
      y1,
      y2,
      margin,
      narrow,
      mini,
      w,
      h,
      dpr,
    }
    for (const target of [canvas, backdrop]) {
      if (target.width !== Math.round(w * dpr)) target.width = Math.round(w * dpr)
      if (target.height !== Math.round(h * dpr)) target.height = Math.round(h * dpr)
      target.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    bg.clearRect(0, 0, w, h)
    const step = [5, 10, 15, 20, 30, 60].find((s) => (span * s) / duration > (narrow ? 34 : 47)) || 60
    for (let sec = 0; sec <= duration; sec += step) {
      const x = timeX(sec)
      line(bg, x, y0, x, barY + barH + 3, '#262c39', 0.85)
      text(bg, String(sec).padStart(2, '0') + 's', x, h - 10, muted, fixed(narrow ? 10 : 11), 'center')
    }
    line(bg, x0, y1, x1, y1, '#262b37')
    line(bg, x0, y2, x1, y2, '#212734')
    bg.setLineDash([2, 4])
    line(bg, x0, turnY(0), x1, turnY(0), '#3a4050')
    bg.setLineDash([])
    const rowNames = mini ? ['车速', '航向', '状态'] : ['估算车速', '航向变化', '加减速']
    const units = ['km/h', '°/s', '']
    centers.forEach((y, r) => {
      const ink = [speedInk, turnInk, '#b1b9ca'][r]
      const stack = narrow && r !== 2
      const size = narrow ? 11 : w < 860 ? 11.5 : 12
      text(bg, rowNames[r], margin, y - (stack ? 5 : 0), ink, font(size))
      if (r !== 2) {
        text(
          bg,
          units[r],
          stack ? margin : margin + size * 4 + 6,
          y + (stack ? 8 : 0.5),
          muted,
          font(narrow ? 9 : 10.5)
        )
      }
    })
    bg.save()
    bg.beginPath()
    bg.rect(x0 - 1, y0, span + 2, y2 - y0)
    bg.clip()
    function curve(values, y, ink, weight, shade) {
      const source = values === D.v[ref] ? ref : k
      const path = new Path2D()
      let drawing = false,
        gap = false
      for (let i = 0; i <= n; i++) {
        if (unknown(source, i)) {
          drawing = false
          gap = true
          continue
        }
        const x = timeX(t[i] - t[0])
        if (drawing) path.lineTo(x, y(values[i]))
        else path.moveTo(x, y(values[i]))
        drawing = true
      }
      if (shade && !gap) {
        const area = new Path2D(path)
        area.lineTo(x1, shade.baseline)
        area.lineTo(x0, shade.baseline)
        area.closePath()
        bg.fillStyle = shade.fill
        bg.fill(area)
      }
      bg.lineCap = 'round'
      bg.lineJoin = 'round'
      bg.lineWidth = weight
      bg.strokeStyle = ink
      bg.stroke(path)
    }
    if (compare) {
      bg.setLineDash([4, 4])
      curve(D.v[ref], speedY, '#a2acbfba', 1.2)
      bg.setLineDash([])
    }
    const fill = bg.createLinearGradient(0, y0, 0, y1)
    fill.addColorStop(0, 'rgba(91,229,196,.17)')
    fill.addColorStop(1, 'rgba(91,229,196,.015)')
    curve(D.v[k], speedY, speedInk, narrow ? 1.45 : 1.8, { baseline: y1, fill })
    curve(D.omega[k], turnY, turnInk, narrow ? 1.35 : 1.65, {
      baseline: turnY(0),
      fill: 'rgba(165,148,255,.10)',
    })
    bg.restore()

    const states = D.state[k]
    let left = x0
    for (let i = 1; i <= n + 1; i++) {
      if (i <= n && states[i] === states[i - 1]) continue
      const right = i > n ? x1 : toX(i - 0.5)
      const gap = i > n ? 0 : Math.min(narrow ? 0.5 : 1.15, (right - left) * 0.2)
      const run = right - left - gap
      bg.fillStyle = stateInk[states[i - 1]]
      bg.beginPath()
      bg.roundRect(left, barY, run, barH, Math.min(1.5, run / 3))
      bg.fill()
      left = right
    }
  }

  function render(k, pos, ref, compare) {
    current = [k, pos, ref, compare]
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const dpr = Math.min(2.5, window.devicePixelRatio || 1)
    const signature = [k, ref, compare, w, h, dpr].join('/')
    if (signature !== key) {
      setup(k, ref, compare, w, h, dpr)
      key = signature
    }
    const { atX, toX, x0, x1, centers, y0, barY, barH, speedY, turnY, mini, narrow } = layout
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(backdrop, 0, 0, backdrop.width / dpr, backdrop.height / dpr)
    const i = clamp(pos, 0, n),
      x = toX(i)
    const speed = sample(D.v[k], i),
      rate = sample(D.omega[k], i)
    const state = D.state[k][Math.round(i)]
    const digit = fixed(narrow ? 11 : 12, 600)
    const signed = (value) => (Math.round(value) > 0 ? '+' : '') + Math.round(value)
    const rx = x0 - (narrow ? 8 : 14)
    text(ctx, unknown(k, i) ? '—' : Math.round(speed), rx, centers[0], speedInk, digit, 'right')
    text(ctx, unknown(k, i) ? '—' : signed(rate), rx, centers[1], turnInk, digit, 'right')
    text(
      ctx,
      stateName[state],
      rx,
      centers[2],
      state === 3 ? '#a1a9bb' : stateInk[state],
      font(narrow ? 10 : 11.5),
      'right'
    )
    const pointerBottom = barY + barH + 3
    line(ctx, x, 6, x, pointerBottom, '#070d1bab', 3.5)
    line(ctx, x, 6, x, pointerBottom, '#f3f8ff', 1.35)
    ctx.fillStyle = '#f3f8ff'
    ctx.beginPath()
    ctx.moveTo(x - 5, 1.5)
    ctx.lineTo(x + 5, 1.5)
    ctx.lineTo(x, y0 + 0.5)
    ctx.closePath()
    ctx.fill()
    if (!unknown(k, i))
      for (const [y, ink] of [
        [speedY(speed), speedInk],
        [turnY(rate), turnInk],
      ]) {
        ctx.beginPath()
        ctx.arc(x, y, 3.4, 0, Math.PI * 2)
        ctx.lineWidth = 1.4
        ctx.fillStyle = ink
        ctx.strokeStyle = '#f5f7fb'
        ctx.fill()
        ctx.stroke()
      }
    const elapsed = sample(D.t[k], i) - D.t[k][0]
    const aria = k + '/' + elapsed.toFixed(1)
    if (aria !== lastAria) {
      canvas.setAttribute('aria-valuenow', elapsed.toFixed(1))
      canvas.setAttribute('aria-valuemax', (D.t[k][n] - D.t[k][0]).toFixed(1))
      canvas.setAttribute(
        'aria-valuetext',
        unknown(k, i)
          ? elapsed.toFixed(1) + ' 秒，速度与航向不确定'
          : elapsed.toFixed(1) +
              ' 秒，估算车速 ' +
              Math.round(speed) +
              ' 公里每小时，航向变化 ' +
              signed(rate) +
              ' 度每秒，' +
              stateName[state]
      )
      lastAria = aria
    }
    if (hoverX === null || hoverX < x0 - 1 || hoverX > x1 + 1 || Math.abs(hoverX - x) < 4 || mini) return
    const p = atX(hoverX),
      ts = sample(D.t[k], p) - D.t[k][0]
    const hv = unknown(k, p) ? '—' : Math.round(sample(D.v[k], p)),
      hr = unknown(k, p) ? '—' : signed(sample(D.omega[k], p)),
      st = D.state[k][Math.round(p)]
    const bw = compare ? 154 : 123,
      bh = Math.min(78, h - 8)
    const bx = hoverX + 12 + bw > w ? hoverX - 12 - bw : hoverX + 12
    const by = Math.round((h - bh) / 2) - 4
    ctx.setLineDash([2, 3])
    line(ctx, hoverX, 5, hoverX, pointerBottom, '#e2e6f3bb', 1.1)
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.roundRect(bx, by, bw, bh, 6)
    ctx.fillStyle = 'rgba(26,32,45,.98)'
    ctx.strokeStyle = '#404a5f'
    ctx.fill()
    ctx.stroke()
    text(ctx, ts.toFixed(1) + ' s', bx + 10, by + bh * 0.21, '#fff', fixed(12, 600))
    text(
      ctx,
      stateName[st],
      bx + bw - 10,
      by + bh * 0.21,
      st === 3 ? '#c4c8d4' : stateInk[st],
      font(11),
      'right'
    )
    text(
      ctx,
      hv + (compare ? ' / ' + (unknown(ref, p) ? '—' : Math.round(sample(D.v[ref], p))) : '') + ' km/h',
      bx + 10,
      by + bh * 0.5,
      speedInk,
      fixed(12)
    )
    text(ctx, hr + ' °/s', bx + 10, by + bh * 0.79, turnInk, fixed(12))
  }

  function redraw() {
    if (current) render(...current)
  }
  function localX(e) {
    const rect = canvas.getBoundingClientRect()
    return ((e.clientX - rect.left) * canvas.clientWidth) / rect.width
  }
  canvas.style.touchAction = 'none'
  canvas.style.cursor = 'crosshair'
  canvas.tabIndex = 0
  canvas.setAttribute('role', 'slider')
  canvas.setAttribute('aria-label', '本圈时间轴，按左右键移动。估算车速、航向变化和加减速状态')
  canvas.setAttribute('aria-valuemin', '0')
  canvas.addEventListener('pointerdown', (e) => {
    if (!layout || e.button !== 0 || active !== null || localX(e) < layout.x0 - 6) return
    hoverX = null
    active = e.pointerId
    canvas.setPointerCapture(active)
    seek(layout.atX(localX(e)))
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!layout) return
    if (active === e.pointerId) seek(layout.atX(localX(e)))
    else if (active === null && e.pointerType === 'mouse') {
      hoverX = localX(e)
      redraw()
    }
  })
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(name, (e) => {
      if (e.pointerId === active) active = null
    })
  }
  canvas.addEventListener('pointerleave', () => {
    hoverX = null
    redraw()
  })
  canvas.addEventListener('keydown', (e) => {
    if (
      !current ||
      !layout ||
      !['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)
    )
      return
    e.preventDefault()
    e.stopPropagation()
    hoverX = null
    const [k, i] = current
    const dx = (layout.x1 - layout.x0) / (D.t[k][n] - D.t[k][0])
    const offset = ['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : -1
    seek(
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? n
          : layout.atX(layout.toX(i) + offset * dx * (e.shiftKey ? 5 : 0.5))
    )
  })
  new ResizeObserver(redraw).observe(canvas)
  return render
}
