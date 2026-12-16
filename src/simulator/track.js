// X,Z lie in the track plane, +X is forward at S/F, +Z is right.
import track from './track.json' with { type: 'json' }
export const { points: P, bends } = track,
  N = P.length - 1,
  length = P[N][1],
  refTime = P[N][0]
export const clamp = (x, a, b) => Math.max(a, Math.min(x, b)),
  mix = (a, b, t) => a + (b - a) * t
export const wrap = (x, len) => ((x % len) + len) % len,
  angle = (x) => wrap(x + Math.PI, Math.PI * 2) - Math.PI
export const venue = track.id ?? 'baolong',
  isBaolong = venue === 'baolong',
  isShanghai = venue === 'shanghai',
  sectors = track.sectors ?? [0, 120, 250, 380, 480, N],
  stepsPerM = N / length
const xValues = P.map((p) => p[2]),
  zValues = P.map((p) => p[3])
const minX = Math.min(...xValues),
  maxX = Math.max(...xValues),
  minZ = Math.min(...zValues),
  maxZ = Math.max(...zValues)
export const bounds = {
  minX,
  maxX,
  minZ,
  maxZ,
  x: (minX + maxX) / 2,
  z: (minZ + maxZ) / 2,
  w: maxX - minX,
  h: maxZ - minZ,
  radius: Math.hypot(maxX - minX, maxZ - minZ) / 2,
}
// Limit the projection search near the previous contact so the closest point
// cannot jump across an adjacent straight or a hairpin's median.
const look = isBaolong ? 14 : clamp(Math.ceil(3 * stepsPerM), 3, Math.floor(N / 8))
export function lookup(a, col) {
  a = wrap(a, P[N][col])
  let lo = 0,
    hi = N
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (P[mid][col] <= a) lo = mid
    else hi = mid
  }
  return lo + (a - P[lo][col]) / (P[hi][col] - P[lo][col])
}
export function at(u, col) {
  u = wrap(u, N)
  const i = Math.floor(u)
  return mix(P[i][col], P[i + 1][col], u - i)
}
export function sample(u, offset = 0, line = false) {
  const c = line ? 5 : 2,
    h = isBaolong ? (line ? 1.9 : 1.2) : Math.max(1, stepsPerM * (line ? 1.45 : 0.96))
  const yaw = Math.atan2(at(u + h, c + 1) - at(u - h, c + 1), at(u + h, c) - at(u - h, c))
  return { x: at(u, c) - Math.sin(yaw) * offset, z: at(u, c + 1) + Math.cos(yaw) * offset, yaw }
}
export function project(x, z, hint = null) {
  let min = Infinity,
    u = 0
  const a = hint == null ? 0 : Math.floor(hint) - look,
    b = hint == null ? N : a + 2 * look + 2
  for (let k = a; k < b; k++) {
    const i = (k + N) % N,
      p = P[i],
      q = P[i + 1]
    const dx = q[2] - p[2],
      dz = q[3] - p[3],
      px = x - p[2],
      pz = z - p[3]
    const t = clamp((px * dx + pz * dz) / (dx * dx + dz * dz), 0, 1)
    const d = (px - dx * t) ** 2 + (pz - dz * t) ** 2
    if (d < min) {
      min = d
      u = i + t
    }
  }
  if (u >= N) u = 0
  const pt = sample(u)
  const side = (z - pt.z) * Math.cos(pt.yaw) - (x - pt.x) * Math.sin(pt.yaw)
  const time = at(u, 0),
    s = at(u, 1),
    half = at(u, 4) / 2
  return {
    u,
    side,
    half,
    yaw: pt.yaw,
    time,
    s,
    dist: Math.sqrt(min),
    kerb: curbs.some(([sign, start, end]) => time >= start && time <= end && sign * side > 0),
  }
}
// Same curb and safety wall spans as the GLB reconstruction of the Baolong circuit.
export const curbs = track.curbs ?? [
  [-1, 0.55, 2.2],
  [1, 3.8, 5.25],
  [-1, 6, 8.4],
  [1, 9.55, 11.35],
  [-1, 11.82, 12.94],
  [1, 13.46, 14.85],
  [-1, 15.47, 16.71],
  [1, 17.38, 19.7],
  [-1, 21.45, 23.55],
  [1, 24.1, 25.66],
  [-1, 26.78, 28.05],
  [1, 30.2, 31.8],
  [-1, 32, 33.13],
  [1, 33.4, 34.8],
  [-1, 35.1, 36.3],
  [1, 39.68, 41.18],
  [1, 42.67, 43.84],
  [-1, 44.3, 45.07],
  [-1, 46.1, 47.4],
  [1, 48.29, 49.64],
  [1, 50.58, 52.17],
  [-1, 53.4, 54.55],
  [1, 55.65, 56.04],
  [1, 57.06, 58.38],
]
export const walls = []
function wall(a, b, r = 0.3, style = 'tire') {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    L = Math.hypot(dx, dz)
  if (L < 1e-4) return
  walls.push({ x: a.x, z: a.z, dx, dz, r, L, style })
}
if (isBaolong) {
  for (const [from, to, offset] of [
    [1.4, 14.7, -9],
    [15.05, 16.7, -7.5],
    [22, 23.6, -7.4],
    [24.3, 27.6, -8.3],
    [28.5, 31.8, -8.9],
    [32.4, 35.5, -8.3],
    [39.9, 41.4, 6.2],
    [43.9, 45.2, -6.2],
    [49.8, 53.2, -8.6],
    [54.6, 57.5, -8.3],
  ]) {
    const a = at(lookup(from, 0), 1),
      b = at(lookup(to, 0), 1),
      n = Math.round((b - a) / 1.86) - 1
    let prev = sample(lookup(a, 1), offset)
    for (let i = 1; i <= n; i++) {
      const p = sample(lookup(mix(a, b, i / n), 1), offset)
      if (project((prev.x + p.x) / 2, (prev.z + p.z) / 2).dist > 5.55) wall(prev, p)
      prev = p
    }
  }
  wall({ x: -37, z: -5.53 }, { x: -2.96, z: -5.53 }, 0.29, 'pit')
  wall({ x: 91.7, z: 3 }, { x: 91.7, z: 91.7 }, 0.16, 'screen')
  for (const z of [-5.5, 5.5]) wall({ x: -0.27, z }, { x: 0.27, z }, 0.4, 'post')
} else {
  // Trace the edge of the drivable corridor. At a narrow median both
  // straights share one wall, chosen by the first sample along the lap.
  // For an offset d along a normal n, equidistance to neighboring sample
  // q and this sample p holds at d = |q-p|² / (2 n·(q-p)).
  const divisions = Math.ceil(length / 0.98)
  function edge(i, sign) {
    const u = lookup((length * (i % divisions)) / divisions, 1)
    const p = sample(u)
    const x = -Math.sin(p.yaw) * sign,
      z = Math.cos(p.yaw) * sign
    let d = at(u, 4) / 2 + (isShanghai ? 0.64 : 0.51)
    let omit = false
    for (let j = 0; j < N; j++) {
      const da = Math.abs(u - j)
      if (Math.min(da, N - da) < 5 * stepsPerM) continue
      const dx = P[j][2] - p.x,
        dz = P[j][3] - p.z
      const proj = x * dx + z * dz
      if (proj < 0.1) continue
      const limit = (dx * dx + dz * dz) / (2 * proj)
      if (limit < d) {
        d = limit
        omit = j < u && Math.min(da, N - da) > 12 * stepsPerM
      }
    }
    return { x: p.x + x * d, z: p.z + z * d, omit }
  }
  for (const sign of [-1, 1]) {
    let prev = edge(0, sign)
    for (let i = 1; i <= divisions; i++) {
      const cur = edge(i, sign)
      if (!prev.omit || !cur.omit) wall(prev, cur, 0.31)
      prev = cur
    }
  }
}
