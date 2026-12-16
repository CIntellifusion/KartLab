"""Create a timestamp-preserving review clip and a standalone best lap.
Pass a private source video as argument 2. The source is read-only.
"""
import argparse
from pathlib import Path
import json
import subprocess
import math

p = argparse.ArgumentParser()
p.add_argument('id', choices=['xingang','shanghai'])
p.add_argument('source', type=Path)
p.add_argument('--timings', type=Path)
p.add_argument('--only-best', action='store_true')
args = p.parse_args()
root = Path(__file__).resolve().parents[1]
data = json.loads((args.timings or root/'src'/ 'tracks'/args.id/'d.json').read_text())
k = data['best']
start,end = data['cross'][k:k+2]
catalog = json.loads((root/'src/tracks/config.json').read_text())
out = root/'docs'/next(t['folder'] for t in catalog if t['id'] == args.id)

def make(file, offset, duration, vf, af, rate, fps):
    assert args.source.resolve() != (out/file).resolve()
    cmd = ['ffmpeg','-v','error','-nostdin','-y','-ss',str(offset),'-hwaccel','videotoolbox','-i',str(args.source),
            '-t',str(duration),'-map','0:v:0','-map','0:a:0','-map_metadata','-1','-map_chapters','-1',
            '-vf',vf,'-af',af,'-c:v','libx264','-g',str(fps),'-sc_threshold','0','-threads','5',
            '-preset','veryfast','-b:v',rate,'-pix_fmt','yuv420p','-c:a','aac','-b:a','96k',
            '-bsf:v','filter_units=remove_types=6','-movflags','+faststart',str(out/file)]
    result=subprocess.run(cmd)
    if result.returncode:
        start_index=cmd.index('-hwaccel')
        del cmd[start_index:start_index+2]
        subprocess.run(cmd,check=True)

if not args.only_best:
    initial = data['cross'][0]
    final = data['cross'][-1]
    start_frame=math.floor(initial*12)
    make('onboard.mp4',0,math.ceil(final*12)/12,
         f'fps=12,trim=start_frame={start_frame},setpts=PTS-STARTPTS,scale=854:480:flags=bicubic,tpad=start={start_frame}',
         f'atrim=end={final},afade=t=in:st={initial}:d=0.08,afade=t=out:st={final-.1}:d=0.08',
         '940k',12)
make('fastest-lap.mp4',start,end-start,'fps=30,scale=1280:-2',
     f'afade=t=in:st=0:d=0.08,afade=t=out:st={end-start-.11}:d=0.1','3200k',30)
