# KartLab · 深圳宝龙竞速

[项目首页](https://cintellifusion.github.io/KartLab/) · [Analyst 赛道复盘](https://cintellifusion.github.io/KartLab/analyst/) · [Simulator 模拟驾驶](https://cintellifusion.github.io/KartLab/analyst/drive.html) · [下载离线版](https://github.com/CIntellifusion/KartLab/releases/latest/download/KartLab-Shenzhen.zip)

KartLab 把同一次卡丁车练习的 7 个完整圈放进一条可驾驶的 3D 赛道。先用车载画面对比两条走线，再自己开一圈，看看时间差出在哪个弯。

| [赛道复盘](https://cintellifusion.github.io/KartLab/analyst/) | [模拟驾驶](https://cintellifusion.github.io/KartLab/analyst/drive.html) |
| --- | --- |
| [![赛道图与车载复盘](docs/analyst/preview.jpg)](https://cintellifusion.github.io/KartLab/analyst/) | [![第一组右弯](docs/analyst/drive-preview.jpg)](https://cintellifusion.github.io/KartLab/analyst/drive.html) |
| 同步车载视频、3D 地图和估算遥测。按赛道位置对齐两圈，检查加减速和弯心位置。 | 驾驶 04 号卡丁车挑战第 4 圈的 1:00.38。可以调整抓地力、制动力、动力和转向响应。 |

## 体验

下载后解压，打开 **KartLab/index.html**。建议使用支持 WebGL 2 的桌面浏览器。复盘页右上角的「模拟驾驶」会暂停视频。在游戏菜单或暂停页点击「赛道复盘」，即可回到刚才的圈次与画面。

- 按 W 加速，A 和 D 转向，空格刹车，按住 S 刹停后倒车。也可使用方向键或触屏。
- 按 C 在驾驶舱、跟车和高位视角间切换，R 回到赛道，Esc 暂停。按 G 切换影子车，L 切换走线提示。
- 第一次过方格线才开始计时。跑完两圈后，在暂停菜单展开每圈成绩，比较五段用时。

## 数据与精度

2026 年 12 月 13 日的车载画面和相机运动数据用于重建赛道轮廓和估算遥测。模型中线约 797 米，复盘划分了 13 组弯道。视频中最快一圈约 60.38 秒。公开预览仅保留 7 个完整计时圈的画面，前 69 秒以静音黑帧保持原片时间轴，播放器会直接跳转到比赛画面。

4,316 个采样点来自图像光流和相机惯性数据的联合估算。原片缺少独立轮速、GPS 和踏板记录。模型采用平面赛道，车辆抓地系数、起步动力和转向响应包含模拟假设。影子车按第 4 圈的示意路线和时间回放。

[复盘方法](docs/analyst/README.md) · [驾驶与调校](docs/analyst/驾驶与调校.md) · [逐弯统计](docs/analyst/data/driving-stats.csv) · [模型与遥测复算包](docs/analyst/data/solver.zip)

## 开发与验证

使用 Node.js 22.12+。仓库已包含运行所需的媒体和静态页面。预览和打包使用 Python 3，浏览器测试使用本机 Chrome。

```sh
npm ci
npm run build
npm test
npm run test:browser
node scripts/check-site.mjs
npm run preview
```

打开 [本地首页](http://127.0.0.1:8080/)。运行 `npm run release` 生成离线 ZIP 和 SHA-256 校验文件。线上发布目录为 `main` 分支的 `docs/`。

| 位置 | 用途 |
| --- | --- |
| `src/analyst/` | 复盘界面、3D 地图、双圈同步、时间轴及报告 |
| `src/simulator/` | 车辆模型、120 Hz 物理、音效、操控及测试 |
| `docs/index.html` 和 `docs/assets/` | 项目首页和缩略图 |
| `docs/analyst/` | 两个应用的构建产物、视频、GLB 和数据 |
| `scripts/` | 网页构建、浏览器检查、预览图生成、离线打包 |

若需重算车辆参数，在装有 NumPy 和 SciPy 的 Python 环境运行 `python3 src/simulator/calibrate.py`，再运行 `npm run build`。复算模型所需数据和脚本在复算包内，详见包内说明。视频准备脚本 `scripts/prepare-media.sh` 仅用于持有原始剪辑的维护者，普通构建可直接使用随库视频。

## 致谢

使用 [Three.js](docs/analyst/data/three-LICENSE.txt)。赛道轮廓参考了 [Sentinel-2 影像](docs/analyst/data/sources.txt)。Contains modified Copernicus Sentinel data 2026.
