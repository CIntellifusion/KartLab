import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'

const mint = 0x54f5c6
const white = 0xeaf3f4

// Keep the original time samples for playback. Uniform distance samples are
// only used to lay out the scenery, so a slow apex doesn't get extra kerbs.
function circuit(points, length) {
  const metres = Number.isFinite(length) && length > 0 ? length : 500
  if (!Array.isArray(points) || points.length < 4) throw new Error('赛道至少需要三个不同的点')
  const timed = points.map(([x, y]) => new T.Vector3(x - points[0][0], 0, y - points[0][1]))
  const arc = [0]
  for (let i = 1; i < timed.length; i++) arc.push(arc[i - 1] + timed[i].distanceTo(timed[i - 1]))
  const total = arc.at(-1)
  if (!Number.isFinite(total) || total <= 0) throw new Error('赛道坐标无效')
  for (const p of timed) p.multiplyScalar(metres / total)

  const width = T.MathUtils.clamp(8, metres / 150, metres / 63)
  const half = width / 2
  const n = Math.ceil(metres / (width * 0.08))
  const steps = []
  let j = 1
  for (let i = 0; i < n; i++) {
    const s = (i / n) * total
    while (j < arc.length - 1 && arc[j] <= s) j++
    steps.push(timed[j - 1].clone().lerp(timed[j], (s - arc[j - 1]) / (arc[j] - arc[j - 1])))
  }
  const sample = (i) => steps[(i + n) % n]
  const directions = steps.map((_, i) =>
    sample(i + 2)
      .clone()
      .sub(sample(i - 2))
      .normalize()
  )
  const group = new T.Group()
  group.name = 'Circuit'
  const pos = [],
    colors = [],
    tint = new T.Color()
  function quad(a, b, c, d, color) {
    tint.setHex(color)
    for (const v of [a, b, c, c, b, d]) {
      pos.push(v.x, v.y, v.z)
      colors.push(tint.r, tint.g, tint.b)
    }
  }
  function batch(name) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    const mesh = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        roughness: 0.92,
      })
    )
    mesh.name = name
    group.add(mesh)
    pos.length = colors.length = 0
  }

  // Local cross sections use fractions of the track half width.
  function edge(i, side, height) {
    const p = sample(i),
      f = directions[i % n]
    return new T.Vector3(p.x - side * half * f.z, height * half, p.z + side * half * f.x)
  }
  function strip(i, left, right, y, top, color) {
    // Mirror both the cross section and its winding on the left of the road.
    if (left < 0 && right < 0) {
      ;[left, right] = [right, left]
      ;[y, top] = [top, y]
    }
    quad(edge(i, left, y), edge(i, right, top), edge(i + 1, left, y), edge(i + 1, right, top), color)
  }
  for (let i = 0; i < n; i++) {
    strip(i, -1, 1, 0, 0, 0x414e60)
    strip(i, 1.24, -1.24, -0.4, -0.4, 0x152530)
    for (const side of [-1, 1]) {
      strip(i, side, side * 1.24, 0, -0.06, 0x253c46)
      strip(i, side * 1.24, side * 1.24, -0.06, -0.4, 0x193241)
    }
  }
  batch('Asphalt')
  for (let i = 0; i < n; i++) {
    const before = directions[(i + n - 7) % n],
      after = directions[(i + 7) % n]
    const turn = before.x * after.z - before.z * after.x
    for (const side of [-1, 1]) {
      strip(i, side * 0.91, side * 0.97, 0.005, 0.005, 0xe0e8ef)
      if (turn * side > 0.095) {
        strip(i, side, side * 1.18, 0.008, 0.045, Math.floor(i / 3) % 2 ? white : 0xf65359)
      }
    }
    if (i > 1 && i < n - 2) strip(i, -0.046, 0.046, 0.009, 0.009, mint)
  }
  batch('Kerbs and markings')

  // A two-row chequered stripe, matching header panel and slim gantry uprights.
  const f = directions[0]
  function local(x, y, z) {
    return new T.Vector3((f.x * x - f.z * z) * half, y * half, (f.z * x + f.x * z) * half)
  }
  function block(x, y, z, w, h, d, color) {
    const vertices = Array.from({ length: 8 }, (_, i) =>
      local(x + (i & 1 ? w : -w) / 2, y + (i & 2 ? h : -h) / 2, z + (i & 4 ? d : -d) / 2)
    )
    for (const [a, b, c, d] of [
      [0, 4, 1, 5],
      [2, 3, 6, 7],
      [0, 1, 2, 3],
      [4, 6, 5, 7],
      [0, 2, 4, 6],
      [1, 5, 3, 7],
    ])
      quad(vertices[a], vertices[c], vertices[b], vertices[d], color)
  }
  for (let i = 0; i < 14; i++) {
    for (let row = 0; row < 2; row++) {
      const z = (i - 6.5) / 7,
        color = (i + row) % 2 ? 0x111b24 : white
      block((row - 0.5) / 7, 0.014, z, 1 / 7, 0.01, 1 / 7, color)
      block((row - 0.5) / 7, 1.12, z, 1 / 7, 0.02, 1 / 7, color)
    }
  }
  for (const side of [-1, 1]) {
    block(0, 0.45, side * 1.1, 0.18, 1.02, 0.13, 0x78929f)
    block(0, 1.03, side * 1.12, 0.32, 0.19, 0.24, mint)
  }
  block(0, 1.01, 0, 0.3, 0.2, 2, 0x1b3346)
  batch('Start and finish')
  return { group, timed, width }
}

function release(root) {
  root.traverse((obj) => {
    obj.geometry?.dispose()
    obj.material?.dispose()
  })
  root.removeFromParent()
}

export function createScene(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true })
  renderer.setClearColor(0x0c151f)
  const scene = new T.Scene()
  const sun = new T.DirectionalLight(0xfff5e7, 1.65)
  sun.position.set(-3, 8, 4)
  scene.add(new T.HemisphereLight(0xf2faff, 0x8299b5, 2.1), sun)
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 5000)
  camera.position.set(0, 2, 1)
  const controls = new OrbitControls(camera, canvas)
  controls.minZoom = 0.55
  controls.maxZoom = 10
  controls.maxPolarAngle = Math.PI * 0.445
  controls.zoomToCursor = true
  const grid = new T.GridHelper(1, 100, 0x2b4457, 0x243949)
  grid.material.transparent = true
  grid.material.opacity = 0.48
  grid.visible = false
  const pointer = new T.Group()
  pointer.visible = false
  for (const [radius, color, opacity] of [
    [1.65, mint, 0.18],
    [1, 0x081a27, 1],
    [0.79, mint, 1],
    [0.41, 0xffffff, 1],
  ]) {
    const dot = new T.Mesh(
      new T.CircleGeometry(radius, 40),
      new T.MeshBasicMaterial({
        color,
        opacity,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      })
    )
    dot.renderOrder = 1 + pointer.children.length
    pointer.add(dot)
  }
  scene.add(grid, pointer)
  let route,
    span = new T.Vector3(1, 1, 1),
    frame = 0,
    disposed = false
  function invalidate() {
    if (frame || disposed) return
    frame = requestAnimationFrame(() => {
      frame = 0
      if (!canvas.clientHeight || !canvas.clientWidth) return
      pointer.quaternion.copy(camera.quaternion)
      pointer.scale.setScalar((camera.top * 2 * 10) / (camera.zoom * canvas.clientHeight))
      renderer.render(scene, camera)
    })
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h || disposed) return
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    renderer.setSize(w, h, false)
    const aspect = w / h
    const half = 0.59 * Math.max(span.x / aspect, span.z * 0.86 + span.y * 0.52)
    camera.left = -half * aspect
    camera.right = half * aspect
    camera.top = half
    camera.bottom = -half
    camera.updateProjectionMatrix()
    invalidate()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  controls.addEventListener('change', invalidate)
  resize()

  function move(phase) {
    if (!route || !Number.isFinite(phase) || disposed) return
    const { timed, width } = route
    const time = T.MathUtils.clamp(phase, 0, 1) * (timed.length - 1)
    if (time === route.time) return
    route.time = time
    const i = Math.min(Math.floor(time), timed.length - 2)
    pointer.position.lerpVectors(timed[i], timed[i + 1], time - i)
    pointer.position.y = width * 0.18
    pointer.visible = true
    invalidate()
  }
  function show(points, { length } = {}) {
    if (disposed) return
    const next = circuit(points, length)
    if (route) release(route.group)
    route = next
    scene.add(route.group)
    const bounds = new T.Box3().setFromObject(route.group)
    span = bounds.getSize(new T.Vector3())
    const center = bounds.getCenter(new T.Vector3())
    const extent = Math.max(span.x, span.z)
    grid.position.copy(center)
    grid.position.y = -route.width * 0.24
    grid.scale.setScalar(extent * 6)
    grid.visible = true
    camera.position.copy(center).add(new T.Vector3(0, extent * 2, extent * 1.2))
    camera.near = extent * 0.01
    camera.far = extent * 6
    camera.zoom = 1
    controls.target.copy(center)
    controls.update()
    resize()
    move(0)
  }
  async function exportGlb() {
    if (!route || disposed) throw new Error('请先生成赛道')
    const data = await new GLTFExporter().parseAsync(route.group, { binary: true })
    return new Blob([data], { type: 'model/gltf-binary' })
  }
  function dispose() {
    if (disposed) return
    disposed = true
    observer.disconnect()
    cancelAnimationFrame(frame)
    controls.removeEventListener('change', invalidate)
    controls.dispose()
    release(scene)
    renderer.dispose()
    route = null
  }
  return { show, move, exportGlb, dispose }
}
