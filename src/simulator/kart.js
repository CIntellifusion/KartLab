// The rental kart at Baolong. All positions below are in metres (+X forward, +Z right).
// Approximate dimensions. The shell, roll hoop and plate follow visible karts in the
// pit queue. The player’s own rear plate is out of frame, so 04 identifies the reference lap.
import brand from '../brand.json' with { type: 'json' }
import * as T from 'three'
import { venue, isBaolong, isShanghai } from './track.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const V = (...a) => new T.Vector3(...a)
const up = V(0, 1, 0),
  pi = Math.PI
const black = 0x111620,
  rubber = 0x191f29,
  dark = 0x272f39,
  grey = 0x3d4750,
  silver = 0xb2c0c9,
  white = 0xf5f5ee
const red = isBaolong ? 0xee2353 : isShanghai ? 0xff462a : 0x167ac8,
  wine = isBaolong ? 0x940f3e : isShanghai ? 0x861b15 : 0x143060,
  yellow = 0xffc339,
  fabric = 0xe3e8e8

// Batch static parts per joint in a single indexed vertex-colour mesh.
class Parts {
  constructor() {
    this.p = []
    this.n = []
    this.c = []
    this.i = []
  }
  add(g, color, p = [0, 0, 0], rot = null) {
    if (rot)
      g.applyQuaternion(rot.isQuaternion ? rot : new T.Quaternion().setFromEuler(new T.Euler(...rot)))
    g.translate(...p)
    const { position, normal } = g.attributes,
      start = this.p.length / 3,
      tint = new T.Color(color)
    for (let i = 0; i < position.count; i++) {
      this.p.push(position.getX(i), position.getY(i), position.getZ(i))
      this.n.push(normal.getX(i), normal.getY(i), normal.getZ(i))
      this.c.push(tint.r, tint.g, tint.b)
    }
    for (let i = 0, n = g.index?.count ?? position.count; i < n; i++)
      this.i.push(start + (g.index ? g.index.getX(i) : i))
    g.dispose()
    return this
  }
  box(p, size, c, r = 0, rot = null) {
    const g = r ? new RoundedBoxGeometry(...size, 1, r) : new T.BoxGeometry(...size)
    return this.add(g, c, p, rot)
  }
  oval(p, size, c, rot = null, n = 14) {
    return this.add(new T.SphereGeometry(1, n, Math.ceil(n * 0.65)).scale(...size), c, p, rot)
  }
  rod(a, b, r, c, r2 = r, n = 10) {
    const v = V(...b).sub(V(...a))
    return this.add(
      new T.CylinderGeometry(r2, r, v.length(), n),
      c,
      V(...a)
        .addScaledVector(v, 0.5)
        .toArray(),
      new T.Quaternion().setFromUnitVectors(up, v.normalize())
    )
  }
  hose(points, r, c, n = 20, loop = false, segments = 8) {
    const curve = new T.CatmullRomCurve3(
      points.map((a) => V(...a)),
      loop
    )
    return this.add(new T.TubeGeometry(curve, n, r, segments, loop), c)
  }
  // Profile rows are X, upper Y, half-width, lower Y, and optional Z offset.
  shell(rows, c) {
    const g = new T.BufferGeometry(),
      p = [],
      indices = []
    rows.forEach(([x, h, w, y, z = 0], i) => {
      const a = w * 0.8,
        b = h - (h - y) * 0.14
      for (const [side, t] of [
        [-w, y],
        [-w, b],
        [-a, h],
        [a, h],
        [w, b],
        [w, y],
      ])
        p.push(x, t, z + side)
      const k = i * 6
      if (i)
        for (let j = 0; j < 6; j++) {
          const l = k + j,
            r = k + ((j + 1) % 6)
          indices.push(l - 6, r - 6, l, r - 6, r, l)
        }
      if (i === 0 || i === rows.length - 1)
        for (let j = 1; j < 5; j++) indices.push(k, k + (i ? j : j + 1), k + (i ? j + 1 : j))
    })
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    g.setIndex(indices)
    const flat = g.toNonIndexed()
    flat.computeVertexNormals()
    return this.add(flat, c)
  }
  mesh(parent, mat) {
    const g = new T.BufferGeometry()
    for (const [key, a] of [
      ['position', this.p],
      ['normal', this.n],
      ['color', this.c],
    ])
      g.setAttribute(key, new T.Float32BufferAttribute(a, 3))
    g.setIndex(this.i)
    const m = new T.Mesh(g, mat)
    m.castShadow = true
    parent.add(m)
    return m
  }
}

function decals(parent) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const c = canvas.getContext('2d')
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = '#ffc535'
  c.beginPath()
  c.moveTo(19, 0)
  c.lineTo(237, 0)
  c.lineTo(256, 176)
  c.lineTo(0, 176)
  c.closePath()
  c.fill()
  c.fillStyle = '#18171d'
  c.font = 'italic 900 170px Arial, sans-serif'
  c.fillText('04', 123, 99)
  c.fillStyle = venue === 'xingang' ? '#4ed6ff' : '#ff315d'
  c.font = isBaolong ? 'italic 900 89px Arial, sans-serif' : 'italic 900 68px Arial, sans-serif'
  if (isBaolong) c.fillText('BL RACING', 647, 76)
  else c.fillText(brand.name, 636, 76, 484)
  for (const x of [298, 911])
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        if ((i + j) % 2 === 0) c.fillRect(x + 26 * i - 7 * j, 34 + 24 * j, 26, 24)
  c.fillStyle = '#f5f4ec'
  c.font = 'italic 900 165px Arial, sans-serif'
  c.fillText(venue.toUpperCase(), 512, 295, 1000)
  c.fillStyle = '#fff'
  for (let i = 0; i < 4; i++) c.fillRect(11 + i * 62, 423, 48, 45)
  c.fillStyle = venue === 'xingang' ? '#32b8ee' : '#f8315b'
  c.fillRect(259, 423, 753, 45)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  const material = new T.MeshBasicMaterial({ map: tex, alphaTest: 0.35, side: T.DoubleSide })
  const g = new T.BufferGeometry(),
    positions = [],
    indices = [],
    uv = []
  function paint(center, right, top, x, y, w, h) {
    const k = positions.length / 3
    for (const [i, j] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      positions.push(
        ...V(...center)
          .addScaledVector(V(...right), i - 0.5)
          .addScaledVector(V(...top), j - 0.5)
          .toArray()
      )
      uv.push((x + i * w) / 1024, 1 - (y + (1 - j) * h) / 512)
    }
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  paint([-0.501, 0.877, 0], [0, 0, 0.204], [0, 0.148, 0], 0, 0, 256, 176)
  paint([-0.9, 0.264, 0], [0, 0, 0.356], [0.038, 0.061, 0], 265, 0, 750, 150)
  paint([0.534, 0.45, 0], [0, 0, -0.242], [-0.105, 0.077, 0], 0, 0, 256, 176)
  for (const s of [-1, 1]) {
    paint([0, 0.257, 0.617 * s], [0.436 * s, 0, 0], [0, 0.066, 0], 0, 188, 1024, 197)
    paint([0.01, 0.121, 0.676 * s], [0.69 * s, 0, 0], [0, 0.039, 0], 0, 410, 1024, 72)
    paint([-0.963, 0.091, 0.38 * s], [0, 0, 0.244 * s], [0, 0.021, 0], 0, 410, 1024, 72)
  }
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  const mesh = new T.Mesh(g, material)
  mesh.name = venue + ' 04'
  parent.add(mesh)
}

function body(parent, mat) {
  const b = new Parts()
  b.box([0, 0.073, 0], [1.63, 0.073, 1.04], black, 0.03)
  b.box([0.39, 0.118, 0], [0.89, 0.075, 0.66], silver, 0.028)
  b.rod([-0.566, 0.145, -0.54], [-0.566, 0.145, 0.54], 0.029, silver)
  b.rod([0.53, 0.135, -0.52], [0.53, 0.135, 0.52], 0.013, silver)
  // Low continuous crash bumper with an inset lower lip and countersunk fasteners.
  for (const s of [-1, 1]) {
    b.box([s * 0.933, 0.132, 0], [0.057, 0.193, 1.116], rubber, 0.012)
    b.box([0, 0.132, s * 0.651], [1.607, 0.193, 0.046], rubber, 0.01)
    b.box([s * 0.939, 0.051, 0], [0.058, 0.017, 1.11], black, 0.004)
    b.box([0.003, 0.051, s * 0.657], [1.6, 0.017, 0.045], black, 0.004)
    b.box([s * 0.966, 0.154, 0], [0.012, 0.048, 0.39], black, 0.006)
    for (const z of [-1, 1]) {
      const rot = [0, 0.656 * s * z, 0]
      b.box([s * 0.863, 0.132, z * 0.604], [0.194, 0.193, 0.044], rubber, 0.008, rot)
      b.box([s * 0.866, 0.051, z * 0.609], [0.195, 0.017, 0.044], black, 0.005, rot)
      b.box([s * 0.963, 0.168, z * 0.407], [0.009, 0.033, 0.136], 0x080c11, 0.004)
      b.box([s * 0.59, 0.143, z * 0.676], [0.175, 0.069, 0.007], 0x090c12, 0.003)
      for (const y of [0.078, 0.183]) {
        b.rod([0.961 * s, y, 0.506 * z], [0.967 * s, y, 0.506 * z], 0.009, silver, 0.009, 6)
        b.rod([0.758 * s, y, 0.674 * z], [0.758 * s, y, 0.679 * z], 0.009, silver, 0.009, 6)
        b.rod([0.381 * s, y, 0.674 * z], [0.381 * s, y, 0.679 * z], 0.008, silver, 0.008, 6)
      }
      b.rod([s * 0.966, 0.154, z * 0.152], [s * 0.973, 0.154, z * 0.152], 0.009, silver, 0.009, 6)
    }
    b.hose(
      [
        [-0.88, 0.18, 0.32 * s],
        [-0.37, 0.224, 0.332 * s],
        [0.15, 0.211, 0.315 * s],
        [0.5, 0.176, 0.294 * s],
        [0.81, 0.177, 0.308 * s],
      ],
      0.026,
      wine,
      14
    )
    b.rod([0.23, 0.18, 0.33 * s], [0.4, 0.21, 0.58 * s], 0.013, silver)
    b.rod([-0.23, 0.18, 0.33 * s], [-0.36, 0.22, 0.58 * s], 0.013, silver)
    // Side pods and wheel covers.
    b.box([-0.012, 0.212, 0.482 * s], [0.695, 0.167, 0.264], wine, 0.035)
    b.shell(
      [
        [-0.36, 0.263, 0.11, 0.214, 0.489 * s],
        [-0.242, 0.316, 0.132, 0.216, 0.482 * s],
        [0.209, 0.316, 0.132, 0.216, 0.482 * s],
        [0.355, 0.262, 0.11, 0.216, 0.489 * s],
      ],
      red
    )
    b.box([0.01, 0.318, 0.527 * s], [0.416, 0.005, 0.045], white, 0, [0, -0.077, 0])
    b.box([0.0, 0.319, 0.469 * s], [0.427, 0.004, 0.021], black, 0, [0, -0.077, 0])
    b.rod([0.64, 0.156, 0.152 * s], [0.757, 0.298, 0.15 * s], 0.03, s === 1 ? 0x25926a : red)
    b.shell(
      [
        [-0.89, 0.19, 0.13, 0.142, 0.494 * s],
        [-0.791, 0.299, 0.121, 0.179, 0.494 * s],
        [-0.702, 0.338, 0.122, 0.19, 0.494 * s],
        [-0.466, 0.341, 0.12, 0.197, 0.494 * s],
        [-0.373, 0.281, 0.12, 0.192, 0.494 * s],
      ],
      grey
    )
    b.box([-0.575, 0.342, s * 0.492], [0.225, 0.004, 0.064], white, 0, [0, -0.07, 0])
    b.box([-0.575, 0.345, s * 0.474], [0.227, 0.004, 0.027], red, 0, [0, -0.07, 0])
    b.shell(
      [
        [0.344, 0.263, 0.106, 0.18, 0.494 * s],
        [0.442, 0.315, 0.11, 0.205, 0.494 * s],
        [0.655, 0.312, 0.115, 0.201, 0.494 * s],
        [0.82, 0.233, 0.116, 0.174, 0.468 * s],
      ],
      red
    )
    b.box([0.556, 0.316, s * 0.492], [0.2, 0.005, 0.064], white, 0, [0, 0.08, -0.014])
    b.box([0.556, 0.319, s * 0.47], [0.2, 0.003, 0.021], black, 0, [0, 0.08, -0.014])
  }
  b.shell(
    [
      [0.38, 0.186, 0.318, 0.132],
      [0.624, 0.201, 0.347, 0.147],
      [0.761, 0.26, 0.482, 0.143],
      [0.897, 0.233, 0.471, 0.119],
    ],
    white
  )
  b.shell(
    [
      [0.379, 0.522, 0.194, 0.479],
      [0.449, 0.506, 0.189, 0.396],
      [0.746, 0.29, 0.134, 0.229],
      [0.828, 0.241, 0.111, 0.193],
    ],
    red
  )
  b.shell(
    [
      [0.372, 0.524, 0.19, 0.47],
      [0.386, 0.52, 0.182, 0.457],
      [0.735, 0.275, 0.109, 0.21],
    ],
    black
  )
  b.hose(
    [
      [0.372, 0.473, -0.192],
      [0.368, 0.512, -0.119],
      [0.367, 0.525, 0],
      [0.368, 0.512, 0.119],
      [0.372, 0.473, 0.192],
    ],
    0.007,
    rubber,
    24
  )
  b.rod([0.411, 0.159, 0], [0.141, 0.471, 0], 0.016, silver)
  b.rod([0.264, 0.315, 0], [0.153, 0.454, 0], 0.034, black)
  b.box([-0.19, 0.184, 0], [0.517, 0.121, 0.443], black, 0.055)
  b.box([-0.389, 0.435, 0], [0.086, 0.452, 0.439], rubber, 0.04, [0, 0, 0.21])
  for (const s of [-1, 1]) {
    b.box([-0.201, 0.258, 0.214 * s], [0.48, 0.198, 0.061], dark, 0.027, [0, 0, -0.19])
    b.hose(
      [
        [-0.432, 0.323, 0.133 * s],
        [-0.469, 0.68, 0.139 * s],
        [-0.469, 0.792, 0.138 * s],
        [-0.469, 0.933, 0.114 * s],
        [-0.469, 0.99, 0.075 * s],
        [-0.469, 0.997, 0],
      ],
      0.016,
      black
    )
    b.rod([-0.476, 0.746, 0.133 * s], [-0.725, 0.32, 0.096 * s], 0.014, black)
    b.rod([-0.717, 0.328, 0.097 * s], [-0.702, 0.358, 0.1 * s], 0.021, silver, 0.021)
    b.box([-0.491, 0.597, 0.068 * s], [0.048, 0.085, 0.089], rubber, 0.009)
    b.rod([-0.489, 0.492, 0.131 * s], [-0.506, 0.492, 0.131 * s], 0.013, silver, 0.013, 6)
    b.rod([-0.489, 0.771, 0.123 * s], [-0.506, 0.771, 0.123 * s], 0.013, silver, 0.013, 6)
  }
  b.rod([-0.47, 0.502, -0.129], [-0.47, 0.502, 0.129], 0.016, black)
  b.box([-0.465, 0.84, 0], [0.066, 0.254, 0.221], rubber, 0.026)
  b.box([-0.469, 0.763, 0], [0.059, 0.076, 0.269], black, 0.02)
  // Ventilated rear cover, cylinder fins, fuel cap and muffler.
  b.shell(
    [
      [-0.917, 0.231, 0.372, 0.15],
      [-0.86, 0.322, 0.395, 0.15],
      [-0.69, 0.345, 0.406, 0.197],
      [-0.354, 0.321, 0.38, 0.174],
    ],
    dark
  )
  for (let i = -1; i <= 1; i++)
    for (let j = 0; j < 3; j++)
      b.box(
        [-0.828 + j * 0.036, 0.33 + 0.0049 * j, i * 0.188],
        [0.019, 0.011, 0.157],
        0x090e15,
        0.004,
        [0, 0, 0.131]
      )
  b.box([-0.603, 0.364, 0.224], [0.237, 0.088, 0.194], rubber, 0.018)
  b.box([-0.607, 0.416, 0.23], [0.225, 0.047, 0.19], red, 0.021)
  b.rod([-0.627, 0.432, 0.231], [-0.627, 0.46, 0.231], 0.042, dark, 0.041, 16)
  b.rod([-0.627, 0.46, 0.231], [-0.627, 0.464, 0.231], 0.03, black, 0.03, 16)
  b.hose(
    [
      [-0.62, 0.39, 0.135],
      [-0.645, 0.382, 0.017],
      [-0.609, 0.419, -0.117],
      [-0.584, 0.42, -0.202],
    ],
    0.008,
    black,
    16
  )
  b.hose(
    [
      [-0.65, 0.378, 0.145],
      [-0.666, 0.358, 0.029],
      [-0.645, 0.373, -0.083],
      [-0.601, 0.398, -0.215],
    ],
    0.006,
    wine,
    16
  )
  b.box([-0.613, 0.416, -0.183], [0.048, 0.028, 0.028], grey, 0.007)
  for (const s of [-1, 1])
    b.rod([-0.607 + 0.094 * s, 0.438, 0.16], [-0.607 + 0.094 * s, 0.446, 0.16], 0.008, grey, 0.008, 6)
  b.rod([-0.603, 0.355, -0.235], [-0.704, 0.391, -0.228], 0.061, grey)
  for (let j = 0; j < 6; j++) b.box([-0.594, 0.355 + j * 0.012, -0.231], [0.134, 0.006, 0.142], silver)
  b.rod([-0.424, 0.37, -0.277], [-0.756, 0.37, -0.276], 0.046, grey, 0.046, 18)
  b.rod([-0.746, 0.37, -0.276], [-0.791, 0.37, -0.276], 0.034, silver, 0.035, 16)
  b.rod([-0.791, 0.37, -0.276], [-0.793, 0.37, -0.276], 0.028, black, 0.028, 16)
  b.mesh(parent, mat)
  decals(parent)
}

function wheel(parent, mat, front, s) {
  const hub = new T.Group()
  hub.position.set(front ? 0.54 : -0.51, front ? 0.132 : 0.144, 0.48 * s)
  parent.add(hub)
  const tire = new Parts(),
    r = hub.position.y,
    w = front ? 0.073 : 0.093
  tire.rod([0, 0, -w], [0, 0, w], r, 0x111317, r, 24)
  for (const side of [-1, 1]) {
    tire.rod([0, 0, w * side], [0, 0, (w + 0.01) * side], r, 0x14181c, r - 0.014, 24)
    tire.rod([0, 0, (w + 0.01) * side], [0, 0, (w + 0.013) * side], r * 0.62, silver, r * 0.61, 20)
    tire.rod([0, 0, (w + 0.013) * side], [0, 0, (w + 0.017) * side], r * 0.56, dark, r * 0.56, 20)
  }
  for (let i = 0; i < 5; i++)
    tire.box([0, 0, (w + 0.019) * s], [r * 0.98, 0.014, 0.004], grey, 0, [0, 0, (pi * i) / 5])
  tire.rod([0, 0, (w + 0.018) * s], [0, 0, (w + 0.027) * s], 0.027, silver, 0.025, 8)
  tire.box([0, r, (w - 0.019) * s], [0.031, 0.001, 0.004], 0x5c5549)
  return { hub, spin: tire.mesh(hub, mat), r }
}

function driver(parent, mat) {
  const legs = new Parts(),
    torso = new Parts(),
    helmet = new Parts()
  const pants = 0x827563,
    skin = 0xe8ae8d
  for (const s of [-1, 1]) {
    const knee = [0.259, 0.344, 0.16 * s],
      ankle = [0.529, 0.233, 0.164 * s]
    legs.rod([-0.18, 0.261, 0.085 * s], knee, 0.106, pants, 0.082, 14)
    legs.oval(knee, [0.09, 0.084, 0.082], pants)
    legs.rod(knee, ankle, 0.08, pants, 0.059, 14)
    legs.rod([0.477, 0.259, 0.164 * s], ankle, 0.067, 0x706151, 0.064)
    legs.oval([0.589, 0.234, 0.162 * s], [0.137, 0.058, 0.062], white, [0, 0, 0.406])
    legs.oval([0.598, 0.202, 0.162 * s], [0.132, 0.034, 0.061], silver, [0, 0, 0.406])
    for (let i = 0; i < 4; i++)
      legs.box([0.56 + i * 0.018, 0.278 + 0.008 * i, 0.162 * s], [0.007, 0.007, 0.072], silver, 0, [
        0,
        0.27 * (i % 2 ? 1 : -1),
        0,
      ])
    legs.rod([0.609, 0.267, 0.219 * s], [0.542, 0.229, 0.218 * s], 0.01, red)
  }
  legs.mesh(parent, mat)
  torso.rod([-0.235, 0.307, 0], [-0.267, 0.633, 0], 0.154, fabric, 0.189, 18)
  torso.oval([-0.253, 0.627, 0], [0.153, 0.108, 0.224], fabric)
  torso.rod([-0.276, 0.688, 0], [-0.283, 0.776, 0], 0.079, black)
  for (const s of [-1, 1]) {
    torso.hose(
      [
        [-0.18, 0.312, 0.089 * s],
        [-0.095, 0.547, 0.113 * s],
        [-0.21, 0.706, 0.129 * s],
        [-0.34, 0.678, 0.141 * s],
      ],
      0.019,
      rubber,
      12
    )
  }
  const shirt = torso.mesh(parent, mat)
  // Helmet bands follow the shell, with a curved visor and a layered chin bar.
  helmet.oval([0, 0.016, 0], [0.155, 0.147, 0.142], white, null, 28)
  helmet.oval([0.015, -0.045, 0], [0.165, 0.093, 0.14], white, null, 26)
  helmet.oval([0.021, -0.106, 0], [0.139, 0.035, 0.121], black)
  helmet.oval([0.111, -0.073, 0], [0.088, 0.053, 0.119], rubber)
  helmet.oval([0.116, -0.064, 0], [0.086, 0.046, 0.113], white)
  helmet.oval([0.116, -0.053, 0], [0.092, 0.008, 0.067], red)
  for (const [y, h, w, c] of [
    [-0.049, 0.05, 0.142, red],
    [-0.07, 0.036, 0.135, black],
    [0.022, 0.036, 0.145, rubber],
    [0.034, 0.027, 0.146, red],
  ]) {
    helmet.oval([-0.008, y, 0], [w + 0.011, h, w], c, null, 28)
  }
  helmet.oval([0.059, 0.01, 0], [0.126, 0.076, 0.143], 0x0a1521, null, 28)
  helmet.oval([0.067, 0.019, 0], [0.122, 0.058, 0.142], 0x15344b, null, 28)
  helmet.oval([0.078, 0.038, 0], [0.11, 0.028, 0.135], 0x58768a, null, 28)
  helmet.oval([0.076, 0.053, 0], [0.107, 0.009, 0.122], 0xacc5cf, null, 24)
  for (const s of [-1, 1]) {
    helmet.rod([0.02, 0.005, 0.138 * s], [0.02, 0.005, 0.15 * s], 0.027, grey, 0.024)
    helmet.rod([0.02, 0.005, 0.15 * s], [0.02, 0.005, 0.153 * s], 0.013, silver, 0.013)
    for (const [z, w, c] of [
      [0.028, 0.014, red],
      [0.053, 0.006, black],
    ]) {
      const stripe = new T.PlaneGeometry(1, 1, 24, 1)
      const pos = stripe.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const a = pos.getX(i) * 2.58 - 0.145,
          d = (z - 2 * w * pos.getY(i)) * s
        const k = Math.sqrt(1 - (d / 0.144) ** 2)
        pos.setXYZ(i, 0.158 * k * Math.sin(a), 0.016 + 0.15 * k * Math.cos(a), d)
      }
      if (s < 0) stripe.setIndex([...stripe.index.array].reverse())
      stripe.computeVertexNormals()
      helmet.add(stripe, c)
    }
  }
  const head = helmet.mesh(parent, mat)
  head.position.set(-0.29, 0.867, 0)

  const column = new T.Group()
  column.position.set(0.142, 0.473, 0)
  column.rotation.z = -0.685
  parent.add(column)
  const rim = new Parts()
  const arc = []
  for (let i = 0; i < 40; i++) {
    const a = (i * pi) / 20
    arc.push([0, Math.max(-0.119, Math.min(0.136, 0.154 * Math.cos(a))), 0.172 * Math.sin(a)])
  }
  rim.hose(arc, 0.0175, rubber, 72, true, 12)
  rim.box([0, 0.075, 0], [0.019, 0.111, 0.071], dark, 0.009)
  rim.box([-0.008, 0.077, 0], [0.009, 0.047, 0.012], black, 0.004)
  rim.box([0, 0.123, 0], [0.029, 0.031, 0.089], rubber, 0.009)
  rim.box([0, 0.136, 0], [0.038, 0.037, 0.017], yellow, 0.006)
  rim.box([0, 0, 0], [0.027, 0.106, 0.1], dark, 0.013)
  rim.rod([-0.014, 0, 0], [-0.021, 0, 0], 0.029, black, 0.029, 18)
  rim.rod([-0.021, 0, 0], [-0.024, 0, 0], 0.022, silver, 0.022, 18)
  rim.rod([-0.024, 0, 0], [-0.028, 0, 0], 0.014, grey, 0.014, 6)
  const arms = []
  for (const s of [-1, 1]) {
    rim.box([0, -0.043, 0.097 * s], [0.014, 0.031, 0.179], dark, 0.004, [0.46 * s, 0, 0])
    rim.rod([-0.014, -0.025, 0.031 * s], [-0.019, -0.025, 0.031 * s], 0.005, silver, 0.005, 6)
    rim.hose(
      [
        [-0.001, 0.072, 0.152 * s],
        [-0.001, 0.03, 0.17 * s],
        [-0.001, -0.03, 0.17 * s],
        [-0.001, -0.063, 0.158 * s],
      ],
      0.0205,
      black,
      18,
      false,
      12
    )
    // Knuckles, curled fingers and opposed thumb stay on the rotating wheel.
    rim.oval([-0.016, 0.043, 0.187 * s], [0.041, 0.058, 0.04], skin, [0.26 * s, 0, 0], 18)
    for (let i = 0; i < 4; i++) {
      const y = 0.081 - i * 0.022,
        z = (0.148 + 0.023 * Math.sin((i + 1) * 0.58)) * s
      rim.oval([0.01, y, z + 0.017 * s], [0.031, 0.015, 0.027], skin, [0.27 * s, 0, 0])
      rim.oval([0.028, y, z - 0.006 * s], [0.014, 0.014, 0.024], skin, [0.28 * s, 0, 0])
    }
    rim.hose(
      [
        [-0.027, 0.024, 0.186 * s],
        [-0.039, 0.042, 0.168 * s],
        [-0.035, 0.06, 0.147 * s],
        [-0.02, 0.069, 0.133 * s],
        [0.002, 0.071, 0.13 * s],
      ],
      0.016,
      skin,
      14,
      false,
      12
    )
    rim.oval([0.002, 0.071, 0.13 * s], [0.012, 0.016, 0.016], skin)
    const sleeve = new Parts(),
      fore = new Parts()
    sleeve.rod([0, 0, 0], [0, 0.98, 0], 0.079, fabric, 0.057, 16)
    sleeve.oval([0, 0, 0], [0.081, 0.27, 0.077], fabric)
    sleeve.rod([0, 0.78, 0], [0, 0.86, 0], 0.066, dark, 0.065)
    sleeve.rod([0, 0.86, 0], [0, 0.91, 0], 0.065, red, 0.064)
    fore.rod([0, 0, 0], [0, 1, 0], 0.051, skin, 0.032, 14)
    fore.oval([0, 0, 0], [0.052, 0.2, 0.052], skin)
    fore.oval([0, 1, 0], [0.031, 0.125, 0.032], skin)
    if (s < 0) fore.rod([0, 0.74, 0], [0, 0.82, 0], 0.041, black, 0.04)
    arms.push({
      s,
      shoulder: V(-0.238, 0.645, 0.187 * s),
      grip: V(-0.042, 0.026, 0.195 * s),
      sleeve: sleeve.mesh(parent, mat),
      forearm: fore.mesh(parent, mat),
    })
  }
  const steering = rim.mesh(column, mat)
  const hand = V(),
    elbow = V(),
    dir = V()
  function pose(mesh, a, b) {
    mesh.position.copy(a)
    dir.subVectors(b, a)
    mesh.scale.y = dir.length()
    mesh.quaternion.setFromUnitVectors(up, dir.normalize())
  }
  return function (steer, cockpit) {
    const angle = T.MathUtils.clamp(steer * 3.7, -1.16, 1.16)
    shirt.visible = head.visible = !cockpit
    head.rotation.y = -angle * 0.37
    head.rotation.x = angle * 0.052
    steering.rotation.x = angle
    for (const { s, shoulder, grip, sleeve, forearm } of arms) {
      hand
        .copy(grip)
        .applyQuaternion(steering.quaternion)
        .applyQuaternion(column.quaternion)
        .add(column.position)
      elbow.lerpVectors(shoulder, hand, 0.48)
      const drop = Math.sqrt(Math.max(0.002, 0.24 ** 2 - shoulder.distanceToSquared(hand) / 4))
      elbow.x -= drop * 0.43
      elbow.y -= drop * 0.78
      elbow.z += drop * 0.39 * s
      pose(sleeve, shoulder, elbow)
      pose(forearm, elbow, hand)
    }
  }
}

export function makeKart() {
  const group = new T.Group()
  group.name = venue + ' rental kart 04'
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.08 })
  body(group, mat)
  const wheels = []
  for (const s of [-1, 1]) for (const front of [true, false]) wheels.push(wheel(group, mat, front, s))
  const pose = driver(group, mat)
  const strips = new Parts()
  for (const s of [-1, 1]) strips.box([-0.969, 0.169, 0.403 * s], [0.005, 0.019, 0.118], 0xff361f)
  const brakeMat = new T.MeshBasicMaterial({ color: 0xff371f })
  strips.mesh(group, brakeMat)
  function update(steer = 0, distance = 0, brake = 0, cockpit = false) {
    for (const { hub, spin, r } of wheels) {
      if (hub.position.x > 0) hub.rotation.y = -steer
      spin.rotation.z = -distance / r
    }
    brakeMat.color.setRGB(0.12 + brake * 0.88, 0.003 + brake * 0.05, 0.004 + brake * 0.024)
    pose(steer, cockpit)
  }
  update()
  return { group, update }
}
