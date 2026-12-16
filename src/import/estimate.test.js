import assert from 'node:assert/strict'
import test from 'node:test'
import { estimate } from './estimate.js'

// Synthetic stationary panorama. Moving the view right shifts features left.
// Vary only camera motion to check that geometry comes from the pixels.
function panorama(step) {
  let seed = 82
  const texture = Uint8Array.from({ length: 1024 * 108 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed >>> 24
  })
  let offset = 0
  return Array.from({ length: 129 }, (_, i) => {
    if (i) offset += step(i - 1)
    const gray = new Uint8Array(192 * 108)
    for (let p = 0; p < gray.length; p++)
      gray[p] = texture[Math.floor(p / 192) * 1024 + (((p % 192) + offset) & 1023)]
    return { time: 21 + i / 6, gray }
  })
}

function check(points, frames, length, direction) {
  assert.equal(points.length, frames.length)
  assert.deepEqual(points[0], [0, 0])
  assert.deepEqual(points.at(-1), points[0])
  let distance = 0,
    area = 0
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1],
      [a, b] = points[i]
    distance += Math.hypot(x - a, y - b)
    area += x * b - y * a
  }
  assert.ok(Math.abs(distance - length) < 1e-8)
  assert.equal(Math.sign(area), direction)
}

test('recovers clockwise lap in screen coordinates, respecting scale and timestamps', () => {
  const frames = panorama(() => 8)
  const { points, quality } = estimate(frames, { direction: 1, length: 640 })
  check(points, frames, 640, 1)
  assert.match(quality, /100%/)
})

test('without a ruler, returns unit perimeter and preserves changes in turning rate', () => {
  const frames = panorama((i) => (i % 64 < 32 ? -4 : -12))
  const { points, quality } = estimate(frames, { direction: -1, length: null })
  check(points, frames, 1, -1)
  assert.match(quality, /无标尺/)
  const chord = (i) => Math.hypot(points[i + 32][0] - points[i][0], points[i + 32][1] - points[i][1])
  assert.ok(chord(0) > chord(32) * 1.1)
})

test('rejects missing textures, frozen footage and wrong direction instead of inventing a loop', () => {
  const blank = { gray: new Uint8Array(192 * 108) }
  const frames = Array.from({ length: 40 }, (_, i) => ({ ...blank, time: i / 6 }))
  assert.throws(() => estimate(frames), /纹理.*手动画线/)
  assert.throws(() => estimate(panorama(() => 0)), /转动量.*手动画线/)
  assert.throws(
    () =>
      estimate(
        panorama(() => 8),
        { direction: -1 }
      ),
    /方向.*手动画线/
  )
})

test('diagnoses invalid scale, frame format and discontinuities', () => {
  const frames = panorama(() => 8)
  assert.throws(() => estimate(frames, { length: 0 }), /长度/)
  assert.throws(() => estimate(frames.slice(0, 5)), /太少/)
  frames[1].time = frames[0].time
  assert.throws(() => estimate(frames), /不连续/)
  frames[0].gray = new Uint8Array(300)
  assert.throws(() => estimate(frames), /格式/)
})
