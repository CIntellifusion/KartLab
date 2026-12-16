"""Generate simulator data from an aligned review or a raw closed trace.

    python3 src/simulator/import-track.py xingang work/xingang/d.json src/tracks/xingang

The .npz fallback reads xy (metres, X forward, Z right), cross and t
(seconds), and optional omega (degrees/s). It estimates speed from the mean
path, which is less accurate than the fused speed in a review's d.json.
The generated player configuration is a game tune, not measured hardware.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks


def smooth(a, sigma):
    # The last sample is the next lap's first position. Avoid double weighting it.
    core = gaussian_filter1d(a[..., :-1], max(.1, sigma), axis=-1, mode='wrap')
    return np.concatenate([core, core[..., :1]], axis=-1)


def curvature(path, ds):
    tangent = np.roll(path[:-1], -1) - np.roll(path[:-1], 1)
    delta = np.angle(np.roll(tangent, -1) / np.roll(tangent, 1))
    k = delta / np.maximum(.02, np.abs(tangent))
    return smooth(np.r_[k, k[0]], 1.4 / ds)


def turns(k, ds):
    # Fallback for raw traces without authored landmarks.
    peaks = find_peaks(np.abs(k), prominence=.017, distance=max(1, round(10 / ds)))[0]
    rows = [['S/F', 0, 0, '计时直道']]
    for i in peaks:
        if min(i, len(k) - 1 - i) * ds < 3:
            continue
        start = max(rows[-1][2] + 1, int(i - 7 / ds))
        rows.append(['T' + str(len(rows)), start, int(i), '右弯' if k[i] > 0 else '左弯'])
    return rows


def curbs(k, lap, ds):
    result = []
    for side in (-1, 1):
        mask = side * k[:-1] > .036
        edges = np.flatnonzero(np.diff(np.r_[False, mask, False]))
        for a, b in edges.reshape((-1, 2)):
            if (b - a) * ds > 1.8:
                result.append([side, round(float(lap[a]), 4), round(float(lap[b]), 4)])
    return result


def stats(speed, ax, lateral):
    def summary(a):
        return {name: round(float(np.percentile(a, q)), 3)
                for name, q in [('min', 0), ('p1', 1), ('p50', 50), ('p95', 95),
                                ('p99', 99), ('max', 100)]}
    return {
        'count': int(speed.size),
        'speedKmh': summary(speed),
        'longitudinalMps2': summary(ax),
        'absLateralG': summary(np.abs(lateral)),
        'combinedG': summary(np.hypot(lateral, ax / 9.80665)),
    }


def tune(speed, ax, lateral, k, best):
    # Pooled high-acceleration observations on low-lateral-load samples
    # constrain the net drive envelope. A decreasing rental-kart prior
    # covers the launch and sparsely observed speeds.
    top = float(np.ceil(np.percentile(speed, 99.9) + .75))
    points = []
    last = 3.1
    for fraction, prior in [(0, 2.8), (.35, 2.1), (.55, 1.65), (.7, 1.28), (.85, 1.), (.95, .7)]:
        center = top * fraction
        m = (np.abs(speed - center) < top * .09) & (np.abs(lateral) < .55)
        bias = min(.76, m.sum() / 120)
        upper = np.percentile(ax[m], 97) if m.any() else prior
        a = min(last, prior * (1 - bias) + np.clip(upper, .4, 2.8) * bias)
        last = float(a)
        points.append([round(center, 2), round(last, 2)])
    points.append([top, 0])
    # Lateral demand from the actual model is an additional check on
    # uncertain scale. Limit the effect of very local curvature spikes.
    observed = np.percentile(np.hypot(lateral, ax / 9.80665), 99)
    demand = np.percentile(np.abs(k) * (speed[best] / 3.6) ** 2 / 9.80665, 95)
    grip = np.clip(max(observed + .09, demand), .89, 1.2)
    braking = np.clip(-np.percentile(ax, 1) + .7, 3.6, 5.7)
    return {
        'netDriveKmhMps2': points, 'gripG': round(float(grip), 2),
        'brakeMps2': round(float(braking), 1), 'coastConstantMps2': .25,
        'coastQuadraticPerM': .002, 'cornerLossMps2PerGSquared': .8,
    }


def make_data(venue, data):
    times = np.asarray(data['t'], dtype=float)
    cross = np.asarray(data['cross'], dtype=float)
    xy = np.asarray(data.get('ctr', data.get('xy')), dtype=float)
    line = np.asarray(data.get('line', xy), dtype=float)
    n = len(xy) - 1
    if n < 32 or times.shape != (len(cross) - 1, n + 1) or line.shape != xy.shape:
        raise ValueError('Track needs one XZ pair and one timestamp per sample and lap')
    laps = np.diff(cross)
    best = int(data.get('best', laps.argmin()))
    lap = times[best] - times[best, 0]
    lap[-1] = laps[best]
    if np.any(np.diff(times, axis=1) <= 0) or np.any(np.diff(lap) <= 0):
        raise ValueError('Timestamps must increase strictly within each lap')
    if np.linalg.norm(xy[0] - xy[-1]) > .1:
        raise ValueError('The last centerline point must repeat the first point')
    xy[-1] = xy[0]
    line[-1] = line[0]
    path = xy[:, 0] + 1j * xy[:, 1]
    dist = np.r_[0., np.cumsum(np.abs(np.diff(path)))]
    if np.min(np.diff(dist)) < .001:
        raise ValueError('Coincident centerline points')
    ds = dist[-1] / n
    k = curvature(path, ds)
    if 'v' in data:
        speed = np.asarray(data['v'], dtype=float)
    else:
        speed = smooth(np.gradient(dist) * 3.6 / np.gradient(times, axis=1), 1.5 / ds)
    omega = np.asarray(data['omega']) if 'omega' in data else np.rad2deg(k * speed / 3.6)
    ay = np.deg2rad(omega) * speed / 3.6 / 9.80665
    if 'acc' in data:
        ax = np.asarray(data['acc'])
    else:
        ax = smooth(np.gradient(speed / 3.6, axis=1) / np.gradient(times, axis=1), 2. / ds)
    if speed.shape != times.shape or ax.shape != times.shape or omega.shape != times.shape:
        raise ValueError('v, acc and omega must match t')
    width = np.broadcast_to(data.get('width', 7 if venue == 'xingang' else 8), (n + 1,))
    if np.min(width) < 2.5:
        raise ValueError('Expected full track width in metres')
    tangent = np.roll(path[:-1], -1) - np.roll(path[:-1], 1)
    yaw = np.angle(np.r_[tangent, tangent[0]])
    off = (line[:, 1] - xy[:, 1]) * np.cos(yaw) - (line[:, 0] - xy[:, 0]) * np.sin(yaw)
    points = np.column_stack((lap, dist, xy, width, line, off, speed[best]))
    bends = []
    for row in data.get('bends', turns(k, ds)):
        if isinstance(row, dict):
            row = [row[key] for key in ('code', 'start', 'peak', 'name')]
        bends.append(list(row[:4]))
    if not bends or bends[0][1] != 0:
        bends.insert(0, ['S/F', 0, 0, '计时直道'])
    sectors = np.asarray(data.get('edge', np.linspace(0, n, 6)), dtype=int)
    if sectors[0] != 0 or sectors[-1] != n or (np.diff(sectors) <= 0).any():
        raise ValueError('Sector indices must start at 0 and end at N')
    track = {
        'id': venue, 'points': points.round(5).tolist(), 'bends': bends,
        'sectors': sectors.tolist(), 'curbs': data.get('curbs', curbs(k, lap, ds)),
    }
    # Timing remains valid through a spin. The interpolated position and
    # speed during that lap cannot be used to estimate the vehicle response.
    excluded = sorted(set(int(i) for i in data.get('excludedLaps', [])))
    included = [i for i in range(len(laps)) if i not in excluded]
    if best not in included or len(included) + len(excluded) != len(laps):
        raise ValueError('Excluded laps must be valid zero-based indices outside the reference lap')
    clean = speed[included], ax[included], ay[included]
    calibration = {
        'lapTimeS': laps.round(4).tolist(), 'medianLapS': round(float(np.median(laps)), 4),
        'bestLap': best + 1, 'bestLapS': round(float(laps[best]), 4),
        'all': stats(*clean), 'fastest': stats(speed[best], ax[best], ay[best]),
        'center': {'lengthM': round(float(dist[-1]), 3)},
        'line': {'lengthM': round(float(np.linalg.norm(np.diff(line, axis=0), axis=1).sum()), 3)},
        'suggested': tune(*clean, k, included.index(best)),
    }
    if excluded:
        calibration['excludedLaps'] = excluded
    return track, calibration


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('venue', choices=['xingang', 'shanghai'])
    p.add_argument('input', type=Path)
    p.add_argument('output', type=Path)
    args = p.parse_args()
    if args.input.suffix == '.npz':
        with np.load(args.input, allow_pickle=False) as source:
            data = {key: source[key] for key in ('t', 'xy', 'cross', 'omega', 'excludedLaps') if key in source}
    else:
        data = json.loads(args.input.read_text(encoding='utf-8'))
    track, cal = make_data(args.venue, data)
    args.output.mkdir(parents=True, exist_ok=True)
    for name, obj in [('track', track), ('calibration', cal)]:
        content = json.dumps(obj, ensure_ascii=False, allow_nan=False,
                             indent=2 if name == 'calibration' else None)
        (args.output / f'{name}.json').write_text(content + '\n', encoding='utf-8')
    print(f"{args.venue} {cal['center']['lengthM']} m, lap {cal['bestLap']} "
          f"{cal['bestLapS']} s, {len(track['bends']) - 1} turn groups, {cal['suggested']}")


if __name__ == '__main__':
    main()
