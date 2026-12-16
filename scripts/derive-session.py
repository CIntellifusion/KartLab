"""Convert aligned on-board samples into a replay, segment timing and exports.

Run in a NumPy/SciPy environment. The timing trace contains original video seconds,
not times in an edited highlights clip. Coordinates are metres in the XZ plane.
"""
import argparse
import csv
import json
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d as smooth
from scipy.signal import find_peaks

ROOT = Path(__file__).resolve().parents[1]
CATALOG = json.loads((ROOT / 'src/tracks/config.json').read_text())
parser = argparse.ArgumentParser()
parser.add_argument('id', choices=['shanghai', 'xingang'])
parser.add_argument('trace', type=Path)
args = parser.parse_args()
config = next(c for c in CATALOG if c['id'] == args.id)
src = ROOT / 'src/tracks' / args.id
out = ROOT / 'docs' / config['folder'] / 'data'
out.mkdir(parents=True, exist_ok=True)
trace = np.load(args.trace)
cross, xy, t = (trace[k].astype(float) for k in ('cross', 'xy', 't'))
n = len(xy) - 1
dur = np.diff(cross)
assert t.shape == (len(dur), n+1) and len(dur) >= 2
assert np.isfinite(xy).all() and np.allclose(xy[0], xy[-1], atol=.05)
assert np.isfinite(t).all() and np.all(np.diff(t) > 0)
assert np.allclose(t[:, 0], cross[:-1], atol=.02) and np.allclose(t[:, -1], cross[1:], atol=.02)
xy[-1] = xy[0]
t[:, 0], t[:, -1] = cross[:-1], cross[1:]
d = np.r_[0, np.linalg.norm(np.diff(xy, axis=0), axis=1).cumsum()]
length, best = d[-1], int(dur.argmin())
u = t[best]-t[best,0]
assert np.all(np.diff(d) > 0) and np.all(np.diff(t) > 0)
step = length/n
# Signed change in course over smoothed distance, right turns are positive.
q = xy[:-1,0]+1j*xy[:-1,1]
heading = np.angle(np.roll(q,-1) - np.roll(q,1))
kappa = np.angle(np.exp(1j*(heading-np.roll(heading,1))))/step
curvature = smooth(kappa, 3.1/step, mode='wrap')
magnitude = np.abs(curvature)
points, _ = find_peaks(magnitude, distance=round(13/step), prominence=.013, height=.023)
# Merge adjacent parts of a broad corner unless there is a distinct straight.
peaks = []
for p in points:
    if min(d[p], length-d[p]) < 6: continue
    if peaks:
        a = peaks[-1]
        if curvature[a]*curvature[p] > 0 and (d[p]-d[a]<26 or np.min(magnitude[a:p])>.016):
            if magnitude[p] > magnitude[a]: peaks[-1] = int(p)
            continue
    peaks.append(int(p))
# Optional verified bend anchors take precedence over peak extraction.
if config.get('peaks'): peaks = config['peaks']
assert len(peaks) >= 5
bends = [dict(code='S/F', start=0, peak=0, name='计时线', note=config['timing'])]
for j,p in enumerate(peaks):
    prev = peaks[j-1] if j else 0
    after = peaks[j+1] if j+1<len(peaks) else n
    start = max(prev+1, (p+prev)//2, p-round(23/step))
    section = curvature[(prev+p)//2:(p+after)//2]
    sweep = np.degrees(np.sum(np.maximum(0,section*np.sign(curvature[p])))*step)
    turn = '右' if curvature[p]>0 else '左'
    shape = '回头弯' if sweep>135 else '弯' if sweep>62 else '缓弯'
    name = config.get('corners',{}).get(str(j+1),turn+shape)
    bends.append(dict(code=f'T{j+1}',start=start,peak=p,name=name))
# Five common boundaries near the approach to bends, same positions for every lap.
anchors = [b['start'] for b in bends[1:]]
edge = [0]
for i in range(1,5):
    near = min(anchors,key=lambda ix:abs(ix-i*n/5))
    edge.append(int(near if abs(near-i*n/5) < .06*n else round(i*n/5)))
edge.append(n)
sectors = np.diff(t[:,edge],axis=1)
names = []
for a,b in zip(edge,edge[1:]):
    seq = [c['code'] for c in bends[1:] if a<=c['peak']<b]
    names.append('–'.join([seq[0],seq[-1]]) if len(seq)>1 else (seq or ['计时直道'])[0])
# A local distance/time ratio is much less sensitive to alignment noise than
# the inverse numerical derivative of the timestamp sequence.
velocity = np.array([smooth(np.gradient(d),.50*n/sec)/smooth(np.gradient(tt),.50*n/sec)
                     for sec,tt in zip(dur,t)])
if 'v_kmh' in trace: velocity = trace['v_kmh']/3.6
if 'omega' in trace:
    omega = trace['omega']
else:
    omega = np.rad2deg(velocity*np.r_[curvature,curvature[0]])
assert omega.shape == velocity.shape == t.shape
acc = np.array([smooth(np.gradient(v,tt),.32*n/sec) for v,tt,sec in zip(velocity,t,dur)])
state = np.where(acc>.5,0,np.where(acc<-.5,2,1))
if 'confidence' in trace:
    state[trace['confidence'] < .33] = 3
event = config['event']
state[(t>=event['start']) & (t<=event['end'])] = 3
assert np.isfinite(velocity).all() and np.isfinite(omega).all() and np.isfinite(acc).all()
speed = velocity*3.6
def numbers(row):
    return [round(float(x),4) if np.isfinite(x) else '' for x in row]

def export(i, j):
    if state[i,j]==3:
        return [None,None,None]
    return numbers([speed[i,j],acc[i,j],omega[i,j]])

def write_csv(file, columns, rows):
    with (out/file).open('w',encoding='utf-8-sig',newline='') as stream:
        writer = csv.writer(stream,lineterminator='\n')
        writer.writerow(columns.split())
        writer.writerows(rows)
write_csv('laps.csv', 'lap video_in_s video_out_s lap_s gap_s S1_s S2_s S3_s S4_s S5_s avg_est_kmh peak_est_kmh',
          [[i+1,*numbers([cross[i],cross[i+1],sec,sec-dur[best],*sectors[i]]),
            *([None,None] if i in config.get('excludedLaps',[]) else numbers([np.trapezoid(speed[i],t[i])/sec,speed[i].max()]))] for i,sec in enumerate(dur)])
write_csv('telemetry.csv','lap video_s lap_s center_m speed_est_kmh longitudinal_est_mps2 yaw_est_degps_right_positive x_est_m z_est_m trend_reliable',
          ([i+1,*numbers([sec,sec-cross[i],d[j]]),*export(i,j),*numbers(xy[j]),int(state[i,j]!=3)] for i,row in enumerate(t) for j,sec in enumerate(row)))
write_csv('model.csv','best_lap_s center_m x_m z_m width_assumed_m best_speed_est_kmh',
          np.c_[u,d,xy,np.full(n+1,config['width']),speed[best]].round(4))
write_csv('corners.csv','turn name lap video_s entry_s apex_est_s exit_s interval_s min_est_kmh exit_est_kmh',
          ([c['code'],c['name'],i+1,*np.round([row[c['peak']],row[a]-row[0],row[c['peak']]-row[0],row[b]-row[0],row[b]-row[a]],3),
            *([None,None] if np.any(state[i,a:b+1]==3) else numbers([speed[i,a:b+1].min(),speed[i,b]]))]
           for c,nxt in zip(bends[1:],bends[2:]+[{'start':n}]) for a,b in [(c['start'],nxt['start'])] for i,row in enumerate(t)))
data = dict(id=args.id, best=best, excludedLaps=config.get("excludedLaps",[]), width=config['width'], bends=bends, names=names, edge=edge,
            cross=cross.round(5), t=t.round(5), v=speed.round(2), acc=acc.round(3),
            omega=omega.round(2),state=state,s=sectors.round(4),d=d.round(3),u=u.round(5),
            ctr=xy.round(4),line=xy.round(4))
(src/'d.json').write_text(json.dumps(data,default=lambda a:a.tolist(),ensure_ascii=False,separators=(',',':'),allow_nan=False))
print(args.id,'distance',round(length,1),'width',config['width'],'best',best+1,'sectors',edge)
print('laps',dur.round(2),'speed percentiles',np.percentile(speed,[0,10,50,90,100]).round(1))
print('bends',[(b['name'],b['peak'],round(t[best,b['peak']],1)) for b in bends])
print('splits\n',sectors.round(2))
