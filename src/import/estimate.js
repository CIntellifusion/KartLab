// Sparse, zero-mean patch matching on the upper half of a forward facing view.
// Gray planes have a fixed size so no canvas, camera or video API is needed.
const W = 192,
  H = 108,
  TAU = 2 * Math.PI
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
function reject(reason) {
  throw new Error(reason + '。请检查过线标记，或改用手动画线。')
}

// Compare texture, ignoring additive exposure changes. Search at two resolutions.
function match(a, b, x, y) {
  const pos = y * W + x
  let sum = 0,
    sq = 0
  for (let r = -5; r <= 5; r += 2)
    for (let k = -6; k <= 6; k += 2) {
      const v = a[pos + r * W + k]
      sum += v
      sq += v * v
    }
  const power = sq - (sum * sum) / 42
  if (power < 42 * 14) return
  let best = -1,
    ix = 0,
    iy = 0
  function score(dx, dy) {
    if (y + dy < 5) return -1
    const q = pos + dx + dy * W
    let mean = 0,
      square = 0,
      dot = 0
    for (let r = -5; r <= 5; r += 2) {
      const j = r * W
      for (let k = j - 6; k <= j + 6; k += 2) {
        const v = b[q + k]
        mean += v
        square += v * v
        dot += a[pos + k] * v
      }
    }
    const corr = (dot - (sum * mean) / 42) / Math.sqrt(power * Math.max(20, square - (mean * mean) / 42))
    if (corr > best) {
      best = corr
      ix = dx
      iy = dy
    }
    return corr
  }
  for (let j = -8; j <= 8; j += 2) for (let i = -28; i <= 28; i += 2) score(i, j)
  const bx = ix,
    by = iy
  for (let j = by - 1; j <= by + 1; j++) for (let i = bx - 1; i <= bx + 1; i++) score(i, j)
  if (best < 0.69) return
  const m = ix,
    l = score(m - 1, iy),
    r = score(m + 1, iy)
  const shift = m + clamp((r - l) / (2 * Math.max(0.002, 2 * best - l - r)), -0.5, 0.5)
  // Equal angular motion projects to more pixels toward the edges.
  const norm = (x + shift * 0.5 - W / 2) / 100
  return { x: norm, u: -shift / (1 + norm * norm), w: Math.pow(best, 4) / (1 + y / 24) }
}
function motion(prev, next) {
  const tracks = []
  for (let y = 7; y <= 49; y += 7)
    for (let x = 38; x <= 154; x += 11) {
      const p = match(prev, next, x, y)
      if (p) tracks.push(p)
    }
  if (tracks.length < 4) return null
  tracks.sort((p, q) => p.u - q.u)
  let yaw = tracks[tracks.length >> 1].u,
    slope = 0
  // Fit yaw and outward expansion, reducing the weight of mismatches.
  for (const radius of [6, 3, 2, 1.5]) {
    let xx = 1,
      x = 0,
      n = 0,
      sum = 0,
      cross = 0
    for (const p of tracks) {
      const w = p.w / (1 + ((p.u - yaw - slope * p.x) / radius) ** 2)
      n += w
      x += w * p.x
      xx += w * p.x * p.x
      sum += w * p.u
      cross += w * p.x * p.u
    }
    slope = clamp((cross * n - sum * x) / (n * xx - x * x), -6, 1)
    yaw = (sum - slope * x) / n
  }
  const good = tracks.filter((p) => Math.abs(p.u - yaw - slope * p.x) < 3)
  return good.length >= 3 && good.length >= tracks.length * 0.36 ? yaw : null
}
export function estimate(frames, { direction = 1, length = null } = {}) {
  if (!Array.isArray(frames) || frames.length < 30) reject('可用画面太少')
  if (![1, -1].includes(direction)) reject('请选择行驶方向')
  if (length != null && !(Number.isFinite(length) && length > 0)) reject('赛道长度需为正数')
  const rates = [],
    spans = []
  for (let i = 0; i < frames.length; i++) {
    const curr = frames[i]
    if (
      !Number.isFinite(curr?.time) ||
      !(curr.gray instanceof Uint8Array || curr.gray instanceof Uint8ClampedArray) ||
      curr.gray.length !== W * H
    )
      reject('画面格式或时间戳无效')
    if (i === 0) continue
    const dt = curr.time - frames[i - 1].time
    if (!(dt > 0 && dt <= 0.5)) reject('画面时间不连续')
    spans.push(dt)
    const d = motion(frames[i - 1].gray, curr.gray)
    rates.push(d == null ? null : d / Math.max(0.06, dt))
  }
  const n = rates.length,
    coverage = rates.filter((v) => v != null).length / n
  if (coverage < 0.55) reject('远景纹理不足或镜头变化过快，无法稳定跟踪')
  let gap = 0
  for (let i = 0; i < n; i++) {
    gap = rates[i] == null ? gap + spans[i] : 0
    if (gap > 3) reject('连续三秒以上无法跟踪远景')
  }
  // Smooth around the seam too. Small gaps use neighboring frame pairs.
  const filtered = rates.map((_, i) => {
    let sum = 0,
      w = 0
    for (let j = -4; j <= 4; j++) {
      const v = rates[(n + i + j) % n]
      if (v == null) continue
      const weight = Math.exp((-j * j) / 6)
      sum += weight * v
      w += weight
    }
    return w ? sum / w : 0
  })
  const raw = filtered.reduce((s, v, i) => s + v * spans[i], 0)
  const duration = frames.at(-1).time - frames[0].time
  if (Math.abs(raw) < 190 || Math.abs(raw) > 1230) reject('画面转动量与完整一圈不符')
  if (direction * raw < 0) reject('画面转动方向与所选方向相反')
  // One lap should turn once. Use its integrated motion to approximate
  // camera focal length, conservatively damping turns for sparse matches.
  const focal = clamp(Math.abs(raw) / TAU + clamp(85 - coverage * 85, 5, 27), 88, 142)
  const drift = (direction * TAU - raw / focal) / duration
  const omega = filtered.map((v) => v / focal + drift)
  const points = [[0, 0]]
  let angle = 0,
    x = 0,
    y = 0
  // Unknown scale and gearing. Slow down on turns using a smooth heuristic.
  for (let i = 0; i < n; i++) {
    const ds = spans[i] / Math.sqrt(1 + 0.95 * omega[i] ** 2)
    const d = omega[i] * spans[i]
    x += Math.cos(angle + d / 2) * ds
    y += Math.sin(angle + d / 2) * ds
    points.push([x, y])
    angle += d
  }
  // Spread residual translation over the lap, preserving the time index.
  let dist = 0
  for (let i = 1; i <= n; i++) {
    const u = (frames[i].time - frames[0].time) / duration
    points[i][0] -= x * u
    points[i][1] -= y * u
    dist += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
  }
  if (!(dist > 0) || Math.hypot(x, y) / dist > 0.25) reject('首尾偏差过大，无法可靠闭合')
  const norm = points.slice(0, -1).map(([x, y]) => [x / dist, y / dist])
  const [misses, moved] = separate(norm, direction)
  if (moved > 0.06 || misses > n * 0.08 || !validLoop(norm, direction)) reject('轮廓重叠或需要过大修正')
  norm.push(norm[0])
  const target = norm
    .slice(1)
    .reduce((s, [x, y], i) => s + Math.hypot(norm[i][0] - x, norm[i][1] - y), 0)
  const scale = (length ?? 1) / target
  return {
    points: norm.map(([a, b]) => [(a - norm[0][0]) * scale, (b - norm[0][1]) * scale]),
    quality:
      '远景匹配率 ' +
      Math.round(coverage * 100) +
      '% · 按平路、弯中减速估算 · ' +
      (length == null ? '无标尺，仅看形状' : '按输入全长 ' + length + ' 米缩放'),
  }
}

function validLoop(pts, dir) {
  const n = pts.length
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  let area = 0
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n]
    area += a[0] * b[1] - a[1] * b[0]
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      const c = pts[j],
        d = pts[(j + 1) % n]
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return false
    }
  }
  return area * dir > 0
}

// Probe the winding number on both sides of the racing line, about 1.6%
// of lap length away. Smooth normal offsets to separate overlapping bends.
// Only small corrections are acceptable, assuming no bridges or tunnels.
function separate(pts, dir) {
  const n = pts.length
  const old = pts.map(([x, y]) => [x, y])
  function wind(x, y) {
    let w = 0
    for (let j = 0; j < n; j++) {
      const a = pts[j],
        b = pts[(j + 1) % n]
      if (a[1] > y != b[1] > y && a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]) > x)
        w += b[1] > a[1] ? 1 : -1
    }
    return dir * w
  }
  const radius = 0.016
  let misses = 0
  for (let it = 0; it < 60; it++) {
    const dx = new Float64Array(n),
      dy = new Float64Array(n)
    misses = 0
    for (let j = 0; j < n; j++) {
      const a = pts[(j + n - 1) % n],
        b = pts[(j + 1) % n],
        [x, y] = pts[j]
      const h = dir / Math.max(1e-9, Math.hypot(b[0] - a[0], b[1] - a[1]))
      const u = (a[1] - b[1]) * h,
        v = (b[0] - a[0]) * h
      let f = wind(x + u * radius, y + v * radius) + wind(x - u * radius, y - v * radius) - 1
      if (f) {
        misses++
        dx[j] = u * f * 0.0028
        dy[j] = v * f * 0.0028
      }
    }
    if (!misses) break
    for (let j = 0; j < n; j++) {
      let x = 0,
        y = 0,
        w = 0
      const r = Math.max(4, Math.round(0.08 * n))
      for (let k = -r; k <= r; k++) {
        const h = (j + k + n) % n,
          v = Math.exp((-5 * k * k) / (r * r))
        x += dx[h] * v
        y += dy[h] * v
        w += v
      }
      pts[j][0] += x / w
      pts[j][1] += y / w
    }
  }
  const err = Math.max(...pts.map(([x, y], i) => Math.hypot(x - old[i][0], y - old[i][1])))
  return [misses, err]
}
