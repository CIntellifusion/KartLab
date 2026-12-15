"""Create a portable offline copy of the public site without any local sources."""

import hashlib
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'docs'
OUT = ROOT / 'dist' / 'KartLab-Shenzhen.zip'
OUT.parent.mkdir(exist_ok=True)
mandatory = [
    'index.html', 'analyst/index.html', 'analyst/drive.html',
    'analyst/onboard.mp4', 'analyst/fastest-lap.mp4',
    'analyst/data/three-LICENSE.txt', 'analyst/data/sources.txt',
]
for name in mandatory:
    if not (SITE / name).is_file():
        raise FileNotFoundError(name)

with ZipFile(OUT, 'w') as bundle:
    for file in sorted(SITE.rglob('*')):
        if file.is_symlink():
            raise ValueError(f'Unexpected symlink {file}')
        if not file.is_file() or any(p.startswith('.') for p in file.relative_to(SITE).parts):
            continue
        binary = file.suffix in {'.mp4', '.jpg', '.png', '.zip'}
        bundle.write(file, Path('KartLab') / file.relative_to(SITE),
                     compress_type=ZIP_STORED if binary else ZIP_DEFLATED)

with ZipFile(OUT) as bundle:
    bad = bundle.testzip()
    if bad:
        raise ValueError(f'Corrupt file in archive: {bad}')
checksum = hashlib.sha256(OUT.read_bytes()).hexdigest()
OUT.with_suffix('.zip.sha256').write_text(f'{checksum}  {OUT.name}\n')
print(f'{OUT.name}  {OUT.stat().st_size:,} bytes  SHA256 {checksum}')
