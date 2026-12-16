"""Create a portable offline copy of the configured sessions without the raw camera files."""

import hashlib
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'docs'
NAME = json.loads((ROOT / 'src/brand.json').read_text())['name']
OUT = ROOT / 'dist' / (NAME.replace(' ', '-') + '.zip')
OUT.parent.mkdir(exist_ok=True)
mandatory = [
    'index.html', 'import/index.html', 'analyst/index.html', 'analyst/drive.html',
    'analyst/onboard.mp4', 'analyst/fastest-lap.mp4',
    'analyst/data/three-LICENSE.txt', 'analyst/data/sources.txt',
]
tracks = json.loads((ROOT/'src/tracks/config.json').read_text())
folders = {track['folder'] for track in tracks} | {'assets', 'import'}
for track in tracks:
    folder = track['folder']
    required = ['index.html','drive.html','onboard.mp4','fastest-lap.mp4','lines.jpg',
                'data/laps.csv','data/telemetry.csv','data/model.csv','data/calibration.json',
                'data/finish-frames.jpg','track-'+track['code']+'.glb']
    mandatory.extend(folder+'/'+file for file in required)
for name in mandatory:
    if not (SITE / name).is_file():
        raise FileNotFoundError(name)

with ZipFile(OUT, 'w') as bundle:
    for file in sorted(SITE.rglob('*')):
        # Leave compatibility redirects and branch previews on Pages.
        if file.parent != SITE and file.relative_to(SITE).parts[0] not in folders:
            continue
        if file.is_symlink():
            raise ValueError(f'Unexpected symlink {file}')
        if not file.is_file() or any(p.startswith('.') for p in file.relative_to(SITE).parts):
            continue
        binary = file.suffix in {'.mp4', '.jpg', '.png', '.zip'}
        bundle.write(file, Path(NAME) / file.relative_to(SITE),
                     compress_type=ZIP_STORED if binary else ZIP_DEFLATED)

with ZipFile(OUT) as bundle:
    bad = bundle.testzip()
    if bad:
        raise ValueError(f'Corrupt file in archive: {bad}')
checksum = hashlib.sha256(OUT.read_bytes()).hexdigest()
OUT.with_suffix('.zip.sha256').write_text(f'{checksum}  {OUT.name}\n')
print(f'{OUT.name}  {OUT.stat().st_size:,} bytes  SHA256 {checksum}')
