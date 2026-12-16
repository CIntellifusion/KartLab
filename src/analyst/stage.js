import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import raw from '../../docs/analyst/track-01.glb'
import { icon } from './icons.js'

const $ = (id) => document.getElementById(id),
  vec = (...xyz) => new T.Vector3(...xyz)
const radians = T.MathUtils.degToRad,
  clamp = T.MathUtils.clamp
const rim = ['earth_rim', 'stone_trim', 'stone_base', 'underside', 'grass', 'base_shade']
const offsets = [
  [0, 1],
  [-0.72, 0.8],
  [-0.85, -0.6],
  [0.6, -1],
  [1, 0.52],
  [-0.8, -0.5],
  [-0.72, 0.8],
  [1, 0.25],
  [-0.6, 0.75],
  [-1, -0.1],
  [0, 1],
  [0.8, -0.65],
  [1, -0.45],
  [0.8, 0.85],
]

export function makeStage({ D, bends, colors, seek }) {
  const world = $('world'),
    layer = $('annotations'),
    c = layer.getContext('2d'),
    N = D.ctr.length - 1
  let w = 0,
    h = 0,
    mode = 0,
    lap = -1,
    idx = 0,
    active = 0,
    dirty = true,
    route = D.ctr,
    projected = [],
    pathChanged = true,
    points = []
  const pins = bends.map((b, j) => {
    const el = document.createElement('button')
    el.innerHTML = j === 0 ? icon('flag') : b.code
    el.title = b.code + ' · ' + b.name
    el.setAttribute('aria-label', el.title)
    el.onclick = () => seek(j === 0 ? 0 : b.peak)
    $('pins').append(el)
    return el
  })
  function resizeCanvas() {
    w = layer.clientWidth
    h = layer.clientHeight
    let d = Math.min(2, window.devicePixelRatio || 1)
    layer.width = Math.round(w * d)
    layer.height = Math.round(h * d)
    c.setTransform(d, 0, 0, d, 0, 0)
  }
  function point(i, arr = route) {
    const x = ((i % N) + N) % N,
      k = Math.floor(x),
      t = x - k
    return vec(arr[k][0] * (1 - t) + arr[k + 1][0] * t, 0.24, arr[k][1] * (1 - t) + arr[k + 1][1] * t)
  }
  function update(k, i, turn) {
    if (k !== lap) {
      pathChanged = true
      lap = k
      route = k === (D.best ?? 3) ? D.line : D.ctr
    }
    active = turn
    idx = i
    dirty = true
  }
  function pick(x, y) {
    let hit = -1,
      best = 20
    projected.forEach(([a, b], j) => {
      let d = Math.hypot(x - a, y - b)
      if (d < best) {
        best = d
        hit = j
      }
    })
    if (hit >= 0) seek(hit)
  }
  let down = null
  world.addEventListener('pointerdown', (e) => {
    down = [e.clientX, e.clientY]
  })
  world.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return
    const box = world.getBoundingClientRect()
    pick(e.clientX - box.left, e.clientY - box.top)
    down = null
  })
  function labels(pos) {
    // Test label candidates for overlap with the other tags, the kart and the ribbon.
    let boxes = [],
      small = w < 610
    const sw = small ? 27 : 35,
      sh = small ? 20 : 24
    let l = sw * 0.5 + 5,
      r = w - sw * 0.5 - (small ? 37 : 49),
      top = small ? 47 : 58,
      bottom = h - (small ? 39 : 49)
    const order = [active, ...bends.map((_, i) => i).filter((i) => i !== active)]

    for (const j of order) {
      const p = pins[j],
        i = j === 0 ? 0 : bends[j].peak,
        [a, b] = projected[i]
      if (mode === 2 || a < -4 || a > w + 4 || b < -5 || b > h + 5 || !Number.isFinite(a + b)) {
        p.hidden = true
        p.style.display = 'none'
        continue
      }
      let best,
        penalty = 1e8,
        scale = small ? 21 : 29
      let [ux, uy] = offsets[j % offsets.length]
      let angle = Math.atan2(uy, ux)
      for (const radius of [1, 1.4, 1.9, 2.25]) {
        for (let d = 0; d < 16; d++) {
          const t = angle + ((d % 2 ? -1 : 1) * Math.ceil(d / 2) * Math.PI) / 8
          const x = clamp(a + Math.cos(t) * scale * radius, l, r),
            y = clamp(b + Math.sin(t) * scale * radius, top, bottom)
          let score = d * 1.4 + (radius - 1) * 25
          if (Math.hypot(x - a, y - b) < scale * 0.77) score += 75
          for (const [xx, yy] of boxes)
            if (Math.abs(x - xx) < sw + 2 && Math.abs(y - yy) < sh + 2) score += 550
          if (Math.abs(x - pos[0]) < sw && Math.abs(y - pos[1]) < sh + 3) score += 220
          let minDist = 99
          for (let k = 0; k < N; k += 3) {
            let dx = Math.max(0, Math.abs(projected[k][0] - x) - sw * 0.34),
              dy = Math.max(0, Math.abs(projected[k][1] - y) - sh * 0.35)
            if (dx + dy < 30) minDist = Math.min(minDist, dx * dx + dy * dy)
          }
          score += Math.max(0, 140 - minDist) * 0.42
          if (score < penalty) {
            best = [x, y]
            penalty = score
          }
          if (score < 3) break
        }
        if (penalty < 9) break
      }
      if (!best || penalty > 340) {
        p.style.display = 'none'
        continue
      }
      const [x, y] = best
      boxes.push(best)
      p.style.display = 'flex'
      p.hidden = false
      p.style.left = x + 'px'
      p.style.top = y + 'px'
      p.classList.toggle('active', j === active)
      const dx = x - a,
        dy = y - b,
        len = Math.hypot(dx, dy) || 1
      c.beginPath()
      c.moveTo(a + (dx * 6) / len, b + (dy * 6) / len)
      c.lineTo(x, y)
      c.strokeStyle = j === active ? '#9cfbdebd' : '#ced7ef5c'
      c.lineWidth = 0.9
      c.stroke()
    }
  }
  // A high-contrast simplified kart marker keeps its size on phone screens.
  function overlay(follow = false) {
    const j = Math.floor(idx),
      p = projected[j],
      a = projected[(j + 2) % N],
      b = projected[(j + N - 2) % N],
      q = projected[Math.min(N, j + 1)]
    const px = p[0] + (q[0] - p[0]) * (idx - j),
      py = p[1] + (q[1] - p[1]) * (idx - j)
    labels([px, py])
    c.save()
    // Small direction chevrons on the path.
    for (let k = 18; k < N; k += 46) {
      let [x, y] = projected[k],
        d = projected[k + 1],
        angle = Math.atan2(d[1] - y, d[0] - x)
      if (x < 6 || x > w - 6 || y < 10 || y > h - 14 || Math.hypot(px - x, py - y) < 23) continue
      c.save()
      c.translate(x, y)
      c.rotate(angle)
      c.scale(w < 550 ? 0.69 : 1, w < 550 ? 0.69 : 1)
      c.lineCap = 'round'
      c.lineJoin = 'round'
      c.beginPath()
      c.moveTo(-2.8, -3.2)
      c.lineTo(1.7, 0)
      c.lineTo(-2.8, 3.2)
      c.strokeStyle = '#111a2388'
      c.lineWidth = 2.9
      c.stroke()
      c.strokeStyle = '#e6fffa'
      c.lineWidth = 1.5
      c.stroke()
      c.restore()
    }
    c.translate(px, py)
    c.rotate(Math.atan2(a[1] - b[1], a[0] - b[0]))
    const s = follow ? 1.2 : w < 550 ? 0.78 : 1
    c.scale(s, s)
    c.shadowColor = '#66f9db'
    c.shadowBlur = 11
    c.beginPath()
    c.arc(0, 0, 11.7, 0, Math.PI * 2)
    c.fillStyle = '#0c1821'
    c.fill()
    c.strokeStyle = '#8bffea'
    c.lineWidth = 1.9
    c.stroke()
    c.shadowBlur = 0
    c.fillStyle = '#c2fdf3'
    for (const x of [-6, 2])
      for (const y of [-6, 3]) {
        c.beginPath()
        c.roundRect(x, y, 4, 3, 1)
        c.fill()
      }
    c.fillStyle = '#e9fffa'
    c.beginPath()
    c.roundRect(-6.3, -3.4, 12, 6.8, 1.4)
    c.fill()
    c.fillStyle = '#356468'
    c.fillRect(-3.5, -2.2, 5.6, 4.4)
    c.fillStyle = '#91ffdf'
    c.beginPath()
    c.arc(-0.5, 0, 1.85, 0, 2 * Math.PI)
    c.fill()
    c.fillStyle = '#fff'
    c.fillRect(6.4, -4.1, 1.4, 8.2)
    c.beginPath()
    c.moveTo(15.5, -2.7)
    c.lineTo(19, 0)
    c.lineTo(15.5, 2.7)
    c.strokeStyle = '#d1ffef'
    c.lineWidth = 1.7
    c.stroke()
    c.restore()
  }
  const bounds = new T.Box3().setFromPoints(D.ctr.map(([x, z]) => vec(x, 0, z)))
  const center = bounds.getCenter(vec())
  const span = bounds.getSize(vec())
  const extent = Math.max(span.x, span.z)
  let renderer
  try {
    renderer = new T.WebGLRenderer({
      canvas: world,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    })
  } catch (e) {
    return flat()
  }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(28, 1, 0.3, 1500),
    target = D.id ? center : vec(15, 0, 54)
  const orbit = new OrbitControls(cam, world)
  orbit.target.copy(target)
  orbit.minDistance = 26
  orbit.maxDistance = 680
  orbit.maxPolarAngle = 1.405
  orbit.minPolarAngle = 0.005
  orbit.enableDamping = false
  orbit.addEventListener('change', () => {
    dirty = true
  })
  const key = new T.DirectionalLight(0xfff3e8, 1.9),
    hemi = new T.HemisphereLight(0xd2e6ff, 0x7b86ae, 1.55)
  key.position.copy(target).add(vec(105, 146, -24))
  key.target.position.copy(target)
  key.castShadow = true
  Object.assign(key.shadow.camera, { left: -124, right: 124, top: 124, bottom: -124, near: 1, far: 385 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.bias = -0.00009
  key.shadow.normalBias = 0.048
  scene.add(hemi, key, key.target)
  const shadowPlane = new T.Mesh(
    new T.PlaneGeometry(extent + 110, extent + 110),
    new T.ShadowMaterial({ opacity: 0.47, transparent: true, color: 0x04060a })
  )
  shadowPlane.rotation.x = -Math.PI / 2
  shadowPlane.position.copy(target).setY(-0.09)
  shadowPlane.receiveShadow = true
  scene.add(shadowPlane)
  const bytes = Uint8Array.from(atob(raw), (s) => s.charCodeAt(0))
  const dark = {
    trees: 0x22373b,
    trunks: 0x233036,
    asphalt: 0x343b47,
    edge0: 0xe5e9ef,
    edge1: 0xe5e9ef,
    shoulder0: 0x697486,
    shoulder1: 0x697486,
    green_wall: 0x244447,
    lights: 0x7a899c,
    pit_roof: 0x758490,
    pit_asphalt: 0x292f3b,
    pit_shadow: 0x1a202b,
    pit_gold: 0xb3a583,
  }
  new GLTFLoader().parse(
    bytes.buffer,
    '',
    (g) => {
      g.scene.traverse((m) => {
        if (!m.isMesh) return
        const name = m.name
        if (rim.includes(name) || name.includes('estimated_line')) {
          m.visible = false
          return
        }
        let mat = m.material.clone()
        mat.side = T.DoubleSide
        mat.metalness = 0
        mat.roughness = 0.93
        if (dark[name] !== undefined) {
          mat.vertexColors = false
          mat.color.setHex(dark[name])
        }
        if (name === 'trees') mat.flatShading = true
        if (name === 'barriers' && !D.id) mat.color.setHex(0x778593)
        if (name === 'curbs') mat.color.setHex(0xffffff)
        m.material = mat
        m.castShadow = !/asphalt|edge|shoulder|curbs|timing_stripe/.test(name)
        m.receiveShadow = true
      })
      scene.add(g.scene)
      renderer.shadowMap.needsUpdate = true
      dirty = true
    },
    console.error
  )
  // Sparse cabinet lights mounted on trackside poles.
  const lamp = new T.MeshBasicMaterial({ color: 0xbadcf6 })
  for (const j of D.id ? [] : [35, 65, 90, 120, 153, 328, 519, 565]) {
    let p = point(j, D.ctr),
      d = point(j + 1, D.ctr)
        .sub(point(j - 1, D.ctr))
        .normalize()
    let m = new T.Mesh(new T.BoxGeometry(1.3, 0.11, 0.45), lamp)
    m.position.set(p.x + d.z * 10.45, 7.35, p.z - d.x * 10.45)
    scene.add(m)
  }
  const bands = new T.Group()
  scene.add(bands)
  const pixels = new Uint8Array(64 * 4).fill(255)
  for (let j = 0; j < 64; j++) pixels[j * 4 + 3] = Math.round(255 * (1 - Math.abs(j / 31.5 - 1)) ** 1.75)
  const softEdge = new T.DataTexture(pixels, 64, 1)
  softEdge.magFilter = softEdge.minFilter = T.LinearFilter
  softEdge.needsUpdate = true
  const col = colors.map((a) => new T.Color(a))
  function ribbon() {
    for (let m of [...bands.children]) {
      m.geometry.dispose()
      m.material.dispose()
      bands.remove(m)
    }
    const palette = D.state[lap].map((v) => col[v])
    for (const [width, y, opacity] of [
      [2.55, 0.19, 0.23],
      [0.48, 0.235, 1],
    ]) {
      let pos = [],
        tint = [],
        ix = [],
        uv = []
      for (let i = 0; i <= N; i++) {
        const dir = point(i + 1)
          .sub(point(i - 1))
          .normalize()
        for (let s of [-1, 1]) {
          pos.push(route[i][0] + s * dir.z * width, y, route[i][1] - s * dir.x * width)
          tint.push(...palette[i].toArray())
          uv.push((s + 1) / 2, 0)
        }
        if (i < N) {
          let k = i * 2
          ix.push(k, k + 1, k + 2, k + 1, k + 2, k + 3)
        }
      }
      const geom = new T.BufferGeometry()
      geom.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      geom.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
      geom.setIndex(ix)
      geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      const mat = new T.MeshBasicMaterial({
        vertexColors: true,
        transparent: opacity < 1,
        opacity,
        depthWrite: opacity === 1,
        side: T.DoubleSide,
      })
      if (opacity < 1) {
        mat.forceSinglePass = true
        mat.map = softEdge
      }
      bands.add(new T.Mesh(geom, mat))
    }
  }
  function projectPoints() {
    const p = vec(0, 0, 0)
    projected = route.map(([x, z]) => {
      p.set(x, 0.26, z).project(cam)
      return p.z >= 1 ? [1e4, 1e4] : [((p.x + 1) * w) / 2, ((1 - p.y) * h) / 2]
    })
  }
  function cameraFit() {
    if (!w || !h) return
    const ratio = w / h,
      isTop = mode === 1,
      dist = isTop ? 770 : Math.max(295, extent * 1.7)
    const elev = isTop ? 89.9 : clamp(53.5 / ratio, 18, 56),
      yaw = isTop ? 0 : -19
    let e = radians(elev),
      a = radians(yaw)
    cam.position
      .copy(target)
      .addScaledVector(vec(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)), dist)
    orbit.target.copy(target)
    orbit.maxDistance = isTop ? 1200 : 610
    orbit.update()
    cam.zoom = 1
    cam.clearViewOffset()
    cam.fov = 30
    cam.aspect = ratio
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    const coords = D.ctr.map(([x, z]) => vec(x, 0, z).project(cam))
    const xs = coords.map((p) => p.x),
      ys = coords.map((p) => p.y)
    const hi = Math.max(...ys),
      lo = Math.min(...ys),
      left = Math.min(...xs),
      right = Math.max(...xs)
    let marginX = w < 550 ? 41 : 64,
      marginY = h < 355 ? 55 : h < 440 ? 61 : 73
    let fit = Math.min(
      (2 * (1 - (2 * marginX) / w)) / (right - left),
      (2 * (1 - (2 * marginY) / h)) / (hi - lo)
    )
    cam.zoom = fit
    cam.setViewOffset(
      w,
      h,
      ((left + right) * fit * w) / 4 + (w < 520 ? 6 : 7),
      (-(hi + lo) * fit * h) / 4 + 4,
      w,
      h
    )
    cam.updateProjectionMatrix()
    dirty = true
  }
  let followDistance = 1
  function follow() {
    const forward = point(idx + 9)
      .sub(point(idx - 8))
      .normalize()
    const focus = point(idx)
    cam.position.copy(focus).addScaledVector(forward, -24 * followDistance)
    cam.position.y = 17 * followDistance
    cam.lookAt(focus.addScaledVector(forward, 10 * followDistance))
    cam.updateMatrixWorld()
  }
  function view(n) {
    mode = n
    orbit.enabled = n !== 2
    followDistance = 1
    ;['tilt', 'top', 'follow'].forEach((key, j) => $(key).setAttribute('aria-pressed', n === j))
    $('maphelp').textContent = mode === 2 ? '随车移动 · 滚轮缩放' : '拖动旋转 · 滚轮缩放'
    if (n === 2) {
      cam.clearViewOffset()
      cam.aspect = w / h
      cam.fov = 49
      cam.zoom = 1
      cam.updateProjectionMatrix()
      follow()
    } else cameraFit()
    dirty = true
  }
  function resize() {
    resizeCanvas()
    if (!w || !h) return
    renderer.setSize(w, h, false)
    cam.aspect = w / h
    cam.updateProjectionMatrix()
    if (mode !== 2) cameraFit()
    dirty = true
  }
  function zoom(factor) {
    if (mode === 2) followDistance = clamp(followDistance * factor, 0.37, 2.95)
    else {
      const delta = cam.position.clone().sub(orbit.target)
      delta.setLength(clamp(delta.length() * factor, orbit.minDistance, orbit.maxDistance))
      cam.position.copy(orbit.target).add(delta)
      orbit.update()
    }
    dirty = true
  }
  $('tilt').onclick = $('reset').onclick = () => view(0)
  $('top').onclick = () => view(1)
  $('follow').onclick = () => view(2)
  $('plus').onclick = () => zoom(0.8)
  $('minus').onclick = () => zoom(1.25)
  world.addEventListener(
    'wheel',
    (e) => {
      if (mode === 2) {
        e.preventDefault()
        zoom(Math.exp(clamp(e.deltaY * 0.002, -0.4, 0.4)))
      }
    },
    { passive: false }
  )
  new ResizeObserver(resize).observe(world)
  resize()
  return {
    update,
    animate: (fn) => renderer.setAnimationLoop(fn),
    render() {
      if (!dirty || !w || !h) return
      if (pathChanged) {
        ribbon()
        pathChanged = false
      }
      if (mode === 2) follow()
      renderer.render(scene, cam)
      projectPoints()
      c.clearRect(0, 0, w, h)
      overlay(mode === 2)
      dirty = false
    },
  }
  function flat() {
    $('stage').querySelector('.camera-modes').style.display = 'none'
    $('stage').querySelector('.mapTools').style.display = 'none'
    $('maphelp').textContent = '平面预览 · 点击赛道定位'
    new ResizeObserver(() => {
      resizeCanvas()
      dirty = true
    }).observe(world)
    resizeCanvas()
    return {
      update,
      animate: (fn) =>
        requestAnimationFrame(function loop(t) {
          fn(t)
          requestAnimationFrame(loop)
        }),
      render() {
        if (!dirty) return
        const scale = Math.min((w - 80) / span.x, (h - 102) / span.z),
          pr = ([x, z]) => [w / 2 - (x - center.x) * scale, h / 2 - (z - center.z) * scale]
        c.clearRect(0, 0, w, h)
        c.beginPath()
        D.ctr.map(pr).forEach(([x, y]) => c.lineTo(x, y))
        c.strokeStyle = '#424955'
        c.lineJoin = 'round'
        c.lineWidth = 8 * scale
        c.stroke()
        projected = route.map(pr)
        c.lineWidth = Math.max(2, scale * 1.5)
        for (let i = 0; i < N; i++) {
          c.strokeStyle = colors[D.state[lap][i]]
          c.beginPath()
          c.moveTo(...projected[i])
          c.lineTo(...projected[i + 1])
          c.stroke()
        }
        overlay()
        dirty = false
      },
    }
  }
}
