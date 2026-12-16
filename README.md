# Cart Real2Sim Lab

[导入自己的视频](https://cintellifusion.github.io/KartLab/import/) · [在线复盘和驾驶](https://cintellifusion.github.io/KartLab/) · [下载离线版](https://github.com/CIntellifusion/KartLab/releases/download/v1.2.1/Cart-Real2Sim-Lab.zip) · [版本说明](https://github.com/CIntellifusion/KartLab/releases/tag/v1.2.1)

用一段车载录像标记圈速、重建 3D 赛道草图。也可以直接打开三条赛道的 22 个计时圈，对比走线，再开卡丁车挑战视频里的最快圈。

这是独立制作的模拟项目，非场地方出品。赛道用编号代称，场景和车辆参数仅供体验。实拍片段保留了现场画面和声音。

**欢迎 PR！** 可以从修正文档、改进光流追踪、补充赛道数据或调校车辆开始。[如何贡献](#如何贡献) · [发起 Pull Request](https://github.com/CIntellifusion/KartLab/compare) · [分享赛道或请求帮助](https://github.com/CIntellifusion/KartLab/issues/new?template=track.md)

## 如何上传自己的视频，重建赛道并分析圈速

打开 [视频导入页](https://cintellifusion.github.io/KartLab/import/)，无需安装软件或登录。**选择视频后，浏览器在本机读取和分析原片，视频不会上传到服务器或 GitHub。** 关闭或刷新页面前请先导出结果。

没有录像也可以试用。在线点击 **试用赛道 02 示例**，等示例载入后点 **生成 3D 草图**。示例预先标好了过线时刻，路线由浏览器根据画面重新计算。

1. **准备录像。** 固定前视镜头，让赛道和远处地标保持可见。保留原速、无剪辑的连续画面，至少两次经过同一条计时线。若想比两圈，需要拍到三次过线。
2. **选择本地视频。** 点击同名按钮，或把文件拖进页面。推荐 MP4（H.264）。如果画面全黑，先检查片头，或用下方命令转码。
3. **标记过线。** 拖动进度条，暂停后用 ±0.05 秒微调，或直接输入视频秒数。每次车头到达同一参照物时点 **标记过线** 或按 <kbd>M</kbd>。点时间标签可以跳回画面，点 × 删除误标。
4. **比较圈速。** 每两个相邻标记组成一圈。查看最快圈和时间差，点 **回放** 核对。若一圈时间接近其他圈的两倍，先检查中间是否漏标。
5. **重建轮廓。** 选择画面稳定、没有打转的一圈，按俯视图选顺时针或逆时针。知道赛道全长时填入米数，未知时留空。点 **生成 3D 草图**，拖动旋转，滚轮缩放，点 **回放此圈** 检查弯道顺序。
6. **检查并保存。** 如果弯向不符，先检查方向和过线时刻，再换一圈试试。也可以点 **手动画线**，从起点依行驶顺序点出路线，在弯道多设几个点，最后点 **闭合路线**。

| 导出文件 | 包含的内容 | 可以用来做什么 |
| --- | --- | --- |
| `laps.csv` | 圈次、起止秒数、用时、与最快圈的差值 | 在表格软件中复盘整场表现 |
| `track.json` | 过线时刻、参考圈、方向、单位、方法、闭合坐标 | 检查路线，分享给协作者继续校准 |
| `track.glb` | 路面、路肩、起终点的 3D 示意模型 | 在支持 glTF 的 3D 工具中查看或编辑 |

**用赛道 02 的录像核对结果。** 解压离线包，打开 `Cart Real2Sim Lab/index.html`，点 **导入视频**，选择包内的 `track-02/onboard.mp4`。该文件保留了原片时间轴，开头有黑帧。分别输入 `371.62`、`423.62`、`474.31` 秒，每次输入后点 **标记过线**。这两圈用时应为 **52.00 秒** 和 **50.69 秒**，相差 **1.31 秒**。选择第 2 圈，方向选顺时针，填上模型估长 638 米，尝试生成并导出草图。

<details>
<summary>打不开 MOV、HEVC 或大体积视频时如何转码</summary>

在装有 FFmpeg 的电脑上，把下面的输入文件名换成自己的录像。命令生成一份便于浏览器定位的 H.264 副本，保留原片。转码后请对着新文件重新标记过线。

```sh
ffmpeg -i "onboard.mov" -map 0:v:0 -map '0:a:0?' -map_metadata -1 \
  -vf "scale=1280:-2,fps=30" -c:v libx264 -pix_fmt yuv420p -g 30 \
  -c:a aac -movflags +faststart "onboard-browser.mp4"
```

</details>

### 草图可以精确到什么程度

计时来自人工标出的过线时刻，受视频帧率和参照物遮挡影响。自动重建适用于 **5 至 180 秒** 的单圈。程序每秒采样约 6 帧，跟踪远景变化，假设路面平坦、入弯减速，最后校正首尾偏差。远景匹配率表示可追踪的相邻画面占比，不能用来判断地图精度。转头、镜头防抖、前车遮挡和立交都会影响轮廓。

没有长度标尺时，JSON 的路线周长归一化为 1，GLB 用 500 米作为显示尺度。输入长度只会缩放模型。手绘路线按匀速回放。单段录像无法独立确定路宽、高程或轮胎抓地力。

**想把自己的赛道开起来？** 本版导入页可以计时、回放并导出草图。要加入可驾驶赛道库，还需对齐多圈位置、确认比例、设置赛道边界和计时点，并验证车辆参数。可以先[提交赛道资料](https://github.com/CIntellifusion/KartLab/issues/new?template=track.md)，附上导出的数据和需要校对的弯道。

## 如何贡献

- **分享新赛道。** 在[赛道 Issue](https://github.com/CIntellifusion/KartLab/issues/new?template=track.md) 中写明场地、行驶方向、过线参照、有效圈次与长度来源。可以附上截图，或将 `laps.csv` 和 `track.json` 打包一起提供。请注明哪些数据来自实测，哪些是估算。
- **分享示例画面。** GitHub Issue 和 PR 对所有人公开。确实需要录像复现问题时，只分享你有权公开的最短片段，先处理人脸、车牌、声音和位置元数据。原片可以放在仓库外或已忽略的 `uploads/` 目录。请勿直接放入公开发布的 `docs/`。
- **提交代码或文档。** [Fork 仓库](https://github.com/CIntellifusion/KartLab/fork)，在自己的分支上修改。改页面时请改 `src/` 里的源文件并重新构建，检查 `git diff`，只提交相关文件。向 `main` [发起 PR](https://github.com/CIntellifusion/KartLab/compare)，说明改了什么、如何验证，以及已知误差。小改动也欢迎。

以下命令适用于已安装 Node.js 22.12+、Python 3 和 Chrome 的开发环境。将 `YOUR_ACCOUNT` 换成自己的 GitHub 用户名。

```sh
git clone https://github.com/YOUR_ACCOUNT/KartLab.git
cd KartLab
git switch -c improve-track-import
npm ci
npm run build
npm test
npm run test:import
npm run preview
```

打开 [本地首页](http://127.0.0.1:8080/) 或 [本地导入页](http://127.0.0.1:8080/import/)。提交更改后用 `git push -u origin improve-track-import` 推送分支。

## 已收录赛道

| 练习 | 日期 | 完整圈 | 圈速参考 | 复盘 | 模拟驾驶 |
| --- | --- | ---: | --- | --- | --- |
| 赛道 01 | 2026-12-13 | 7 | L4 · 1:00.38 | [复盘](https://cintellifusion.github.io/KartLab/analyst/) | [驾驶](https://cintellifusion.github.io/KartLab/analyst/drive.html) |
| 赛道 02 | 2026-09-28 | 8 | L8 · 0:50.69 | [复盘](https://cintellifusion.github.io/KartLab/track-02/) | [驾驶](https://cintellifusion.github.io/KartLab/track-02/drive.html) |
| 赛道 03 | 2026-08-08 | 7 | L1 · 0:50.67 | [复盘](https://cintellifusion.github.io/KartLab/track-03/) | [驾驶](https://cintellifusion.github.io/KartLab/track-03/drive.html) |

[![赛道 02 复盘与模拟驾驶](docs/assets/circuits.jpg)](https://cintellifusion.github.io/KartLab/#track-02)

## 体验

下载后解压，打开 **Cart Real2Sim Lab/index.html**。建议使用支持 WebGL 2 的桌面浏览器。复盘页右上角的「模拟驾驶」会暂停视频。在游戏菜单或暂停页点击「赛道复盘」，即可回到刚才的圈次与画面。

- 按 W 加速，A 和 D 转向，空格刹车，按住 S 刹停后倒车。也可使用方向键或触屏。
- 按 C 在头盔、跟车和高位视角间切换，R 回到赛道，Esc 暂停。头盔视角会随路面和路肩震动，入弯时身体向弯外倾斜、视线转向弯心并看往出弯方向。按 G 切换影子车，L 切换走线提示。
- 第一次过方格线才开始计时。跑完两圈后，在暂停菜单展开每圈成绩，比较五段用时。

## 复算已收录的赛道

赛道 02 基于相机运动数据和路面光流，赛道 03 基于场景光流、方向盘位置和音频谐波。估算的尺度、限制与异常时段见[三场复盘要点](docs/README.md)。赛道 02 和 03 各自的 `src/tracks/<id>/trace.npz` 保存对齐后的过线时间、坐标、逐圈时间、估速与方向数据。脚本会以相同索引生成复盘、模拟器和 GLB。赛道 03 的第 3 圈不参与车辆调校，配置的 `excludedLaps` 使用从 0 开始的索引。

可以在安装 NumPy 2、SciPy 和 trimesh 的 Python 环境中执行以下步骤。常规前端构建直接使用已生成的 JSON 和 GLB。下列脚本从已对齐的 `trace.npz` 开始，只处理已收录的赛道 02 和 03 数据。导入页导出的 `track.json` 还缺少多圈对齐与遥测，不能直接替代 `trace.npz` 或模拟器中的同名文件。

```sh
for id in $(node -p "require('./src/tracks/config.json').slice(1).map(t => t.id).join(' ')"); do
  python3 scripts/derive-session.py "$id" "src/tracks/$id/trace.npz"
  python3 src/simulator/import-track.py "$id" "src/tracks/$id/d.json" "src/tracks/$id"
  python3 scripts/circuit-model.py "$id"
done
npm run build
```

如需重新生成本地媒体，运行 `python3 scripts/session-media.py <id> <原始视频路径>`，再运行 `node scripts/session-previews.mjs <id> <原始视频路径>`。需要 FFmpeg 与本机 Chrome。网页与三赛道离线包包含计时圈的压缩视频、过线参考图和走线对比图。录像保留原片时间轴，播放器会直接跳到计时圈。

## 赛道 01 数据与精度

2026 年 12 月 13 日的车载画面和相机运动数据用于重建赛道轮廓和估算遥测。模型中线约 797 米，复盘划分了 13 组弯道。视频中最快一圈约 60.38 秒。公开预览仅保留 7 个完整计时圈的画面，前 69 秒以静音黑帧保持原片时间轴，播放器会直接跳转到比赛画面。

4,316 个采样点来自图像光流和相机惯性数据的联合估算。原片缺少独立轮速、GPS 和踏板记录。模型采用平面赛道，车辆抓地系数、起步动力和转向响应包含模拟假设。影子车按第 4 圈的示意路线和时间回放。

[复盘方法](docs/analyst/README.md) · [驾驶与调校](docs/analyst/驾驶与调校.md) · [逐弯统计](docs/analyst/data/driving-stats.csv) · [模型与遥测复算包](docs/analyst/data/solver.zip)

## 项目结构与完整测试

使用 Node.js 22.12+。本地目录包含运行所需的媒体和静态页面。预览和打包使用 Python 3，浏览器测试使用本机 Chrome。

```sh
npm ci
npm run build
npm test
npm run test:import
npm run test:browser
node scripts/check-site.mjs
npm run test:circuits
npm run preview
```

打开 [本地首页](http://127.0.0.1:8080/)。运行 `npm run release` 生成本地三赛道离线包 `dist/Cart-Real2Sim-Lab.zip` 和 SHA-256 校验文件。线上发布目录为 `main` 分支的 `docs/`。

| 位置 | 用途 |
| --- | --- |
| `src/import/` | 视频采样、过线标记、光流估算、手绘路线和 GLB 导出 |
| [`src/tracks/config.json`](src/tracks/config.json) | 赛道名称、来源、宽度和异常圈配置 |
| `src/analyst/` | 复盘界面、3D 地图、双圈同步、时间轴及报告 |
| `src/simulator/` | 车辆模型、120 Hz 物理、音效、操控及测试 |
| `docs/index.html` 和 `docs/assets/` | 项目首页和缩略图 |
| `docs/analyst/`、`docs/track-02/`、`docs/track-03/` | 每场的双应用、视频、GLB 和数据 |
| `scripts/` | 网页构建、浏览器检查、预览图生成、离线打包 |

若需重算车辆参数，在装有 NumPy 和 SciPy 的 Python 环境运行 `python3 src/simulator/calibrate.py`，再运行 `npm run build`。复算模型所需数据和脚本在复算包内，详见包内说明。视频准备脚本 `scripts/prepare-media.sh` 仅用于持有原始剪辑的维护者，普通构建可直接使用随库视频。

## 致谢

使用 [Three.js](docs/analyst/data/three-LICENSE.txt)。赛道轮廓参考了 [Sentinel-2 影像](docs/analyst/data/sources.txt)。Contains modified Copernicus Sentinel data 2026.
