// Exercise the production physics with each imported course, without touching
// the default JSON modules or generated HTML. The driver sends keyboard-like
// inputs only. Its lap time is a feasibility check, not a speed measurement.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { build } from 'esbuild'

async function loadCourse(id) {
  const source = resolve(import.meta.dirname, '../tracks', id)
  const result = await build({
    stdin: {
      contents: `
        export * from './physics.js'
        export * from './track.js'
        export * from './test-driver.js'
      `,
      resolveDir: import.meta.dirname,
    },
    plugins: [
      {
        name: 'course-data',
        setup(builder) {
          builder.onResolve({ filter: /^\.\/(track|calibration)\.json$/ }, (args) => ({
            path: resolve(source, args.path),
          }))
        },
      },
    ],
    platform: 'node',
    format: 'esm',
    bundle: true,
    write: false,
  })
  const encoded = Buffer.from(result.outputFiles[0].contents).toString('base64')
  const sim = await import('data:text/javascript;base64,' + encoded)
  const json = (name) => JSON.parse(readFileSync(resolve(source, name), 'utf8'))
  return { sim, data: json('d.json'), tune: json('calibration.json') }
}

for (const id of ['shanghai', 'xingang']) {
  const course = loadCourse(id)

  test(id + ' / geometry, timing gates and calibration sample selection', async () => {
    const { sim, data, tune } = await course
    assert.equal(sim.venue, id)
    assert.equal(sim.N + 1, data.ctr.length)
    assert.deepEqual(sim.sectors, data.edge)
    assert.deepEqual(sim.sample(0), sim.sample(sim.N))
    assert.equal(sim.bends.length, data.bends.length)
    assert.equal(tune.bestLap, data.best + 1)
    assert.equal(tune.lapTimeS.length, data.t.length)
    assert.ok(Math.abs(sim.refTime - Math.min(...tune.lapTimeS)) < 0.001)
    assert.ok(Math.abs(sim.length - data.d.at(-1)) < 0.01)
    const excluded = data.excludedLaps ?? []
    assert.deepEqual(tune.excludedLaps ?? [], excluded)
    const kept = data.v.filter((_, i) => !excluded.includes(i)).flat()
    assert.equal(kept.length, tune.all.count)
    assert.equal(Math.min(...kept), tune.all.speedKmh.min)
    assert.equal(Math.max(...kept), tune.all.speedKmh.max)
    for (let i = 0; i < sim.N; i++) {
      const p = sim.sample(i)
      assert.ok(sim.project(p.x, p.z, i).dist < 0.001)
      assert.ok(Math.abs(sim.at(i, 0) - (data.t[data.best][i] - data.cross[data.best])) < 0.001)
      assert.ok(sim.at(i, 1) < sim.P[i + 1][1])
    }
  })

  test(id + ' / both track edges stop a top-speed impact every five samples', async (t) => {
    const { sim, tune } = await course
    const topSpeed = tune.suggested.netDriveKmhMps2.at(-1)[0] / 3.6
    let cases = 0
    for (let i = 0; i < sim.N; i += 5) {
      for (const side of [-1, 1]) {
        const car = sim.createKart(i, 0)
        car.v = topSpeed
        car.yaw += (side * Math.PI) / 2
        for (let n = 0; n < 1 / sim.dt && !car.hit; n++) {
          sim.integrate(car, { gas: 1 })
          sim.resolve(car)
        }
        const at = 'sample ' + i + ', side ' + side
        assert.ok(car.hit > 0 && car.v < topSpeed * 0.6, 'missed barrier at ' + at)
        const road = sim.project(car.x, car.z, i)
        assert.ok(road.dist <= road.half + 0.1, 'passed through barrier at ' + at)
        cases++
      }
    }
    t.diagnostic(cases + ' impacts')
  })

  test(id + ' / three clean laps, no respawns and all sectors in order', async (t) => {
    const { sim } = await course
    const session = new sim.Session()
    const cadence = Math.round(0.1 / sim.dt)
    let cmd = {}
    for (let n = 0; n < (5 * sim.refTime) / sim.dt && session.record.length < 3; n++) {
      if (n % cadence === 0) cmd = sim.keys(session.k)
      assert.notEqual(session.tick(cmd), 'reset')
      assert.equal(session.k.hit, 0)
      assert.ok(session.k.road.dist < session.k.road.half)
    }
    assert.equal(session.record.length, 3)
    for (const lap of session.record) {
      assert.equal(lap.resets, 0)
      assert.equal(lap.splits.length, sim.sectors.length - 1)
      assert.equal(lap.splits.at(-1), lap.time)
      assert.ok(lap.splits.every((value, i) => value > (lap.splits[i - 1] ?? 0)))
    }
    t.diagnostic(
      'Simulated laps ' +
        session.record.map((lap) => lap.time.toFixed(3)).join(' / ') +
        ' s, video reference ' +
        sim.refTime +
        ' s'
    )
  })
}
