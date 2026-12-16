import * as T from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import { mix, clamp, isShanghai, isBaolong } from './track.js'
let seed = 741
export function rand() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
export function texture(w, h, paint) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  paint(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return t
}
export function grain(grass = false) {
  const t = texture(1024, 1024, (c, w, h) => {
    const img = c.createImageData(w, h),
      a = img.data
    const levels = [2, 4, 8, 16, 32, 64, 128, 256].map((n) => ({
      n,
      A: Float32Array.from({ length: n * n }, () => rand() - 0.5),
    }))
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i += 4) {
        let v = 0
        for (const { n, A } of levels) {
          const u = (x * n) / w,
            vv = (y * n) / h,
            s = u | 0,
            f = vv | 0,
            e = (s + 1) % n,
            d = (f + 1) % n
          v += mix(
            mix(A[f * n + s], A[f * n + e], u - s),
            mix(A[d * n + s], A[d * n + e], u - s),
            vv - f
          )
        }
        const a0 = rand(),
          v0 = v * (grass ? 20 : 7) + (a0 + rand() - 1) * (grass ? 54 : 50)
        a[i] = (grass ? 98 : 96) + v0
        a[i + 1] = (grass ? 132 : 97) + v0
        a[i + 2] = (grass ? 54 : 100) + v0 * (grass ? 0.52 : 1)
        a[i + 3] = 255
      }
    c.putImageData(img, 0, 0)
    if (grass) return
    for (let j = 0; j < 5800; j++) {
      c.fillStyle = rand() < 0.55 ? '#24252754' : '#d9e7f34a'
      c.fillRect(rand() * w, rand() * h, rand() * 2.6, rand() * 2)
    }
    for (let j = 0; j < 11; j++) {
      let x = rand() * w,
        y = rand() * h,
        ang = rand() * 6
      c.beginPath()
      c.moveTo(x, y)
      for (let p = 0; p < 45; p++) {
        ang += (rand() - 0.5) * 1.7
        x += Math.cos(ang) * 4
        y += Math.sin(ang) * 4
        c.lineTo(x, y)
      }
      c.lineWidth = 0.75
      c.strokeStyle = '#12172144'
      c.stroke()
    }
  })
  t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}
export function sky(scene) {
  const d = new T.Vector3(-0.74, 0.28, -0.42).normalize()
  const sky = new T.Mesh(
    new T.SphereGeometry(440, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { sun: { value: d }, lighting: { value: isBaolong ? 0 : isShanghai ? 2 : 1 } },
      vertexShader: `varying vec3 ray;
 void main(){ ray=position; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec3 ray;
 uniform vec3 sun;
 uniform float lighting;
 float hash(vec2 p){vec3 p3=fract(p.xyx*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
 float noise(vec2 p){vec2 a=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
 return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+vec2(1,1)),f.x),f.y);}
 void main(){
  vec3 r=normalize(ray);float y=max(r.y,0.);
  vec2 uv=r.xz/(y+.07)*.95;
  float f=0.;float amp=.52;
  for(int i=0;i<6;i++){f+=amp*noise(uv);uv=mat2(1.7,1.2,-1.2,1.7)*uv; amp*=.5;}
  float halo=max(0.,dot(r,sun));
  float alt=pow(smoothstep(.0,.75,y),.47);
  vec3 c=mix(vec3(.88,.91,.89),vec3(.028,.28,.64),alt);
  float cloud=smoothstep(.49,.75,f)*smoothstep(.045,.22,y);
  c=mix(c,mix(vec3(.68,.77,.87),vec3(1.,.99,.95),smoothstep(.52,.69,f)),cloud);
  c+=vec3(1.,.72,.37)*(.49*pow(halo,8.)+.88*pow(halo,140.)+1.7*pow(halo,1300.));
  if(lighting>.5){
    vec3 horizon=lighting>1.5 ? vec3(.60,.47,.43) : vec3(.82,.89,.91);
    vec3 zenith=lighting>1.5 ? vec3(.034,.06,.123) : vec3(.117,.395,.64);
    vec3 cover=lighting>1.5 ? mix(vec3(.09,.136,.18),vec3(.36,.388,.47),f)
                              : mix(vec3(.485,.615,.685),vec3(.878,.91,.939),smoothstep(.29,.68,f));
    c=mix(horizon,zenith,alt);
    c=mix(c,cover,smoothstep(.28,.57,f)*smoothstep(.01,.22,y));
    c+=vec3(1.,.72,.55)*(.23*pow(halo,7.)+.24*pow(halo,90.));
  }
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
 }`,
    })
  )
  scene.add(sky)
  return sky
}
// Clustered crowns drawn on crossed alpha-tested planes, with a second
// paler ring of trees and a ridgeline beyond the Y-up GLB.
export function treeTexture(style) {
  const t = texture(512, 512, (c, w, h) => {
    c.lineCap = 'round'
    const stroke = (x, y, x2, y2, d) => {
      c.lineWidth = d
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x2, y2)
      c.stroke()
    }
    c.strokeStyle = '#433831'
    stroke(251, 522, 260, 204, 14)
    c.strokeStyle = '#7e7054'
    stroke(247, 520, 256, 203, 4)
    const clumps = []
    for (let i = 0; i < 47; i++) {
      const a = rand() * Math.PI * 2,
        r = Math.sqrt(rand()),
        x = 256 + 178 * r * Math.cos(a),
        y = 183 + 110 * r * Math.sin(a) + 0.0007 * (x - 256) ** 2
      c.strokeStyle = rand() > 0.4 ? '#584c3b' : '#484534'
      const join = 315 + rand() * 88,
        midX = mix(255, x, 0.56),
        midY = mix(join, y, 0.26)
      stroke(255, join, midX, midY, 4 + rand() * 4)
      stroke(midX, midY, x, y, 3.6)
      clumps.push([x, y, 0.62 + rand() * 0.52])
    }
    clumps.sort((a, b) => b[1] - a[1])
    for (const [x, y, size] of clumps) {
      let hue = [89, 100, 83, 111][style]
      for (let j = 0; j < 280; j++) {
        const a = rand() * 6.283,
          r = Math.sqrt(rand()),
          dx = 51 * r * Math.cos(a) * size,
          dy = 47 * r * Math.sin(a) * size
        const lit = clamp((12 - dy + dx * 0.26) * 0.37 + (199 - y) * 0.042 + rand() * 12 + 13, 11, 48)
        c.fillStyle = 'hsl(' + (hue - lit * 0.36) + ' ' + (27 + rand() * 21) + '% ' + lit + '%)'
        c.beginPath()
        c.ellipse(x + dx, y + dy, 2 + rand() * 8, 1 + rand() * 5, rand() * 4, 0, 6.29)
        c.fill()
      }
    }
  })
  t.anisotropy = 2
  return t
}
export function outdoors(scene) {
  const skyMesh = sky(scene)
  const hills = new ImprovedNoise()
  for (let i = 0; i < 3; i++) {
    const pts = [],
      idx = [],
      colors = []
    for (let j = 0; j <= 500; j++) {
      const a = (j * Math.PI) / 250,
        x = Math.cos(a),
        z = Math.sin(a),
        r = 151 + i * 50
      const h =
        19 +
        9 * i +
        18 * hills.noise(x * 4, z * 4, i) +
        8 * hills.noise(x * 13, z * 13, i) +
        rand() * 1.3
      const l = pts.length / 3
      pts.push(13 + r * x, -4, 53 + r * z, 13 + r * x, h, 53 + r * z)
      const col = new T.Color([0x345136, 0x426058, 0x57707c][i])
      colors.push(...col.toArray(), ...col.multiplyScalar(1.1 + rand() * 0.25).toArray())
      if (j) idx.push(l - 2, l, l - 1, l, l + 1, l - 1)
    }
    const geom = new T.BufferGeometry()
    geom.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    geom.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geom.setIndex(idx)
    scene.add(new T.Mesh(geom, new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true })))
  }
  const skyLine = texture(128, 256, (c, w, h) => {
    c.fillStyle = '#b5c0c3'
    c.fillRect(0, 0, w, h)
    for (let j = 0; j < 24; j++)
      for (let i = 0; i < 8; i++) {
        c.fillStyle = rand() < 0.12 ? '#9aabad' : '#657989'
        c.fillRect(i * 16 + 1, j * 10 + 7, 14, 7)
      }
  })
  const buildings = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshLambertMaterial({ map: skyLine }),
    45
  )
  const o = new T.Object3D()
  for (let i = 0; i < 45; i++) {
    const a = (i < 17 ? 3.65 : i < 33 ? -0.48 : 1.6) + (rand() - 0.5) * 0.84,
      r = 142 + rand() * 31
    const height = 9 + rand() * 20
    o.position.set(15 + r * Math.cos(a), height / 2 - 1, 55 + r * Math.sin(a))
    o.scale.set(7 + rand() * 9, height, 6 + rand() * 7)
    o.updateMatrix()
    buildings.setMatrixAt(i, o.matrix)
  }
  scene.add(buildings)
  for (let j = 0; j < 4; j++) {
    const count = 90,
      tex = treeTexture(j)
    const m = new T.InstancedMesh(
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({
        side: T.DoubleSide,
        map: tex,
        alphaTest: 0.43,
        alphaToCoverage: true,
      }),
      count * 2
    )
    m.castShadow = true
    for (let i = 0; i < count; i++) {
      let x, z
      if (i % 4 === 0) {
        x = rand() * 195 - 77
        z = -14 - rand() * 22
        if (x < 7 && x > -40) z -= 10
      }
      if (i % 4 === 1) {
        x = 96 + rand() * 25
        z = rand() * 162 - 15
      }
      if (i % 4 === 2) {
        x = -57 - rand() * 25
        z = rand() * 146 - 25
      }
      if (i % 4 === 3) {
        x = rand() * 179 - 77
        z = 111 + rand() * 24 + Math.min(0, x * 0.42) + 14 * Math.sin((x + 6) * 0.025)
      }
      const h = 5.5 + rand() * 10,
        phi = rand() * Math.PI * 0.5,
        tone = new T.Color().setScalar(0.64 + rand() * 0.5)
      o.position.set(x, h * 0.45 - 0.1, z)
      o.scale.set(h * (0.83 + rand() * 0.38), h, 1)
      for (let b = 0; b < 2; b++) {
        o.rotation.y = phi + (b * Math.PI) / 2
        o.updateMatrix()
        m.setMatrixAt(2 * i + b, o.matrix)
        m.setColorAt(2 * i + b, tone)
      }
    }
    scene.add(m)
  }
  return skyMesh
}
