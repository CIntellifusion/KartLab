// Node 22+, run "npm test" from the project root. No WebGL or browser required.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createKart, defaults, driveAccel, dt, integrate, resolve, Session } from './physics.js'
import {
  N,
  angle,
  at,
  clamp,
  length,
  lookup,
  project,
  refTime,
  sample,
  sectors,
  walls,
} from './track.js'
import calibration from './calibration.json' with { type: 'json' }

const g = 9.80665
function near(value, target, tolerance, name) {
  assert.ok(
    Math.abs(value - target) <= tolerance,
    name + ' expected ' + target + ' ± ' + tolerance + ', got ' + value,
  )
}

// These bench tests hold the surface constant. Only the Session tests below
// project onto the course, resolve the full scene and run the timing logic.
test('closed track and illustrated fourth lap agree with the exported geometry', () => {
  near(length, calibration.center.lengthM, 0.01, 'distance')
  near(refTime, calibration.bestLapS, 0.01, 'lap 4')
  let meters = 0
  for (let u = 0; u < N; u++) {
    const center = sample(u),
      line = sample(u, 0, true),
      next = sample(u + 1, 0, true)
    const road = project(center.x, center.z, u),
      racing = project(line.x, line.z, u)
    near(road.dist, 0, 1e-5, 'center projection')
    near(road.s, at(u, 1), 1e-5, 'center arc')
    assert.ok(racing.dist + 0.65 < racing.half, 'line crosses road edge at ' + u)
    meters += Math.hypot(next.x - line.x, next.z - line.z)
  }
  near(meters, calibration.line.lengthM, 0.01, 'illustrated lap distance')
  assert.deepEqual(sample(N), sample(0))
  near(lookup(length + 1, 1), lookup(1, 1), 1e-6, 'finish wrap')
})

test('full throttle, coast, top speed, braking distance and a complete stop', (t) => {
  const k = createKart()
  for (const [speed, net] of calibration.suggested.netDriveKmhMps2)
    near(driveAccel(speed), net, 1e-6, 'net acceleration at ' + speed)
  for (let i = 0; i < Math.round(18 / dt); i++) {
    const v = k.v
    integrate(k, { gas: 1 })
    assert.ok(k.v >= v && k.v * 3.6 <= 57.001)
    if (i + 1 === Math.round(6 / dt)) near(k.v * 3.6, 40, 2, 'speed at 6 s')
  }
  near(k.v * 3.6, 57, 0.15, 'limiter')
  const start = k.distance
  let ticks = 0
  while (k.v > 0 && ticks < 5 / dt) {
    integrate(k, { brake: 1 })
    ticks++
    if (ticks === Math.round(1 / dt)) near(k.ax, -defaults.braking, 0.05, 'braking')
  }
  assert.equal(k.v, 0)
  near(k.distance - start, 28.6, 1.5, 'stopping distance')
  near(ticks * dt, 3.58, 0.2, 'stopping time')
  t.diagnostic(
    '57 km/h to rest in ' +
      (ticks * dt).toFixed(2) +
      ' s, ' +
      (k.distance - start).toFixed(2) +
      ' m',
  )
  for (let i = 0; i < 1 / dt; i++) integrate(k, { brake: 1 })
  assert.equal(k.v, 0)
  const coast = createKart()
  coast.v = 12
  for (let i = 0; i < 1 / dt; i++) integrate(coast, {})
  near(coast.v, 11.47, 0.1, 'coast')
})

test('steering symmetry, tire saturation, reduced grip, kerbs and grass', () => {
  function corner(steer, grip = defaults.grip, side = 0) {
    const k = createKart(lookup(4.5, 0), side)
    k.v = 13
    for (let i = 0; i < 1 / dt; i++) {
      integrate(k, { gas: 1, steer }, { ...defaults, grip })
      assert.ok(Number.isFinite(k.yaw) && Math.abs(k.ay) <= grip * g + 0.01)
      assert.ok(k.load >= 0 && k.load <= 1)
    }
    return k
  }
  const left = corner(-1),
    right = corner(1),
    low = corner(1, 0.8)
  near(left.ay, -right.ay, 0.001, 'steering symmetry')
  near(left.r, -right.r, 0.001, 'yaw symmetry')
  assert.ok(right.ay > 0.85 * g && right.slip > 0.3 && low.ay < right.ay * 0.9)
  const curb = corner(1, defaults.grip, 4.45),
    grass = corner(1, defaults.grip, 6)
  assert.ok(curb.curb > 0.5 && curb.ay < right.ay)
  assert.ok(grass.grass > 0.95 && grass.ay < curb.ay && grass.v < curb.v)
})

test('top-speed head-on and glancing impacts cannot tunnel through the pit wall', () => {
  const wall = walls.find((w) => w.style === 'pit')
  assert.ok(wall)
  for (const yaw of [-Math.PI / 2, -Math.PI / 4, -0.08]) {
    const k = createKart(lookup(length - 25, 1), -3.5)
    k.v = 57 / 3.6
    k.yaw = yaw
    let hit = false
    for (let i = 0; i < 1 / dt; i++) {
      integrate(k, {})
      resolve(k)
      hit ||= k.hit > 0
      assert.ok(k.z >= wall.z + wall.r + 0.6, 'bumper passed pit rail')
    }
    assert.ok(hit && Math.abs(k.v) < 10)
  }
})

test('reversing over the stripe and driving forward again cannot earn a lap', () => {
  const s = new Session()
  assert.equal(s.delta(), null)
  for (let i = 0; i < 6 / dt && !s.lap; i++) s.tick({ gas: 1 })
  assert.equal(s.lap, 1)
  for (let i = 0; i < 8 / dt && s.total > -2; i++) s.tick({ back: true, brake: 1 })
  assert.ok(s.k.v < 0 && s.wrong > 0.5 && s.total < -1.99 && s.k.road.s > length - 4)
  for (let i = 0; i < 6 / dt && s.total < 3; i++) s.tick({ gas: 1 })
  assert.ok(s.total >= 3 && !s.wrong && s.time > 4)
  assert.equal(s.lap, 1)
  assert.equal(s.record.length, 0)
  assert.equal(s.sector, 0)
  const { time, total } = s
  s.reset()
  assert.equal(s.k.v, 0)
  near(s.k.road.dist, 0, 0.01, 'recovery position')
  near(s.time, time, 1e-6, 'recovery time')
  near(s.total, total, 1e-6, 'recovery distance')
  assert.equal(s.resets, 1)
})

import { keys } from './test-driver.js'

test('three clean laps from spawn, five ordered sector times, independent stripe clock', (t) => {
  const s = new Session(),
    every = Math.round(0.1 / dt)
  let cmd = {},
    crossing = null,
    splits = 0,
    top = 0,
    minFlying = Infinity,
    maxLat = 0
  for (let i = 0; i < 220 / dt && s.record.length < 3; i++) {
    if (i % every === 0) cmd = keys(s.k)
    const prevX = s.k.x
    const event = s.tick(cmd)
    const k = s.k
    assert.notEqual(event, 'reset')
    assert.equal(k.hit, 0)
    assert.ok(k.road.dist < k.road.half && k.grass === 0 && k.v >= 0)
    top = Math.max(top, k.v * 3.6)
    maxLat = Math.max(maxLat, Math.abs(k.ay) / g)
    if (s.lap >= 2) minFlying = Math.min(minFlying, k.v * 3.6)
    if (event === 'split') {
      splits++
      assert.equal(s.sector, splits)
      near(k.road.s, at(sectors[splits], 1), 0.4, 'sector distance')
    }
    if (event !== 'start' && event !== 'lap') continue
    assert.ok(prevX <= 0 && k.x >= 0 && Math.abs(k.z) < 4.5)
    const clock = (i - prevX / (k.x - prevX)) * dt
    if (crossing === null) assert.equal(event, 'start')
    else {
      assert.equal(event, 'lap')
      const lap = s.record.at(-1)
      assert.equal(splits, 4)
      assert.equal(lap.splits.length, 5)
      assert.ok(lap.splits.every((v, j) => v > (j ? lap.splits[j - 1] : 0)))
      near(lap.splits.at(-1), lap.time, 1e-6, 'last split')
      near(lap.time, clock - crossing, 0.002, 'interpolated finish')
      near(lap.time, refTime, 3.5, 'driving pace')
      near(lap.peak, top, 0.2, 'reported top speed')
      assert.equal(lap.resets, 0)
    }
    near(s.delta(), 0, 0.02, 'timing delta after crossing')
    top = 0
    splits = 0
    crossing = clock
  }
  assert.equal(s.record.length, 3)
  near(minFlying, 35.2, 2, 'flying lap minimum')
  near(maxLat, 0.96, 0.08, 'peak lateral g')
  t.diagnostic(
    'Laps ' +
      s.record.map((l) => l.time.toFixed(3)).join(' / ') +
      ' s, flying min ' +
      minFlying.toFixed(2) +
      ' km/h, peak ' +
      Math.max(...s.record.map((l) => l.peak)).toFixed(2) +
      ' km/h, lateral ' +
      maxLat.toFixed(3) +
      ' g',
  )
})
