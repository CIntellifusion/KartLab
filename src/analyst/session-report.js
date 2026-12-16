import { time, compareButton, jumpButton } from './report-controls.js'

export function contents(D) {
  const track = __TRACK__
  const laps = D.t.map((_, k) => ({ k, dt: D.cross[k + 1] - D.cross[k] }))
  const sorted = [...laps].sort((a, b) => a.dt - b.dt)
  const [{ k: best, dt: record }, { k: second, dt: runnerUp }] = sorted
  const median =
    (sorted[Math.floor(sorted.length / 2)].dt + sorted[Math.floor((sorted.length - 1) / 2)].dt) / 2
  const sections = D.names.map((name, j) => {
    const times = D.s.map((row) => row[j])
    const min = Math.min(...times)
    return {
      name,
      j,
      min,
      winner: times.indexOf(min),
      gain: times[second] - times[best],
      potential: times[best] - min,
    }
  })
  const key = [...sections].sort((a, b) => b.gain - a.gain)[0]
  const opportunity = [...sections].sort((a, b) => b.potential - a.potential)[0]
  const ideal = sections.reduce((sum, s) => sum + s.min, 0)
  const rows = laps
    .map(
      ({ k, dt }) => `
    <tr class="${k === best ? 'kl-best' : ''}"><th scope="row">第 ${k + 1} 圈${k === best ? '<span class="kl-fast">最快</span>' : ''}</th>
    <td>${jumpButton(time(dt), k, 0, '起点')}</td>
    <td>${k === best ? '—' : '+' + (dt - record).toFixed(2)}</td>
    ${D.s[k].map((value, j) => `<td>${jumpButton(sections[j].winner === k ? '<strong>' + value.toFixed(2) + '</strong>' : value.toFixed(2), k, D.edge[j], 'S' + (j + 1))}</td>`).join('')}
    <td>${D.excludedLaps?.includes(k) ? '—' : Math.round(Math.max(...D.v[k]))}</td></tr>`
    )
    .join('')
  const e = track.event
  const pos = D.t[e.lap - 1].findIndex((t) => t >= e.start)
  const report = `
    <h3>第 ${best + 1} 圈最快，圈时 ${time(record)}</h3>
    <p>共识别 ${laps.length} 个完整圈，圈时中位数为 ${time(median)}。第 ${second + 1} 圈排名第二，落后 <strong>${(runnerUp - record).toFixed(2)} 秒</strong>。</p>
    <div class="kl-tablebox" role="region" aria-label="完整圈分段用时" tabindex="0">
      <table><thead><tr><th>圈次</th><th>圈时</th><th>距最快</th>
      ${sections.map(({ name, j }) => `<th>S${j + 1} ${name}</th>`).join('')}<th>峰值估速 km/h</th></tr></thead>
      <tbody>${rows}</tbody></table>
    </div>
    <p class="kl-caption">点击圈时或分段可以跳到画面。各段以秒计，青绿色粗体为该段最短用时。小数位用于比较，不代表官方计时精度。</p>
    <div class="kl-block kl-grid">
      <figure><a href="lines.jpg" target="_blank" rel="noopener"><img src="lines.jpg" alt="最快两圈同位置车载画面对比">放大两圈走线对照 ↗</a></figure>
      <div>
        <h3>两圈最大优势在 S${key.j + 1} · ${key.name}</h3>
        <p>从原片 ${time(D.t[best][D.edge[key.j]])} 起，第 ${best + 1} 圈用时约 ${D.s[best][key.j].toFixed(2)} 秒，比第 ${second + 1} 圈快约 ${key.gain.toFixed(2)} 秒。对照路边护墙和方向盘，检查差距出现在入弯还是出弯。</p>
        <div class="kl-actions">${compareButton('对比第 ' + (best + 1) + ' 圈与第 ' + (second + 1) + ' 圈', best, D.edge[key.j], second)}</div>
      </div>
    </div>
    <div class="kl-block"><h3>${e.title}　${time(e.start)} – ${time(e.end)}</h3>
    <p>${e.note}</p><div class="kl-actions">${compareButton('与最快圈对照', e.lap - 1, pos, best)}</div></div>
    <div class="kl-block"><h3>五段最短用时合计 ${time(ideal)}</h3>
    <p>这是假设能把各圈最快分段连起来的参考值，没有对应的完整实跑圈。${opportunity.potential > 0.05 ? `可先回看 S${opportunity.j + 1}（${opportunity.name}），第 ${opportunity.winner + 1} 圈在这里比最快整圈少用约 ${opportunity.potential.toFixed(2)} 秒。` : ''}</p>
    ${opportunity.potential > 0.05 ? `<div class="kl-actions">${compareButton('查看这一段', opportunity.winner, D.edge[opportunity.j], best)}</div>` : ''}
    </div>`
  const explanation = `
    <h3>${track.name} · ${laps.length} 个完整计时圈</h3>
    <p>${track.temporaryName ? '“上海”是本次练习的暂用名，具体场地待确认。' : ''}${track.timing} 录像帧率约 29.97 fps。只计两次连续通过参照物的区间，按原片时间轴回看。</p>
    <div class="kl-actions"><a href="data/finish-frames.jpg" target="_blank" rel="noopener">逐次过线画面 ↗</a></div>
    <div class="kl-block"><h3>模型与车速</h3>
    <p>${track.evidence} 模型中线约 ${Math.round(D.d.at(-1))} 米，示意路宽约 ${D.width} 米。按平面闭合建模，模型里的护墙、看台和树木只用于辨认环境。</p>
    <p>每圈按共同的参考位置对齐，色带表示沿路线的速度变化。灰色区间不显示估速与方向数值。模型没有独立测量每圈的横向位置，比较实际走线请看双圈画面。加速和减速用平滑后的估算加速度判定，阈值为 ±0.5 m/s²，不能据此确定踏板动作。</p>
    <p>场地尺度会影响估速和模拟器调校。手动划分的弯号、分段和游戏内的抓地力仅供本次复盘和练习使用。</p></div>`
  const files = `
    <div class="kl-block"><h3>视频、模型与数据</h3><div class="kl-actions">
      <a href="fastest-lap.mp4" target="_blank" rel="noopener">最快圈视频 ↗</a>
      <a href="${track.id}.glb" download>3D 模型 GLB</a>
      <a href="data/laps.csv" download>圈时 CSV</a>
      <a href="data/corners.csv" download>逐弯对比 CSV</a>
      <a href="data/telemetry.csv" download>逐点遥测 CSV</a>
      <a href="data/model.csv" download>模型坐标 CSV</a>
      <a href="data/calibration.json" download>车辆调校 JSON</a>
    </div><div class="kl-credit"><a href="../analyst/data/three-LICENSE.txt" target="_blank" rel="noopener">Three.js License</a></div></div>`
  return { report, explanation, files }
}
