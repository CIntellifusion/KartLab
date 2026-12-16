import { clamp, mix } from './track.js'

// 六个方向使用不同相位，让头部晃动呈现缓慢、连续的惯性变化。
export function makeHelmetMotion() {
  let phase = 0,
    frequency = 0.18,
    activity = 0,
    verticalAmplitude = 0,
    impact = 0,
    brakeLoad = 0,
    brakeBrace = 0,
    accelerationPull = 0
  const wave = (t, offset) => Math.sin(t + offset) * 0.72 + Math.sin(t * 0.63 + offset * 1.7) * 0.28
  return {
    reset() {
      phase = 0
      frequency = 0.18
      activity = 0
      verticalAmplitude = 0
      impact = 0
      brakeLoad = 0
      brakeBrace = 0
      accelerationPull = 0
    },
    update(k, dt) {
      const speed = clamp(Math.abs(k.v) / 16, 0, 1)
      const travel = clamp((Math.abs(k.v) - 0.25) / 5.75, 0, 1)
      const moving = travel * travel * (3 - 2 * travel)
      const corner = clamp(Math.max(Math.abs(k.ay) / 7, Math.abs(k.r) * 0.9, Math.abs(k.steer) * 2.5), 0, 1)
      impact = Math.max(impact * Math.exp(-dt * 5), k.hit || 0)
      // 低速时整体淡出；正常行驶后水平幅度固定，只有竖直起伏随速度增强。
      const targetFrequency = (0.18 + speed * 1.7) * (1 - corner * 0.45)
      const targetVertical =
        moving * (0.003 + speed * 0.016) * (1 + k.curb * 0.25 + k.grass * 0.15 + impact * 0.6)
      const follow = 1 - Math.exp(-dt * 4)
      frequency = mix(frequency, targetFrequency, follow)
      activity = mix(activity, moving, follow)
      verticalAmplitude = mix(verticalAmplitude, targetVertical, follow)
      const horizontal = activity * 0.006
      const angular = activity * 0.003
      phase += dt * frequency * Math.PI * 2
      // 刹车先产生前冲，随即主动回压；持续刹车也会逐渐恢复坐姿。
      const forwardLoad = clamp(-k.ax, 0, 5) * 0.01 * moving
      brakeLoad = mix(brakeLoad, forwardLoad, 1 - Math.exp(-dt * 16))
      brakeBrace = mix(brakeBrace, forwardLoad, 1 - Math.exp(-dt * 4.5))
      // 加速的后拉幅度更小，起效也更缓慢。
      accelerationPull = mix(
        accelerationPull,
        -clamp(k.ax, 0, 4) * 0.0015 * moving,
        1 - Math.exp(-dt * 3)
      )
      const inertia = clamp(brakeLoad - brakeBrace, -0.008, 0.04) + accelerationPull
      return {
        activity,
        x: horizontal * 0.6 * wave(phase * 0.91, 0.7) + inertia,
        y: verticalAmplitude * 0.65 * wave(phase * 1.12, 2.4),
        z: horizontal * 0.9 * wave(phase * 0.78, 4.2),
        pitch: angular * 0.7 * wave(phase * 0.89, 1.3) + inertia * 0.6,
        yaw: angular * 0.9 * wave(phase * 0.73, 5.1),
        roll: angular * 1.6 * wave(phase * 0.97, 3.3),
      }
    },
  }
}
