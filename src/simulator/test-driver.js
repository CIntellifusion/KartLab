import { angle, at, clamp, lookup, sample } from './track.js'
// Test driver only. Aim half a second ahead on the illustrated L4 line and
// use the estimated speed profile as a target, with 2% headroom for delays.
// This is a feasibility test, not independent validation of lap time or grip.
// It sends the same binary commands as a keyboard once every 100 ms.
export function keys(k) {
  const point = sample(lookup(k.road.s + Math.max(3, k.v * 0.5), 1), 0, true)
  const dx = point.x - k.x,
    dz = point.z - k.z
  const heading = angle(Math.atan2(dz, dx) - k.yaw)
  const curvature = (2 * Math.sin(heading)) / Math.hypot(dx, dz)
  const lock = Math.min(0.48, Math.atan((13.35 * 1.05) / (k.v * k.v + 1)) + 0.061)
  const diff = clamp((1.4 * curvature) / lock, -1, 1) - k.input
  const target = (at(lookup(k.road.s + 1.5, 1), 8) * 1.02) / 3.6
  const error = target - k.v
  return {
    steer: Math.abs(diff) < 0.055 ? 0 : Math.sign(diff),
    gas: +(error > -0.53 / 3),
    brake: +(error < -0.25),
  }
}
