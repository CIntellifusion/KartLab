# Real2Sim Lab · 卡丁车复盘与模拟驾驶

[在线体验](https://cintellifusion.github.io/KartLab/) · [下载三赛道离线版](https://github.com/CIntellifusion/KartLab/releases/download/v1.1.0/Real2Sim-Lab.zip) · [三场复盘要点](docs/README.md) · [赛道配置](src/tracks/config.json)

在浏览器里回看 22 个完整计时圈，按赛道位置对比两圈的走线和速度，再切换到 3D 模拟驾驶，挑战当场最快圈。

| 练习 | 日期 | 完整圈 | 圈速参考 | 复盘 | 模拟驾驶 |
| --- | --- | ---: | --- | --- | --- |
| 宝龙 | 2026-12-13 | 7 | L4 · 1:00.38 | [复盘](https://cintellifusion.github.io/KartLab/analyst/) | [驾驶](https://cintellifusion.github.io/KartLab/analyst/drive.html) |
| 上海（暂名） | 2026-09-28 | 8 | L8 · 0:50.69 | [复盘](https://cintellifusion.github.io/KartLab/shanghai/) | [驾驶](https://cintellifusion.github.io/KartLab/shanghai/drive.html) |
| 新港 | 2026-08-08 | 7 | L1 · 0:50.67 | [复盘](https://cintellifusion.github.io/KartLab/xingang/) | [驾驶](https://cintellifusion.github.io/KartLab/xingang/drive.html) |

[![上海复盘与模拟驾驶](docs/assets/real2sim.jpg)](https://cintellifusion.github.io/KartLab/#shanghai)

## 体验

下载后解压，打开 **Real2Sim Lab/index.html**。建议使用支持 WebGL 2 的桌面浏览器。复盘页右上角的「模拟驾驶」会暂停视频。在游戏菜单或暂停页点击「赛道复盘」，即可回到刚才的圈次与画面。

- 按 W 加速，A 和 D 转向，空格刹车，按住 S 刹停后倒车。也可使用方向键或触屏。
- 按 C 在驾驶舱、跟车和高位视角间切换，R 回到赛道，Esc 暂停。按 G 切换影子车，L 切换走线提示。
- 第一次过方格线才开始计时。跑完两圈后，在暂停菜单展开每圈成绩，比较五段用时。

## 新赛道数据

上海基于相机运动数据和路面光流，新港基于场景光流、方向盘位置和音频谐波。估算的尺度、限制与异常时段见[三场复盘要点](docs/README.md)。两个新场地各自的 `src/tracks/<id>/trace.npz` 保存对齐后的过线时间、坐标、逐圈时间、估速与方向数据。脚本会以相同索引生成复盘、模拟器和 GLB。新港排除第 3 圈参与车辆调校，配置的 `excludedLaps` 使用从 0 开始的索引。

可以在安装 NumPy 2、SciPy 和 trimesh 的 Python 环境中执行以下步骤。常规前端构建直接使用已生成的 JSON 和 GLB。下列步骤从已对齐的数据开始，原始相机文件保留在拍摄者本地。

```sh
for id in shanghai xingang; do
  python3 scripts/derive-session.py "$id" "src/tracks/$id/trace.npz"
  python3 src/simulator/import-track.py "$id" "src/tracks/$id/d.json" "src/tracks/$id"
  python3 scripts/circuit-model.py "$id"
done
npm run build
```

如需重新生成本地媒体，运行 `python3 scripts/session-media.py <id> <原始视频路径>`，再运行 `node scripts/session-previews.mjs <id> <原始视频路径>`。需要 FFmpeg 与本机 Chrome。网页与三赛道离线包包含计时圈的压缩视频、过线参考图和走线对比图。录像保留原片时间轴，播放器会直接跳到计时圈。

## 宝龙数据与精度

2026 年 12 月 13 日的车载画面和相机运动数据用于重建赛道轮廓和估算遥测。模型中线约 797 米，复盘划分了 13 组弯道。视频中最快一圈约 60.38 秒。公开预览仅保留 7 个完整计时圈的画面，前 69 秒以静音黑帧保持原片时间轴，播放器会直接跳转到比赛画面。

4,316 个采样点来自图像光流和相机惯性数据的联合估算。原片缺少独立轮速、GPS 和踏板记录。模型采用平面赛道，车辆抓地系数、起步动力和转向响应包含模拟假设。影子车按第 4 圈的示意路线和时间回放。

[复盘方法](docs/analyst/README.md) · [驾驶与调校](docs/analyst/驾驶与调校.md) · [逐弯统计](docs/analyst/data/driving-stats.csv) · [模型与遥测复算包](docs/analyst/data/solver.zip)

## 开发与验证

使用 Node.js 22.12+。本地目录包含运行所需的媒体和静态页面。预览和打包使用 Python 3，浏览器测试使用本机 Chrome。

```sh
npm ci
npm run build
npm test
npm run test:browser
node scripts/check-site.mjs
npm run test:circuits
npm run preview
```

打开 [本地首页](http://127.0.0.1:8080/)。运行 `npm run release` 生成本地三赛道离线包 `dist/Real2Sim-Lab.zip` 和 SHA-256 校验文件。线上发布目录为 `main` 分支的 `docs/`。

| 位置 | 用途 |
| --- | --- |
| `src/analyst/` | 复盘界面、3D 地图、双圈同步、时间轴及报告 |
| `src/simulator/` | 车辆模型、120 Hz 物理、音效、操控及测试 |
| `docs/index.html` 和 `docs/assets/` | 项目首页和缩略图 |
| `docs/analyst/`、`docs/shanghai/`、`docs/xingang/` | 每场的双应用、视频、GLB 和数据 |
| `scripts/` | 网页构建、浏览器检查、预览图生成、离线打包 |

若需重算车辆参数，在装有 NumPy 和 SciPy 的 Python 环境运行 `python3 src/simulator/calibrate.py`，再运行 `npm run build`。复算模型所需数据和脚本在复算包内，详见包内说明。视频准备脚本 `scripts/prepare-media.sh` 仅用于持有原始剪辑的维护者，普通构建可直接使用随库视频。

## 致谢

使用 [Three.js](docs/analyst/data/three-LICENSE.txt)。赛道轮廓参考了 [Sentinel-2 影像](docs/analyst/data/sources.txt)。Contains modified Copernicus Sentinel data 2026.
