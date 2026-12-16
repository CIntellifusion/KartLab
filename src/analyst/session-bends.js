// Per-corner comparisons refer to intervals on the aligned route, not pedal input.
import D from './d.json'
export const bends = D.bends
export function bendNote(lap, idx, bend) {
  const e = __TRACK__.event
  if (lap + 1 === e.lap && D.t[lap][Math.round(idx)] >= e.start && D.t[lap][Math.round(idx)] <= e.end)
    return e.note
  if (bend.code === 'S/F') return bend.note
  const start = bend.start
  const end = bends[bends.indexOf(bend) + 1]?.start ?? D.u.length - 1
  const rows = D.t.map((t, k) => ({ k, dt: t[end] - t[start] })).sort((a, b) => a.dt - b.dt)
  const own = rows.find((r) => r.k === lap)
  const other = rows[0].k === lap ? rows[1] : rows[0]
  if (D.state[lap].slice(start, end + 1).includes(3)) return e.note
  const low = Math.min(...D.v[lap].slice(start, end + 1))
  const gap = own.dt - other.dt
  const comparison =
    Math.abs(gap) < 0.1 ? '用时接近' : (gap < 0 ? '快' : '慢') + '约 ' + Math.abs(gap).toFixed(1) + ' 秒'
  return (
    '这一段约 ' +
    own.dt.toFixed(1) +
    ' 秒，与第 ' +
    (other.k + 1) +
    ' 圈相比' +
    comparison +
    '。最低估速约 ' +
    Math.round(low) +
    ' km/h，段末约 ' +
    Math.round(D.v[lap][end]) +
    ' km/h。'
  )
}
