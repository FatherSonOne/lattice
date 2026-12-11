"""Make the web copies for Lattice from the original album.

Run where the originals live. It reads story.json and archive.json from the repo and the
inventory written by story-core, and writes only to the output folder (never beside the
originals). Every copy is re-encoded, which drops EXIF, GPS and other metadata.

  python3 editorial/build_media.py --album <QNTM-Lattice> --inventory <inventory.json> --out <_story-core/qntm-lattice/web>

It skips files that already exist, so it can be re-run after an interruption.
"""
import argparse, json, os, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ap = argparse.ArgumentParser()
ap.add_argument('--album', required=True); ap.add_argument('--inventory', required=True); ap.add_argument('--out', required=True)
ap.add_argument('--jobs', type=int, default=3)
ap.add_argument('--refilm', action='store_true', help='re-encode the journey films even if they exist')
ap.add_argument('--seconds', type=float, default=0, help='stop starting new files after this many seconds (re-run to continue)')
a = ap.parse_args()
ALBUM, OUT = Path(a.album), Path(a.out)
if OUT.resolve().is_relative_to(ALBUM.resolve()): sys.exit('Refusing to write inside the album folder')
inv = {f['id']: f for f in json.load(open(a.inventory))['files']}
story = json.load(open(ROOT / 'story.json')); archive = json.load(open(ROOT / 'archive.json'))
# Scratch work happens in a local temp folder; finished files are copied into OUT, so nothing
# ever needs deleting inside the shared folders.
TMP = Path(tempfile.mkdtemp(prefix='lattice-media-'))
def ready(path): return path.exists() and path.stat().st_size > 0
def place(tmp, path): shutil.copyfile(tmp, path); tmp.unlink()
(OUT / 'media').mkdir(parents=True, exist_ok=True); (OUT / 'archive-media').mkdir(parents=True, exist_ok=True)

def webp(img, path, edge, quality, budget=None):
    if ready(path): return
    im = img.copy(); im.thumbnail((edge, edge), Image.LANCZOS)
    q, tmp = quality, TMP / path.name
    while True:
        im.save(tmp, 'WEBP', quality=q, method=6)           # no exif/icc passed: metadata stripped
        if not budget or tmp.stat().st_size <= budget or q <= 66: break
        q -= 4
    place(tmp, path)

def still(src, base, edge, q, budget, sm=True):
    if ready(base.with_suffix('.webp')) and (not sm or ready(base.parent / (base.name + '-sm.webp'))): return
    img = Image.open(src).convert('RGB')
    webp(img, base.with_suffix('.webp'), edge, q, budget)
    if sm: webp(img, base.parent / (base.name + '-sm.webp'), 480, 76)

def film(src, base, width, crf, gop, poster_edge, dur, force=False):
    mp4 = base.with_suffix('.mp4')
    if force or not ready(mp4):
        part = TMP / (base.name + '.mp4')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(src), '-an', '-map_metadata', '-1', '-c:v', 'libx264', '-preset', 'medium',
                        '-crf', str(crf), '-maxrate', '3200k', '-bufsize', '6400k', '-g', str(gop), '-keyint_min', str(gop), '-sc_threshold', '0', '-pix_fmt', 'yuv420p',
                        '-vf', f"scale='min({width},iw)':-2", '-movflags', '+faststart', str(part)], check=True)
        place(part, mp4)
    poster = base.parent / (base.name + '-poster.webp')
    if not ready(poster) or not ready(base.parent / (base.name + '-sm.webp')):
        tmp = TMP / (base.name + '-grab.png')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{dur * .7:.3f}', '-i', str(src), '-frames:v', '1', str(tmp)], check=True)
        img = Image.open(tmp).convert('RGB'); tmp.unlink()
        webp(img, poster, poster_edge, 84)
        webp(img, base.parent / (base.name + '-sm.webp'), 480, 76)

jobs = []
for s in story['scenes']:
    f = inv[s['plate']]; src = ALBUM / f['source']; base = OUT / 'media' / s['plate']
    if s['media']['kind'] == 'film': jobs.append((src.name, lambda src=src, base=base, d=f['duration']: film(src, base, 1280, 26, 12, 1600, d, a.refilm)))
    else: jobs.append((src.name, lambda src=src, base=base: still(src, base, 2400, 86, 400_000)))
for it in archive['items']:
    if 'scene' in it: continue
    f = inv[it['id']]; src = ALBUM / f['source']; base = OUT / 'archive-media' / it['id']
    if it['kind'] == 'film': jobs.append((src.name, lambda src=src, base=base, d=f['duration']: film(src, base, 640, 28, 24, 960, d)))
    else: jobs.append((src.name, lambda src=src, base=base: still(src, base, 1600, 80, 260_000)))

import time
began = time.time()
failures = []
def run(job):
    name, fn = job
    if a.seconds and time.time() - began > a.seconds: return False
    try: fn()
    except Exception as e: failures.append(name + ': ' + repr(e)[:160]); return False
    return True
with ThreadPoolExecutor(a.jobs) as pool:
    done = sum(pool.map(run, jobs))
print(f'{done}/{len(jobs)} jobs ran this pass', flush=True)
for f in failures: print('FAILED', f)

report = {p.relative_to(OUT).as_posix(): p.stat().st_size for p in sorted(OUT.rglob('*')) if p.is_file() and '.part' not in p.name and '.tmp' not in p.name}
json.dump(report, open(OUT / 'sizes.json', 'w'), indent=0)
big = {k: v for k, v in report.items() if v > 50_000_000}
print(f'{len(report)} files, {sum(report.values())/1e6:.1f} MB; over 50 MB: {big or "none"}')
