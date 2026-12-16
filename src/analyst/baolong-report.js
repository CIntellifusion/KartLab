import { time, compareButton, jumpButton } from './report-controls.js'
function lapReport(D) {
  const durations = D.t.map((_, k) => D.cross[k + 1] - D.cross[k])
  const best = Math.min(...durations)
  const bestLap = durations.indexOf(best)
  const rows = durations
    .map(
      (seconds, k) => `
    <tr class="${k === bestLap ? 'kl-best' : ''}">
      <th scope="row">第 ${k + 1} 圈${k === bestLap ? '<span class="kl-fast">最快</span>' : ''}</th>
      <td>${jumpButton(time(seconds), k, 0, '起点')}</td>
      <td>${k === bestLap ? '—' : '+' + (seconds - best).toFixed(2)}</td>
      ${D.s[k].map((dt, j) => `<td>${jumpButton(dt.toFixed(2), k, D.edge[j], ' S' + (j + 1) + ' ' + D.names[j])}</td>`).join('')}
      <td>${Math.round(Math.max(...D.v[k]))}</td>
    </tr>`
    )
    .join('')
  return `
    <h3>第 4 圈最快，优势来自连续右弯接左弯</h3>
    <p>第 4 圈用时 <strong>${time(best)}</strong>，比第 1 圈快约 <strong>${(durations[0] - best).toFixed(1)} 秒</strong>。第一段第 1 圈稍快，到了第二段，第 4 圈用约 13.0 秒完成，比第 1 圈少用约 0.7 秒。</p>
    <div class="kl-tablebox" role="region" aria-label="七圈分段时间表，可横向滚动" tabindex="0">
      <table aria-label="七个完整圈的圈时、分段估计和峰值估速">
        <thead><tr><th scope="col">圈次</th><th scope="col">圈时</th><th scope="col">距最快</th>
          <th scope="col">S1 快弯</th><th scope="col">S2 右接左</th><th scope="col">S3 左回头</th><th scope="col">S4 双右</th><th scope="col">S5 末段</th><th scope="col">峰值 km/h</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p class="kl-caption">点击圈时或分段时间即可回看。分段与差值单位为秒。圈时取自视频，分段按行驶方向变化对齐，保留两位小数方便比较，实际精度有限。</p>
    <div class="kl-block kl-grid">
      <figure>
        <a href="lines.jpg" target="_blank" rel="noopener"><img loading="lazy" src="lines.jpg" alt="第 4、1、6、3 圈在右弯后半段、左弯弯心和出口的车载画面对照"></a>
        <figcaption><a href="lines.jpg" target="_blank" rel="noopener">放大四圈走线对照图 ↗</a></figcaption>
      </figure>
      <div>
        <h3>同样靠近左弯弯心，出口相差约 5 km/h</h3>
        <p>右弯后半段，两圈的估速都在 39 km/h 左右。第 1 圈换向前降到约 35 km/h，第 4 圈则继续提速。两圈都靠近了左侧红白路肩，到出口时第 4 圈约 50 km/h，第 1 圈约 45 km/h。</p>
        <div class="kl-actions">${compareButton('换向 · 第 4 圈与第 1 圈', 3, 184, 0)}</div>
        <h3>下次可以固定两个参照物</h3>
        <p>在没有前车干扰时，从右弯后半段的路肩开始，到左弯出口右侧的白墙为止。比较换向时的车头朝向、出口速度和这段用时。第 4 圈这段约 6.8 秒，第 1 圈约 7.4 秒。</p>
        <div class="kl-actions">${compareButton('左弯出口 · 第 4 圈与第 1 圈', 3, 229, 0)}</div>
      </div>
    </div>
    <div class="kl-block">
      <h3>左回头弯前，留意减速后的衔接</h3>
      <p>第 4 圈在原片 04:46.9 附近达到约 56 km/h，到 04:49.9 降到约 36 km/h。第 1 圈与第 4 圈的第三段都在 13 秒左右，可以把两处左侧路肩和出口连起来比较。</p>
      <div class="kl-actions">${compareButton('左回头 · 第 4 圈与第 1 圈', 3, 310, 0)}${compareButton('末段 · 第 1 圈与第 4 圈', 0, 480, 3)}</div>
    </div>
    <div class="kl-block">
      <h3>把受其他车辆影响的片段单独看</h3>
      <p>第 3 圈在 03:39–03:42 有车辆并行，随后明显减速。第 7 圈进入末段前与最快圈用时接近，08:07–08:12 遇到多辆车，末段慢约 1.5 秒。两处的时间差都不能单独归因于走线。</p>
      <div class="kl-actions">${compareButton('并行 · 第 3 圈与第 4 圈', 2, 261, 3)}${compareButton('车群 · 第 7 圈与第 4 圈', 6, 480, 3)}</div>
    </div>`
}

const explanation = `
  <h3>圈时来自画面，车速、方向和位置来自估算</h3>
  <p>原片全长约 9 分 46 秒，拍摄帧率为 29.97 帧/秒。播放器只保留 7 个完整圈的画面，时间沿用原片，预览为 10 帧/秒，最快圈视频保留原帧率。</p>
  <div class="kl-block kl-list">
    <p><b>圈次与分段</b>　按起终点方格线连续 8 次通过的画面得到 7 个完整圈，出场和回维修区的片段不计入。过线时刻受镜头盲区影响，未与官方计时核对。S/F 指起终点，T1–T13 是本次复盘的弯组编号。S1–S5 按第 4 圈约 12、25、38、48 秒处分界。</p>
    <p><b>双圈对照</b>　两圈按行驶方向变化近似对齐，对照画面会调整播放速度。累计差为所选圈用时减去对照圈用时，负值表示所选圈更快。若画面略有错位，请以路肩和地标为准。</p>
    <p><b>估算车速</b>　从原片 17,552 帧相机数据提取姿态和加速度，校正重力与约每秒 0.405° 的航向漂移。结合车头在画面中的位置和路面光流，减轻头部转动的影响。没有可用的 GPS 速度或轮速，发动机声音也未用于测速。</p>
    <p><b>航向变化</b>　单位为度/秒，向右为正、向左为负。它描述行驶方向改变的快慢，无法还原方向盘转角。</p>
    <p><b>加减速</b>　平滑后的纵向加速度超过 +0.32 m/s² 时标为加速，低于 −0.32 m/s² 时标为减速，其余标为平稳。路面光流支持不足且两种估计不一致时标为不确定。原片没有记录油门或刹车踏板，不能由色带判断踩踏动作。</p>
  </div>
  <div class="kl-block">
    <h3>3D 模型能说明什么</h3>
    <p>多圈轨迹闭合后，结合路肩画面和两期约 10 米分辨率的卫星影像调整整体轮廓。模型中线约 0.80 公里，单圈估算行驶里程约 0.76 公里。路宽按约 8–9 米建模，路面按平面处理，门架、护墙和维修区为示意。</p>
    <p style="margin-top:10px"><strong>只有第 4 圈绘制了横向走线示意。</strong> 位置依据可见路缘人工标注并插值。其他圈沿中线呈现动态数据，无法从模型量出轮胎到白线的距离。</p>
    <div class="kl-actions">
      <a href="data/finish-frames.jpg" target="_blank" rel="noopener">过线画面 ↗</a>
      <a href="data/footprint.png" target="_blank" rel="noopener">卫星轮廓对照 ↗</a>
      <a href="data/sources.txt" target="_blank" rel="noopener">影像来源与处理 ↗</a>
    </div>
  </div>`

const files = `
  <div class="kl-block">
    <h3>视频、模型与数据</h3>
    <div class="kl-actions">
      <a href="fastest-lap.mp4" target="_blank" rel="noopener">最快圈视频 ↗</a>
      <a href="track-${__TRACK__.code}.glb" download="track-${__TRACK__.code}.glb">3D 模型 GLB</a>
      <a href="data/laps.csv" download>圈时 CSV</a>
      <a href="data/telemetry.csv" download>逐点遥测 CSV</a>
      <a href="data/model.csv" download>模型坐标 CSV</a>
      <a href="data/camera.csv" download>相机数据 CSV</a>
      <a href="data/solver.zip" download>计算复核包</a>
      <a href="README.md" target="_blank" rel="noopener">完整说明 ↗</a>
    </div>
    <div class="kl-credit">Contains modified Copernicus Sentinel data 2026　·　<a href="data/three-LICENSE.txt" target="_blank" rel="noopener">Three.js License</a></div>
  </div>`

export function contents(D) {
  return { report: lapReport(D), explanation, files }
}
