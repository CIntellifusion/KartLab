// Road and scenery for the two traces with no original Baolong GLB.
// The pavement shares its centre, widths and kerb intervals with the physics.
// Trackside buildings, plantings and light positions are visual approximations.
import brand from '../brand.json' with { type: 'json' }
import * as T from 'three'
import { grain, rand, sky, texture, treeTexture } from './landscape.js'
import { P, N, at, bounds, isShanghai, length, lookup, project, sample, curbs } from './track.js'

const pi = Math.PI
const dark = 0x20252c,
  white = 0xebece5
function insert(scene, mesh, x = 0, y = 0, z = 0, yaw = 0) {
  mesh.position.set(x, y, z)
  mesh.rotation.y = -yaw
  scene.add(mesh)
  return mesh
}
// One draw for all cuboids with common lighting, including supports and lane paint.
function boxes(scene) {
  const rows = []
  return {
    add: (x, y, z, w, h, d, col, yaw = 0, tilt = 0) => rows.push([x, y, z, w, h, d, col, yaw, tilt]),
    finish() {
      const m = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), rows.length)
      const o = new T.Object3D()
      rows.forEach(([x, y, z, w, h, d, col, yaw, tilt], i) => {
        o.position.set(x, y, z)
        o.scale.set(w, h, d)
        o.rotation.set(0, -yaw, tilt, 'YXZ')
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
        m.setColorAt(i, new T.Color(col))
      })
      m.castShadow = true
      m.receiveShadow = true
      scene.add(m)
    },
  }
}

function road(scene, box) {
  const grit = grain()
  const yard = new T.Mesh(
    new T.PlaneGeometry(650, 650),
    new T.MeshLambertMaterial({ color: isShanghai ? 0x5b6262 : 0x777970 })
  )
  yard.rotation.x = -pi / 2
  yard.receiveShadow = true
  insert(scene, yard, bounds.x, -0.078, bounds.z)
  const roadMat = new T.MeshStandardMaterial({
    color: isShanghai ? 0xe2e7eb : 0xfffff9,
    map: grit,
    roughness: 0.84,
    metalness: 0.03,
    side: T.DoubleSide,
  })
  if (!isShanghai) roadMat.color.multiplyScalar(1.4)
  const paint = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })
  function ribbon(offsets, height, mat, color) {
    const pos = [],
      tex = [],
      indices = [],
      colors = []
    for (let i = 0; i <= N; i++) {
      const [left, right] = offsets(i, P[i][4] / 2)
      const a = sample(i, left),
        b = sample(i, right)
      pos.push(a.x, height, a.z, b.x, height, b.z)
      tex.push(a.x / 6.5, a.z / 6.5, b.x / 6.5, b.z / 6.5)
      const tint = new T.Color(color)
      colors.push(...tint.toArray(), ...tint.toArray())
      const j = i * 2
      if (i) indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(tex, 2))
    g.setIndex(indices)
    g.computeVertexNormals()
    const mesh = new T.Mesh(g, mat)
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  ribbon((i, w) => [-w - 0.49, w + 0.49], 0, roadMat, white)
  for (const sign of [-1, 1]) {
    ribbon((i, w) => [(w - 0.14) * sign, w * sign], 0.011, paint, isShanghai ? white : 0x81cde9)
    ribbon(
      (i, w) => [(w + 0.024) * sign, (w + 0.46) * sign],
      0.01,
      paint,
      isShanghai ? 0x58bacb : 0x457f9b
    )
  }
  for (const [sign, start, end] of curbs) {
    const first = at(lookup(start, 0), 1),
      last = end >= P[N][0] ? length : at(lookup(end, 0), 1)
    const blocks = Math.max(1, Math.round((last - first) / 0.96))
    for (let i = 0; i < blocks; i++) {
      const a = lookup(first + ((last - first) * i) / blocks, 1),
        b = lookup(first + ((last - first) * (i + 1)) / blocks, 1)
      const p = sample(a, sign * (at(a, 4) / 2 + 0.09)),
        q = sample(b, sign * (at(b, 4) / 2 + 0.09))
      const dx = q.x - p.x,
        dz = q.z - p.z
      box(
        (p.x + q.x) / 2,
        0.014,
        (p.z + q.z) / 2,
        Math.hypot(dx, dz) + 0.009,
        0.028,
        0.45,
        i % 2 ? white : isShanghai ? 0xec5e36 : 0x1887bb,
        Math.atan2(dz, dx)
      )
    }
  }
  if (isShanghai) {
    // Parallel white lines around the two staggered rows on the grid.
    for (let i = 0; i < 34; i++) {
      const a = lookup(length - i, 1),
        b = lookup(length - i - 1, 1)
      for (const sign of [-1, 1]) {
        const p = sample(a, at(a, 4) * 0.37 * sign),
          q = sample(b, at(b, 4) * 0.37 * sign)
        const dx = q.x - p.x,
          dz = q.z - p.z
        box(
          (p.x + q.x) / 2,
          0.011,
          (p.z + q.z) / 2,
          Math.hypot(dx, dz) + 0.01,
          0.012,
          0.098,
          white,
          Math.atan2(dz, dx)
        )
      }
    }
  }
  // Alternating stripe and the starting boxes before the measured gate.
  const gate = sample(0),
    w = P[0][4]
  const cells = Math.ceil(w / 0.35)
  const stripe = localFrame(gate, box)
  for (let i = 0; i < cells; i++)
    for (let j = 0; j < 2; j++)
      stripe(
        (j - 0.5) * 0.34,
        0.015,
        w * ((i + 0.5) / cells - 0.5),
        0.34,
        0.013,
        w / cells,
        (i + j) % 2 ? white : dark
      )
  for (let i = 0; i < (isShanghai ? 7 : 4); i++) {
    const u = lookup(length - 3.5 - i * 3.9, 1),
      p = sample(u, (i % 2 ? 1 : -1) * at(u, 4) * 0.21)
    const grid = localFrame(p, box)
    grid(0, 0.013, 0, 0.085, 0.012, 1.83, white)
    for (const s of [-1, 1]) grid(-0.23, 0.013, s * 0.88, 0.46, 0.012, 0.07, white)
  }
}

function localFrame(p, box) {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  return (x, y, z, w, h, d, color, yaw = 0, tilt = 0) =>
    box(p.x + c * x - s * z, y, p.z + s * x + c * z, w, h, d, color, p.yaw + yaw, tilt)
}
function plaque(scene, tex, w, h, p, y, yaw) {
  const panel = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide })
  )
  return insert(scene, panel, p.x, y, p.z, yaw)
}

// A bank of service bays on the grid straight. Pick only an unoccupied
// trackside footprint: reconstructed neighboring lanes can be close by.
function serviceArea(scene, box) {
  const garageMap = texture(384, 192, (c, w, h) => {
    c.fillStyle = isShanghai ? '#576f7d' : '#3d4c57'
    c.fillRect(0, 0, w, h)
    for (let x = 0; x < w; x += 7) {
      c.fillStyle = '#1622313a'
      c.fillRect(x, 0, 2, h)
      c.fillStyle = '#ffffff23'
      c.fillRect(x + 3, 0, 1, h)
    }
    c.fillStyle = '#122635'
    c.fillRect(12, 62, 360, 126)
    c.fillStyle = '#627c88'
    c.fillRect(12, 97, 360, 14)
    c.fillStyle = '#dedfd7'
    c.fillRect(13, 67, 356, 4)
    for (let i = 0; i < 5; i++) {
      c.fillStyle = '#ced5ce'
      c.fillRect(4 + 75 * i, 122, 60, 68)
      c.fillStyle = '#506b74'
      c.fillRect(11 + 75 * i, 137, 45, 53)
    }
    c.fillStyle = isShanghai ? '#dde6e4' : '#e24738'
    c.fillRect(0, 10, 384, 36)
    c.fillStyle = isShanghai ? '#233446' : '#f5faf8'
    c.font = 'italic 900 22px Arial'
    c.textAlign = 'center'
    c.fillText(brand.name + '    /    PIT LANE', 192, 36, 348)
  })
  let count = 0
  for (let d = 9; d <= 39; d += 6) {
    const u = lookup(length - d, 1),
      p = sample(u)
    const f = localFrame(p, box)
    const side = -(at(u, 4) / 2 + 2.15)
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw)
    function point(x, z) {
      return { x: p.x + c * x - s * z, z: p.z + s * x + c * z }
    }
    let clear = true
    for (const forward of [-3, 0, 3])
      for (const offset of [side, side - 2, side - 4]) {
        const q = point(forward, offset),
          road = project(q.x, q.z)
        if (road.dist < road.half + 1.2) clear = false
      }
    if (!clear) continue
    f(0, 1.78, side - 2, 6.02, 3.62, 4, 0x596c79)
    f(0, 3.66, side - 1.61, 6.08, 0.17, 5.08, 0xb4bcc4)
    f(0, 3.51, side + 0.89, 6, 0.15, 0.1, isShanghai ? 0xb6e5ed : 0xd83928)
    for (const x of [-2.86, 2.86]) f(x, 1.8, side + 0.76, 0.09, 3.6, 0.09, 0x596673)
    const q = point(0, side + 0.04)
    plaque(scene, garageMap, 5.95, 3.43, q, 1.75, p.yaw)
    count++
    if (!isShanghai && count === 3) break
  }
}

function perimeter(scene, box) {
  const { minX, maxX, minZ, maxZ, x, z, w, h } = bounds
  const fenceColor = isShanghai ? 0xb94c30 : 0x306653
  const meshMap = texture(128, 128, (c, w, h) => {
    c.strokeStyle = isShanghai ? '#984c3d' : '#335544'
    c.lineWidth = 2.1
    for (let i = -128; i <= 256; i += 16) {
      c.beginPath()
      c.moveTo(i, 0)
      c.lineTo(i + h, h)
      c.moveTo(i, 0)
      c.lineTo(i - h, h)
      c.stroke()
    }
  })
  meshMap.wrapS = meshMap.wrapT = T.RepeatWrapping
  const fenceMat = new T.MeshLambertMaterial({ map: meshMap, alphaTest: 0.27, side: T.DoubleSide })
  const houses = texture(256, 256, (c, w, h) => {
    c.fillStyle = '#c9b6a2'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 5; j++) {
        const x = i * 51,
          y = j * 50
        c.fillStyle = '#8a7267'
        c.fillRect(x + 3, y + 3, 45, 48)
        c.fillStyle = rand() > 0.8 ? '#ffce84' : '#555665'
        c.fillRect(x + 10, y + 9, 31, 25)
        c.fillStyle = '#d5c1ad'
        c.fillRect(x + 24, y + 8, 2, 26)
        c.fillRect(x + 1, y + 35, 50, 8)
      }
  })
  const buildingMat = new T.MeshLambertMaterial({ map: houses })
  const houseGeometry = new T.BoxGeometry()
  const treeLocations = []
  // Build a rectangular perimeter beyond the bounding box of the course.
  for (const [xx, zz, span, rot] of [
    [x, minZ - 8, w + 16, 0],
    [maxX + 8, z, h + 16, pi / 2],
    [x, maxZ + 8, w + 16, pi],
    [minX - 8, z, h + 16, pi * 1.5],
  ]) {
    const c = Math.cos(rot),
      s = Math.sin(rot)
    const f = localFrame({ x: xx, z: zz, yaw: rot }, box)
    if (isShanghai && (rot === 0 || rot === pi / 2)) {
      // Pale perimeter wall opposite the grid, and acoustic panels over
      // the blue-grey industrial facade along the following side.
      const high = rot === 0
      f(0, 1.8, 0, span, 3.8, 0.28, high ? 0xc2d3d9 : 0xf0ede5)
      f(0, 0.72, 0.13, span, 1.63, 0.18, high ? 0x284457 : 0xdbe4df)
      if (high) f(0, 4.65, 0, span, 2.04, 0.25, 0x344956)
      for (let a = -span / 2; a <= span / 2; a += 3.25) {
        f(a, high ? 2.81 : 1.84, 0.22, 0.124, high ? 5.71 : 3.92, 0.19, high ? 0x9eabb0 : 0xdee4e8)
        if (high) for (const y of [4.15, 4.65, 5.15]) f(a + 1.625, y, 0.166, 3.25, 0.052, 0.07, 0x496075)
      }
      f(0, high ? 5.7 : 3.8, 0, span, 0.11, 0.34, 0xafbfca)
    } else {
      const g = new T.PlaneGeometry(span, 2.61)
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * span) / 2.6)
      insert(scene, new T.Mesh(g, fenceMat), xx, 1.46, zz, rot)
      f(0, 0.085, 0, span, 0.32, 0.27, isShanghai ? 0xc4c1b4 : 0x767d79)
      f(0, 2.77, 0, span, 0.047, 0.056, fenceColor)
      for (let a = -span / 2; a < span / 2; a += 3.4) f(a, 1.398, 0, 0.078, 2.94, 0.078, fenceColor)
    }
    if (!isShanghai) f(0, 0.84, -4, span + 2, 2, 0.34, 0x374a2c)
    for (let a = -span / 2; a < span / 2; a += isShanghai ? 4.2 : 1.9) {
      const r = rand() * 10 + (isShanghai ? 7 : 2)
      treeLocations.push([
        xx + c * a + s * r,
        zz + s * a - c * r,
        isShanghai ? 3.5 + rand() * 5 : 7.5 + rand() * 9,
      ])
      if (!isShanghai)
        treeLocations.push([xx + c * a + s * (r + 3), zz + s * a - c * (r + 3), 3 + rand() * 4])
    }
    for (let a = -span / 2; a < span / 2; a += 18 + rand() * 7) {
      const r = 21 + rand() * 22
      if (!isShanghai) {
        treeLocations.push([xx + c * a + s * r, zz + s * a - c * r, 11 + rand() * 8])
        continue
      }
      const x = xx + c * a + s * r,
        z = zz + s * a - c * r,
        h = 9 + rand() * 10
      const building = insert(scene, new T.Mesh(houseGeometry, buildingMat), x, h / 2, z, rot)
      building.scale.set(18, h, 9)
      box(x, h, z, 18.3, 0.74, 9.4, 0x824837, rot)
      box(x, h + 0.75, z, 6, 0.8, 4, 0xa28c7a, rot)
    }
  }
  // Tree islands set back from the outside of the turns.
  if (!isShanghai)
    for (let i = 0; i < length; i += 3.3) {
      const u = lookup(i, 1)
      const p = sample(u),
        centerDot = (x - p.x) * -Math.sin(p.yaw) + (z - p.z) * Math.cos(p.yaw)
      const side = centerDot > 0 ? -1 : 1,
        q = sample(u, side * (7 + rand() * 3.5))
      if (
        q.x > minX - 3 &&
        q.x < maxX + 3 &&
        q.z > minZ - 3 &&
        q.z < maxZ + 3 &&
        project(q.x, q.z).dist > 7.2 &&
        Math.abs(i - length) > 26
      )
        treeLocations.push([q.x, q.z, isShanghai ? 3 + rand() * 4 : 5 + rand() * 6])
    }
  const o = new T.Object3D()
  for (let k = 0; k < 4; k++) {
    const rows = treeLocations.filter((_, i) => i % 4 === k)
    const mat = new T.MeshBasicMaterial({
      side: T.DoubleSide,
      map: treeTexture(k),
      alphaTest: 0.42,
      alphaToCoverage: true,
    })
    const m = new T.InstancedMesh(new T.PlaneGeometry(), mat, 2 * rows.length)
    for (const [i, [x, z, h]] of rows.entries()) {
      const phi = rand() * pi
      o.position.set(x, 0.48 * h - 0.2, z)
      o.scale.set(h * (0.78 + rand() * 0.4), h, 1)
      const tint = new T.Color().setScalar((isShanghai ? 0.34 : 0.65) * (0.76 + rand() * 0.55))
      for (let j = 0; j < 2; j++) {
        o.rotation.y = phi + j * pi * 0.5
        o.updateMatrix()
        m.setMatrixAt(2 * i + j, o.matrix)
        m.setColorAt(2 * i + j, tint)
      }
    }
    m.castShadow = true
    scene.add(m)
  }
}

function lights(scene, box) {
  const glow = texture(64, 64, (c, w, h) => {
    const r = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    r.addColorStop(0, '#fff')
    r.addColorStop(0.18, '#ffffff60')
    r.addColorStop(1, '#ffffff00')
    c.fillStyle = r
    c.fillRect(0, 0, w, h)
  })
  const flareMaterial = (color) =>
    new T.SpriteMaterial({
      color,
      map: glow,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    })
  const cold = flareMaterial(0xfffae4),
    green = flareMaterial(0x2fff8f)
  const greenPool = new T.MeshBasicMaterial({
    map: glow,
    transparent: true,
    color: 0x32ff80,
    opacity: 0.28,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const led = new T.MeshBasicMaterial({ color: 0xfefff1 }),
    signal = new T.MeshBasicMaterial({ color: 0x42ff90 })
  function flare(x, y, z, size, material) {
    const sprite = new T.Sprite(material)
    sprite.scale.set(size, size, 1)
    insert(scene, sprite, x, y, z)
  }
  function post(p) {
    const f = localFrame(p, box)
    f(0, 4.78, 0, 0.109, 9.65, 0.109, 0xc7cccb)
    f(0, 0.52, 0, 0.28, 1.04, 0.28, 0x808384)
    f(0, 9.5, 0, 1.56, 0.51, 0.22, 0x8e8e8a)
    for (let j = -1; j < 2; j++) f(j * 0.52, 9.56, 0, 0.51, 0.42, 0.37, white)
    if (!isShanghai) return
    insert(scene, new T.Mesh(new T.BoxGeometry(1.55, 0.38, 0.4), led), p.x, 9.56, p.z, p.yaw)
    flare(p.x, 9.56, p.z, 5.5, cold)
  }
  let j = 0
  for (let d = 20; d < length - 10; d += isShanghai ? 25 : 37) {
    const u = lookup(d, 1),
      side = j++ % 2 ? 1 : -1
    for (const s of [side, -side]) {
      const p = sample(u, s * (at(u, 4) / 2 + 1.23))
      if (project(p.x, p.z).dist < at(u, 4) / 2 + 0.88) continue
      if (!isShanghai || j % 2) post(p)
      else {
        box(p.x, 1.25, p.z, 0.107, 2.51, 0.107, 0xa9b0b1)
        insert(scene, new T.Mesh(new T.BoxGeometry(0.22, 0.395, 0.688), signal), p.x, 1.97, p.z, p.yaw)
        flare(p.x, 1.97, p.z, 2.95, green)
        const q = sample(u, s * (at(u, 4) / 2 - 0.35))
        const bounce = insert(
          scene,
          new T.Mesh(new T.PlaneGeometry(4.8, 3.2), greenPool),
          q.x,
          0.033,
          q.z
        )
        bounce.rotation.set(-pi / 2, p.yaw, 0, 'YXZ')
      }
      break
    }
  }
  const p = sample(0),
    f = localFrame(p, box)
  const side = P[0][4] / 2 + 0.55
  f(0, 2.79, -side, 0.15, 5.6, 0.16, dark)
  const beam = isShanghai ? side * 2 : side + 1
  f(0, 5.5, -side + beam / 2, 0.17, 0.16, beam, dark)
  if (isShanghai) {
    f(0, 2.79, side, 0.15, 5.6, 0.16, dark)
    // Open timing truss with retroreflective end panels.
    const pieces = Math.max(9, Math.round((2 * side) / 0.54)),
      dz = (2 * side) / pieces
    f(0, 6.16, 0, 0.11, 0.11, side * 2, dark)
    for (let j = 0; j < pieces; j++) {
      const z = -side + (j + 0.5) * dz
      const p1 = sample(0, z)
      const br = new T.Mesh(
        new T.BoxGeometry(0.1, Math.hypot(0.66, dz), 0.072),
        new T.MeshLambertMaterial({ color: dark })
      )
      insert(scene, br, p1.x, 5.83, p1.z, p.yaw)
      br.rotation.order = 'YXZ'
      br.rotation.x = Math.atan(dz / 0.66) * (j % 2 ? 1 : -1)
    }
    for (const sign of [-1, 1]) {
      const q = sample(0, side * 0.694 * sign)
      insert(scene, new T.Mesh(new T.BoxGeometry(0.21, 0.47, 1.1), signal), q.x, 4.98, q.z, p.yaw)
      flare(q.x, 4.98, q.z, 3.65, green)
    }
  } else {
    f(0, 4.98, -side, 0.085, 0.08, 0.1, dark)
    const q = sample(0, -side + 0.78)
    const diagonal = insert(
      scene,
      new T.Mesh(new T.BoxGeometry(0.061, 1.95, 0.061), new T.MeshLambertMaterial({ color: dark })),
      q.x,
      4.88,
      q.z,
      p.yaw
    )
    diagonal.rotation.order = 'YXZ'
    diagonal.rotation.x = 0.88
  }
  f(0, 4.96, 0, 0.23, 0.98, 4.63, 0x191d21)
  const sign = texture(1024, 128, (c, w, h) => {
    c.fillStyle = '#161b22'
    c.fillRect(0, 0, w, h)
    c.fillStyle = isShanghai ? '#a6ecfc' : '#e5e8e7'
    c.font = 'italic 900 95px Arial'
    c.textAlign = 'center'
    c.fillText(isShanghai ? 'CIRCUIT 02' : 'CIRCUIT 03', 381, 99, 660)
    c.fillStyle = isShanghai ? '#75edb1' : '#54c7ff'
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++)
        if ((i + j) % 2 === 0) c.fillRect(769 + i * 34 - j * 8, 17 + j * 33, 34, 34)
  })
  for (const dir of [-1, 1]) {
    const face = { x: p.x + dir * 0.12 * Math.cos(p.yaw), z: p.z + dir * 0.12 * Math.sin(p.yaw) }
    plaque(scene, sign, 4.59, 0.54, face, 5.142, p.yaw - dir * pi * 0.5)
  }
  const lamp = new T.MeshBasicMaterial({ color: 0x62ff89 })
  for (let i = -2; i <= 2; i++) {
    const x = p.x - 0.143 * Math.cos(p.yaw) - 0.39 * i * Math.sin(p.yaw)
    const z = p.z - 0.143 * Math.sin(p.yaw) + 0.39 * i * Math.cos(p.yaw)
    insert(scene, new T.Mesh(new T.CircleGeometry(0.115, 20), lamp), x, 4.674, z, p.yaw + pi / 2)
  }
  return lamp
}

export function buildCircuit(scene) {
  const b = boxes(scene)
  const background = sky(scene)
  road(scene, b.add)
  perimeter(scene, b.add)
  serviceArea(scene, b.add)
  const lamp = lights(scene, b.add)
  b.finish()
  return { sky: background, lamp }
}
