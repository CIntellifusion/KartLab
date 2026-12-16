import brand from '../brand.json' with { type: 'json' }
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import raw from '../../docs/analyst/baolong.glb'
import { N, at, sample, walls, clamp, isBaolong, isShanghai, length, lookup, refTime } from './track.js'
import { texture, grain, rand, outdoors } from './landscape.js'
import { buildCircuit } from './circuit.js'

function strip(scene, points, y, options) {
  const geom = new T.BufferGeometry(),
    positions = [],
    uv = [],
    indices = [],
    colors = []
  for (let i = 0; i <= N; i++) {
    const [p, q, a, l, r] = points(i)
    positions.push(p.x, y, p.z, q.x, y, q.z)
    uv.push(0, a, 1, a)
    colors.push(...l.toArray(), ...r.toArray())
    const j = i * 2
    if (i) indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
  }
  geom.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geom.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geom.setIndex(indices)
  geom.computeVertexNormals()
  const m = new T.Mesh(
    geom,
    new T.MeshBasicMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      ...options,
    })
  )
  m.material.forceSinglePass = true
  scene.add(m)
  return m
}
function tires(scene) {
  const list = []
  let j = 0
  let remainder = 0.3,
    lastX,
    lastZ
  for (const w of walls) {
    if (w.style !== 'tire') continue
    if (!isBaolong) {
      // Carry spacing through joints. Rounding each short bend segment
      // separately would leave visible holes or doubled tire stacks.
      if (Math.hypot(w.x - lastX, w.z - lastZ) > 0.02) remainder = 0.3
      for (; remainder < w.L; remainder += 0.62, j++) {
        const t = remainder / w.L
        list.push([w.x + t * w.dx, w.z + t * w.dz, Math.floor(j / 6) % 2 === 0])
      }
      remainder -= w.L
      lastX = w.x + w.dx
      lastZ = w.z + w.dz
      continue
    }
    const count = Math.max(1, Math.round(w.L / 0.63))
    for (let i = 0; i < count; i++, j++) {
      let t = (i + 0.5) / count
      list.push([w.x + t * w.dx, w.z + t * w.dz, Math.floor(j / 8) % 2 === 0])
    }
  }
  const prof = [
    [0.161, 0.095],
    [0.276, 0.1],
    [0.326, 0.056],
    [0.326, -0.056],
    [0.28, -0.1],
    [0.161, -0.095],
    [0.161, 0.095],
  ]
  const geom = new T.LatheGeometry(
    prof.map(([x, y]) => new T.Vector2(x, y)),
    isBaolong ? 10 : 8
  )
  const rubber = new T.MeshLambertMaterial({ side: T.DoubleSide })
  for (let index = 0; index < list.length; index += 70) {
    const block = list.slice(index, index + 70)
    const m = new T.InstancedMesh(geom, rubber, block.length * 3)
    m.castShadow = true
    m.receiveShadow = true
    const o = new T.Object3D()
    let i = 0
    for (const [x, z, white] of block)
      for (let k = 0; k < 3; k++) {
        o.position.set(x + (rand() - 0.5) * 0.04, 0.069 + k * 0.209, z + (rand() - 0.5) * 0.04)
        o.rotation.y = rand() * 0.4
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
        const c = new T.Color(
          white ? 0xf6f4e7 : isBaolong || isShanghai ? 0x24272b : 0x2d93c6
        ).multiplyScalar(0.64 + rand() * 0.19 + 0.1 * k)
        m.setColorAt(i++, c)
      }
    scene.add(m)
  }
}
function signs(scene) {
  const front = texture(2048, 160, (c, w, h) => {
    c.fillStyle = '#f9f9ee'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#ffd12d'
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(1130, 0)
    c.lineTo(1255, h)
    c.lineTo(0, h)
    c.fill()
    c.fillStyle = '#26272a'
    c.textAlign = 'center'
    c.font = '900 86px "PingFang SC",sans-serif'
    c.fillText('深圳宝龙竞速国际赛车会', 580, 96)
    c.font = 'bold 29px Arial'
    c.fillText(
      'S H E N Z H E N    B A O L O N G    I N T E R N A T I O N A L    C I R C U I T',
      580,
      138
    )
    c.font = 'italic 900 78px Arial'
    c.fillText(brand.name, 1613, 107, 478)
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++)
        if ((i + j) % 2 === 0) c.fillRect(1893 + i * 28 - j * 6, 23 + j * 28, 29, 29)
    for (let i = 0; i < 3; i++) {
      c.save()
      c.translate(1270 + i * 29, 80)
      c.transform(1, 0, -0.42, 1, 0, 0)
      c.fillStyle = ['#00a2af', '#23252a', '#e82246'][i]
      c.fillRect(0, -37, 20, 74)
      c.restore()
    }
  })
  function sign(map, w, h, x, y, z, rotation) {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }))
    mesh.position.set(x, y, z)
    mesh.rotation.y = rotation
    scene.add(mesh)
    return mesh
  }
  for (const dir of [1, -1]) sign(front, 10.9, 0.88, 0.43 * dir, 4.956, 0, (dir * Math.PI) / 2)
  const screen = texture(2048, 160, (c, w, h) => {
    c.fillStyle = '#008d96'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#f5f7f3'
    c.font = '900 107px "PingFang SC", sans-serif'
    c.textAlign = 'center'
    c.fillText('宝 龙 竞 速 卡 丁 车 公 园', w * 0.52, 116)
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 4; j++)
        if ((i + j) % 2 === 0) c.fillRect(220 + i * 27 - j * 6, 26 + j * 27, 27.5, 27.5)
  })
  sign(screen, 32, 2.65, 91.47, 1.74, 57, -Math.PI / 2)
  const side = texture(1024, 128, (c, w, h) => {
    c.fillStyle = '#151c24'
    c.fillRect(0, 0, w, h)
    c.font = 'italic 900 70px Arial'
    c.textAlign = 'center'
    c.fillStyle = 'white'
    c.fillText(brand.name, 262, 89, 454)
    c.fillStyle = '#ffd32e'
    c.font = 'italic 900 84px Arial'
    c.fillText('RACING', 775, 94, 362)
    c.transform(1, 0, -0.35, 1, 0, 0)
    for (let j = 0; j < 3; j++) c.fillRect(535 + j * 21, 26, 14, 71)
  })
  for (let i = 0; i < 4; i++) sign(side, 7.4, 0.85, -31.65 + 7.45 * i, 3.1, -10.94, 0)
  const lamp = new T.MeshBasicMaterial({ color: 0x6dff8d })
  for (let j = -2; j <= 2; j++) {
    const m = new T.Mesh(new T.CircleGeometry(0.11, 24), lamp)
    m.rotation.y = -Math.PI / 2
    m.position.set(-0.245, 4.26, 0.31 * j)
    scene.add(m)
  }
  return lamp
}
async function baolong(scene) {
  const sky = outdoors(scene)
  const asphalt = grain(),
    lawn = grain(true)
  const ground = new T.Mesh(new T.PlaneGeometry(600, 600), new T.MeshLambertMaterial({ map: lawn }))
  lawn.repeat.set(64, 64)
  ground.rotation.x = -Math.PI / 2
  ground.position.set(0, -0.079, 0)
  ground.receiveShadow = true
  scene.add(ground)
  const bytes = Uint8Array.from(atob(raw), (ch) => ch.charCodeAt(0))
  const g = await new GLTFLoader().parseAsync(bytes.buffer, '')
  g.scene.traverse((m) => {
    if (!m.isMesh) return
    const name = m.name
    if (
      /earth_rim|stone_trim|stone_base|underside|grass|base_shade|trees|trunks|estimated_line|barriers/.test(
        name
      )
    ) {
      m.visible = false
      return
    }
    if (name === 'curbs') {
      // The reconstruction stores each curb face strip as two rows of
      // vertices. Restore per-block paint after the GLB vertex averaging.
      const src = m.geometry,
        ix = src.index.array,
        flat = src.toNonIndexed()
      const red = new T.Color(0xd82b3b),
        white = new T.Color(0xf3f3e9)
      for (let offset = 0; offset < ix.length; ) {
        const n =
          Math.max(ix[offset], ix[offset + 1], ix[offset + 2]) -
          Math.min(ix[offset], ix[offset + 1], ix[offset + 2]) -
          1
        if (n < 1 || offset + n * 6 > ix.length) break
        for (let t = 0; t < n * 6; t++) {
          const j = (Math.floor(t / 3) % n) % 2,
            c = j ? white : red
          flat.attributes.color.setXYZ(offset + t, c.r, c.g, c.b)
        }
        offset += 6 * n
      }
      m.geometry = flat
      src.dispose()
    }
    const geo = m.geometry
    if (!geo.attributes.normal) geo.computeVertexNormals()
    let mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
    if (name === 'asphalt' || name === 'pit_asphalt') {
      const p = geo.attributes.position,
        uv = []
      for (let i = 0; i < p.count; i++) uv.push(p.getX(i) / 6.5, p.getZ(i) / 6.5)
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      mat = new T.MeshStandardMaterial({
        side: T.DoubleSide,
        map: asphalt,
        color: 0xedeff6,
        roughness: 0.78,
        metalness: 0.04,
      })
    }
    if (name === 'curbs' || name.startsWith('edge')) {
      const p = geo.attributes.position,
        uv = []
      for (let i = 0; i < p.count; i++) uv.push(p.getX(i) / 7, p.getZ(i) / 7)
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      mat.map = asphalt
      mat.color.setScalar(6.85)
    }
    if (name === 'green_wall') mat.color.setHex(0xcfffff)
    m.material = mat
    m.castShadow = !/asphalt|edge|shoulder|curbs|timing_stripe|pit_shadow/.test(name)
    m.receiveShadow = true
  })
  scene.add(g.scene)
  return { sky, lamp: signs(scene) }
}
function assistance(scene) {
  const black = new T.Color(0x141920)
  const worn = texture(256, 64, (c, w, h) => {
    const grad = c.createLinearGradient(0, 0, w, 0)
    for (let i = 0; i < 128; i++) {
      const x = rand(),
        val = Math.exp(-(((x - 0.5) * 3.6) ** 2)) * (0.4 + rand() * 0.55)
      grad.addColorStop(x, 'rgba(255,255,255,' + val + ')')
    }
    c.fillStyle = grad
    c.fillRect(0, 0, w, h)
  })
  worn.wrapT = T.RepeatWrapping
  for (const side of [-1, 1]) {
    strip(
      scene,
      (i) => [
        sample(i, -1.55 + side * 0.58, true),
        sample(i, 1.55 + side * 0.58, true),
        i * 0.1,
        black,
        black,
      ],
      0.006,
      { map: worn, opacity: 0.24 }
    )
  }
  const arrow = texture(256, 512, (c, w, h) => {
    const grad = c.createLinearGradient(0, 0, w, 0)
    grad.addColorStop(0, '#fff0')
    grad.addColorStop(0.5, '#ffffff51')
    grad.addColorStop(1, '#fff0')
    c.fillStyle = grad
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#fffe'
    c.beginPath()
    c.moveTo(12, 335)
    c.lineTo(128, 160)
    c.lineTo(244, 335)
    c.lineTo(244, 420)
    c.lineTo(128, 260)
    c.lineTo(12, 420)
    c.fill()
  })
  arrow.wrapT = T.RepeatWrapping
  const guide = strip(
    scene,
    (i) => {
      const ahead = isBaolong ? i + 11 : lookup(at(i, 0) + 1.1, 0)
      const dv = at(ahead, 8) - at(i, 8)
      const a = new T.Color(dv < -5 ? 0xff4c34 : dv < -1.7 ? 0xffc728 : 0x54ffd9)
      return [
        sample(i, -0.36, true),
        sample(i, 0.36, true),
        (i / N) * (isBaolong ? 211 : Math.round(length / 3.8)),
        a,
        a,
      ]
    },
    0.038,
    { map: arrow, opacity: 0.78 }
  )
  return guide
}
export async function buildVenue(scene) {
  const site = isBaolong ? await baolong(scene) : buildCircuit(scene)
  const guide = assistance(scene)
  tires(scene)
  return { ...site, guide }
}
