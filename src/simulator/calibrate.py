"""Repeatable desktop calibration for the circuit 01 simulator.

Run python3 src/simulator/calibrate.py from the project root. Uses NumPy
and SciPy. Only the existing video-derived data and analyst landmarks are read.
All speed and acceleration fields describe estimates, not vehicle sensors.
"""

import csv
import json
from pathlib import Path
import re

import numpy as np
from scipy.ndimage import gaussian_filter1d

HERE = Path(__file__).resolve().parent
DATA = HERE.parents[1] / 'docs' / 'analyst' / 'data'
G = 9.80665


def load(name):
    return np.genfromtxt(DATA / name, delimiter=',', encoding='utf-8-sig', names=True)


def r(value, digits=3):
    return round(float(value), digits)


def percentiles(data, levels):
    return {f'p{q}': r(np.percentile(data, q)) for q in levels}


def path_stats(points, model_speed):
    # Mean direction change per metre, sampled on a periodic, ~0.5 m grid.
    # Smooth the position over sigma=2 m so CSV rounding and the irregular
    # distances between samples don't dominate the second derivative.
    s = np.r_[0., np.cumsum(np.abs(np.diff(points)))]
    grid = np.linspace(0, s[-1], round(s[-1] / .5), endpoint=False)
    curve = gaussian_filter1d(np.interp(grid, s, points), 2 / grid[1], mode='wrap')
    tangents = np.roll(curve, -1) - np.roll(curve, 1)
    k = np.angle(np.roll(tangents, -1) / np.roll(tangents, 1)) / np.abs(tangents)
    abs_k = np.abs(np.interp(s[:-1], grid, k, period=s[-1]))
    lateral = abs_k * (model_speed[:-1] / 3.6) ** 2 / G
    return {
        'lengthM': r(s[-1]),
        'minRadiusM': r(1 / abs_k.max()),
        'requiredLatG': {**percentiles(lateral, [95, 99]), 'max': r(lateral.max())},
    }, abs_k


def main():
    laps = load('laps.csv')
    model = load('model.csv')
    rows = load('telemetry.csv')
    v = rows['speed_est_kmh']
    ax = rows['longitudinal_est_mps2']
    ay = np.abs(rows['lateral_est_g_right_positive'])
    combined = np.hypot(ay, ax / G)
    lap = rows['lap']
    timing = laps['lap_s']
    optical = rows['optical_support'] > 0
    assert laps['lap'][timing.argmin()] == 4
    assert np.all(np.isfinite(np.array([ax, ay, v, lap, rows['L4_time_pct']])))
    assert np.isclose(model['L4_lap_s'][-1], timing.min())

    def summary(mask):
        return {
            'count': int(mask.sum()),
            'speedKmh': {'min': r(v[mask].min()), **percentiles(v[mask], [50, 95]),
                         'max': r(v[mask].max())},
            'longitudinalMps2': {'min': r(ax[mask].min()),
                                  **percentiles(ax[mask], [1, 5, 50, 95, 99]),
                                  'max': r(ax[mask].max())},
            'absLateralG': {**percentiles(ay[mask], [50, 95, 99]), 'max': r(ay[mask].max())},
            'combinedG': {**percentiles(combined[mask], [95, 99]), 'max': r(combined[mask].max())},
        }

    # A descriptive proxy for the upper net acceleration envelope. Small
    # samples below 35 km/h include a single brief spike in lap 6. Report
    # both pooled and across-lap estimates instead of extrapolating the spike.
    bands = []
    for lo in range(25, 60, 5):
        mask = (v >= lo) & (v < lo + 5) & (ay < .45)
        groups = np.unique(lap[mask])
        p95s = [np.percentile(ax[mask & (lap == i)], 95) for i in groups]
        bands.append({
            'fromKmh': lo, 'toExclusiveKmh': lo + 5, 'count': int(mask.sum()),
            'laps': len(groups), 'p95Mps2': r(np.percentile(ax[mask], 95)),
            'medianLapP95Mps2': r(np.median(p95s)),
        })

    # Neither pedal state nor free rolling resistance can be isolated.
    light = (ay < .45) & (ax < 0) & (ax >= -1)
    heavy = ax <= -1.5
    center, _ = path_stats(model['x_m'] + 1j * model['z_m'], model['L4_speed_est_kmh'])
    line, line_k = path_stats(model['L4_line_x_m'] + 1j * model['L4_line_z_m'],
                              model['L4_speed_est_kmh'])
    result = {
        'lapTimeS': timing.tolist(), 'medianLapS': r(np.median(timing)),
        'bestLap': 4, 'bestLapS': r(timing.min()),
        'all': summary(lap > 0), 'opticalSupport': summary(optical),
        'fastest': summary(lap == 4), 'lowLatBelow045G': bands,
        'lightDecelLowLatMps2': {'count': int(light.sum()), **percentiles(ax[light], [10, 50, 90])},
        'strongDecelMps2': {'count': int(heavy.sum()), **percentiles(ax[heavy], [5, 50, 95])},
        'center': center, 'line': line,
        # Simulation design suggestions only. At partial throttle, take a
        # weighted blend between negative coast and the positive net curve.
        'suggested': {
            'netDriveKmhMps2': [[0, 2.8], [25, 1.8], [37.5, 1.25], [42.5, 1.12],
                               [47.5, 1], [52.5, .8], [55, .65], [57, 0]],
            'gripG': 1.03, 'brakeMps2': 4.5,
            'coastConstantMps2': .25, 'coastQuadraticPerM': .002,
            'cornerLossMps2PerGSquared': .8,
        },
    }
    (HERE / 'calibration.json').write_text(json.dumps(result, indent=2, allow_nan=False) + '\n')

    # Preserve the existing review's corner groups and cross-lap phase map.
    # Lap 4 uses an illustration, so never differentiate (x,z) vs time to
    # estimate speed. Safety margins and fitting errors can vary by corner.
    src = (HERE.parent / 'analyst' / 'bends.js').read_text(encoding='utf-8')
    anchors = re.findall(
        r"""code:\s*['"]([^'"]+)['"],\s*start:\s*(\d+),\s*"""
        r"""peak:\s*(\d+),\s*name:\s*['"]([^'"]+)['"]""",
        src,
    )
    assert len(anchors) == 14
    edges = [int(a[1]) for a in anchors] + [len(model) - 1]
    phase = rows['L4_time_pct'] * model['L4_lap_s'][-1] / 100
    with (DATA / 'driving-stats.csv').open('w', encoding='utf-8-sig', newline='') as f:
        write = csv.writer(f, lineterminator='\n').writerow
        write(['复盘弯组', '地标', '第4圈起点 s', '第4圈终点 s', '中线起点 m',
               '中线终点 m', '7圈采样数', '光流支持 %', '7圈最低估速的中位数 km/h',
               '7圈纵向加速度 P05 m/s²', '7圈纵向加速度 P95 m/s²',
               '7圈横向加速度绝对值 P95 g', '第4圈最低估速 km/h', '第4圈最高估速 km/h',
               '第4圈横向加速度绝对值峰值 g', '第4圈示意走线最小半径 m（2 m 平滑）'])
        for (code, _, _, name), i, j in zip(anchors, edges, edges[1:]):
            begin, end = model['L4_lap_s'][[i, j]]
            part = (phase >= begin) & (phase < end)
            l4 = part & (lap == 4)
            lows = [v[part & (lap == k)].min() for k in laps['lap']]
            write([code, name, r(begin, 2), r(end, 2), r(model['center_m'][i], 1),
                   r(model['center_m'][j], 1), int(part.sum()), r(100 * optical[part].mean(), 1),
                   r(np.median(lows), 1), r(np.percentile(ax[part], 5), 2),
                   r(np.percentile(ax[part], 95), 2), r(np.percentile(ay[part], 95), 2),
                   r(v[l4].min(), 1), r(v[l4].max(), 1), r(ay[l4].max(), 2),
                   r(1 / line_k[i:j].max(), 1)])


if __name__ == '__main__':
    main()
