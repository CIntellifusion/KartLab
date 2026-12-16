import calibration from './calibration.json' with { type: 'json' }
import {
  isBaolong,
  project,
  sample,
  lookup,
  length,
  walls,
  angle,
  mix,
  clamp,
  at,
  wrap,
  N,
  sectors,
  refTime,
} from './track.js'
const tune = calibration.suggested,
  limitKmh = tune.netDriveKmhMps2.at(-1)[0],
  g = 9.80665
export const dt = 1 / 120,
  defaults = {
    grip: tune.gripG,
    braking: tune.brakeMps2,
    steering: 100,
    power: 100,
    ghost: true,
    line: true,
  }
const move = (value, target, speed) => value + clamp(target - value, -speed * dt, speed * dt)
export function driveAccel(kmh) {
  const table = tune.netDriveKmhMps2
  for (let i = 1; i < table.length; i++) {
    if (kmh <= table[i][0]) {
      let [lo, a] = table[i - 1],
        [hi, b] = table[i]
      return mix(a, b, (kmh - lo) / (hi - lo))
    }
  }
  return 0
}
export const grid = isBaolong
  ? { distance: 12.4, side: -2.13 }
  : { distance: Math.min(17.5, length * 0.035), side: 0 }
export function createKart(u = lookup(length - grid.distance, 1), side = grid.side) {
  const pos = sample(u, side)
  return {
    ...pos,
    v: 0,
    vy: 0,
    r: 0,
    steer: 0,
    input: 0,
    throttle: 0,
    brake: 0,
    ax: 0,
    ay: 0,
    reverse: 0,
    distance: 0,
    slip: 0,
    load: 0,
    curb: 0,
    grass: 0,
    hit: 0,
    road: project(pos.x, pos.z, u),
  }
}
// Nonlinear single-track model. Speed in m/s, forces divided by total mass.
// vx is along the chassis. Positive vy, steering, yaw rate and slip turn right.
export function integrate(k, cmd, opt = defaults) {
  const v = k.v,
    speed = Math.abs(v),
    vy = k.vy,
    r = k.r
  const edge = k.road.dist - k.road.half
  k.curb = k.road.kerb ? clamp((edge + 0.56) * 2, 0, 1) * clamp((1.36 - edge) * 2, 0, 1) : 0
  k.grass = clamp((edge + (k.road.kerb ? -0.35 : 0.31)) * 0.92, 0, 1)
  const mu = opt.grip * (1 - 0.15 * k.curb - 0.58 * k.grass)
  const steer = cmd.steer || 0,
    brake = cmd.brake || 0,
    gas = cmd.gas || 0
  k.input = move(
    k.input,
    steer,
    ((steer * k.input < 0 || Math.abs(steer) < Math.abs(k.input) ? 5.65 : 3.95) * opt.steering) / 100
  )
  // Slow-speed maneuverability with reduced lock near top speed.
  const base = 1.05,
    a = base * 0.57,
    b = base - a
  const lock = Math.min(0.48, Math.atan((13.35 * base) / (v * v + 1)) + 0.061)
  k.steer = k.input * lock * (0.84 + 0.16 * Math.abs(k.input))
  k.throttle = move(k.throttle, gas * (brake ? 0 : 1), gas ? 6 : 10)
  k.brake = move(k.brake, brake, 9)
  k.reverse = cmd.back && v <= 0.06 && !gas ? k.reverse + dt : 0
  const reverse = k.reverse > 0.4
  const coast = tune.coastConstantMps2 + tune.coastQuadraticPerM * v * v
  const rolling = coast + (0.95 + 0.28 * speed) * k.grass + 0.4 * k.curb
  const drive = ((driveAccel(Math.max(0, v) * 3.6) * opt.power) / 100 + coast) * k.throttle
  const stop = k.brake * Math.max(0, opt.braking - coast)
  const pedal = reverse ? -2.6 : drive - stop * Math.sign(v)
  const traction = clamp(pedal, -mu * g * 0.77, mu * g * 0.62)
  const ax = traction - rolling * Math.sign(v)
  // Axle loads, mild weight transfer under braking, rear drive. Combined
  // longitudinal and lateral force at each axle stays within its grip circle.
  const transfer = clamp((-k.ax * 0.135) / g, -0.045, 0.065)
  const nF = mu * g * (b / base + transfer),
    nR = mu * g * (a / base - transfer)
  const fxF = traction * (traction < 0 ? 0.36 : 0),
    fxR = traction - fxF
  const limitF = Math.sqrt(Math.max(0.0001, nF * nF - fxF * fxF))
  const limitR = Math.sqrt(Math.max(0.0001, nR * nR - fxR * fxR))
  const alphaF = k.steer - Math.atan2(vy + a * r, Math.max(3.1, v))
  const alphaR = -Math.atan2(vy - b * r, Math.max(3.1, v))
  const tire = (slip, stiffness, max) => max * Math.tanh((slip * stiffness) / max)
  const f = tire(alphaF, (15.5 * g * b) / base, limitF) * Math.cos(k.steer)
  const rear = tire(alphaR, (18 * g * a) / base, limitR)
  const lateral = f + rear
  // Blend to rolling kinematics as the dynamic slip-angle model loses
  // observability at walking speed. Small yaw damper prevents snap spins.
  const dyn = clamp((v - 2.2) / 2.1, 0, 1)
  const kinR = clamp(
    (v * Math.tan(k.steer)) / base,
    (-mu * g) / Math.max(speed, 1),
    (mu * g) / Math.max(speed, 1)
  )
  const dr =
    (a * f - b * rear) / 0.28 - r * (0.38 + 0.95 * Math.min(1, Math.abs(vy) * 1.3) + k.grass * 2.5)
  const safeYaw = (mu * g) / Math.max(speed, 1)
  // Steering assist trims excess yaw rate once sideslip builds. It uses
  // chassis state only and has no knowledge of the route ahead.
  const limit = safeYaw * clamp(1.11 - 0.15 * Math.abs(vy), 0.78, 1.08)
  k.r = mix(kinR, clamp(r + dr * dt, -limit, limit), dyn)
  k.vy = mix(kinR * b, clamp(vy + (lateral - r * v) * dt, -speed * 0.4, speed * 0.4), dyn)
  k.ay = mix(v * kinR, lateral, dyn)
  const scrub =
    tune.cornerLossMps2PerGSquared * (k.ay / g) ** 2 + dyn * Math.max(0, Math.abs(vy) - 0.65) * 1.65
  let next = v + (ax - scrub * Math.sign(v)) * dt
  if ((v * next <= 0 || speed < 0.01) && !reverse && drive <= stop + coast) next = 0
  k.v = clamp(next, -2.9, limitKmh / 3.6)
  k.ax = mix(k.ax, (k.v - v) / dt, 0.14)
  k.load = clamp(Math.hypot(k.ay, traction) / (mu * g), 0, 1)
  k.slip = clamp(
    Math.max((k.load - 0.78) * 4.2, (Math.abs(alphaF) - 0.095) * 4, Math.abs(vy) - 0.4) * dyn,
    0,
    1
  )
  k.yaw = angle(k.yaw + k.r * dt)
  const cos = Math.cos(k.yaw),
    sin = Math.sin(k.yaw)
  k.x += (k.v * cos - k.vy * sin) * dt
  k.z += (k.v * sin + k.vy * cos) * dt
  k.distance += k.v * dt
}
export function resolve(k) {
  k.hit = 0
  const c = Math.cos(k.yaw),
    s = Math.sin(k.yaw)
  // The bumper is approximated by two overlapping discs. A 120 Hz step is short relative to the bumper radius.
  for (const w of walls) {
    if (Math.abs(k.x - w.x) > Math.abs(w.dx) + 1.6 || Math.abs(k.z - w.z) > Math.abs(w.dz) + 1.6)
      continue
    for (const off of [-0.39, 0.39]) {
      const px = k.x + c * off - w.x,
        pz = k.z + s * off - w.z,
        t = clamp((px * w.dx + pz * w.dz) / (w.L * w.L), 0, 1)
      const dx = px - w.dx * t,
        dz = pz - w.dz * t,
        dist = Math.hypot(dx, dz)
      if (dist > w.r + 0.615 || dist < 0.00001) continue
      const nx = dx / dist,
        nz = dz / dist,
        along = c * nx + s * nz,
        across = c * nz - s * nx
      k.x += nx * (w.r + 0.616 - dist)
      k.z += nz * (w.r + 0.616 - dist)
      const impulse = -(k.v * along + k.vy * across)
      if (impulse > 0) {
        k.v = (k.v + 1.13 * along * impulse) * 0.96
        k.vy = (k.vy + 1.13 * across * impulse) * 0.74
        k.r = clamp(0.62 * k.r + off * across * impulse * 0.47, -1.8, 1.8)
        k.hit = Math.max(k.hit, clamp(impulse / 8, 0, 1))
      }
    }
  }
}
export class Session {
  constructor(opt = defaults) {
    this.opt = opt
    this.k = createKart()
    this.lap = 0
    this.time = 0
    this.elapsed = 0
    this.sector = 0
    this.splits = []
    this.record = []
    this.total = 0
    this.wrong = 0
    this.peak = 0
    this.resets = 0
  }
  reset() {
    this.k = createKart(this.k.road.u, 0)
    this.wrong = 0
    this.resets++
    return 'reset'
  }
  tick(cmd) {
    const k = this.k,
      prev = k.road
    integrate(k, cmd, this.opt)
    resolve(k)
    k.road = project(k.x, k.z, prev.u)
    this.elapsed += dt
    if (this.lap) {
      this.time += dt
      this.peak = Math.max(this.peak, k.v * 3.6)
    }

    const ds = wrap(k.road.s - prev.s + length / 2, length) - length / 2
    this.total += ds
    if (k.road.dist > k.road.half + 3.8) return this.reset()
    this.wrong = clamp(this.wrong + (ds < -0.003 ? dt : -dt * 2), 0, 1)
    // Accumulated signed distance and ordered sector crossings prevent
    // double-counting when reversing across the stripe or respawning.
    if (
      prev.s > length - 2 &&
      k.road.s < 2 &&
      ds > 0 &&
      (!this.lap || (this.total > length - 3 && this.sector === sectors.length - 2))
    ) {
      const residual = (dt * k.road.s) / ds
      if (this.lap)
        this.record.push({
          time: this.time - residual,
          peak: this.peak,
          splits: [...this.splits, this.time - residual],
          resets: this.resets,
        })
      this.total = k.road.s
      this.lap++
      this.sector = 0
      this.time = residual
      this.peak = Math.max(k.v * 3.6, 0)
      this.resets = 0
      this.splits = []
      return this.lap === 1 ? 'start' : 'lap'
    }
    if (this.lap && this.sector < sectors.length - 2 && this.total >= at(sectors[this.sector + 1], 1)) {
      this.sector++
      this.splits.push(this.time)
      return 'split'
    }
  }
  delta() {
    if (!this.lap) return null
    return this.time - (this.k.road.time + Math.round((this.total - this.k.road.s) / length) * refTime)
  }
}
