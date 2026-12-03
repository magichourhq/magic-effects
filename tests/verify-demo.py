#!/usr/bin/env python3
"""Independently decode UI benchmark downloads and make bounded visual receipts."""
import hashlib
import io
import json
import pathlib
import subprocess
from datetime import datetime, timezone
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / 'evidence/demo'
OUT.mkdir(exist_ok=True)
FONT = ImageFont.truetype(str(ROOT / 'public/fonts/DejaVuSans.ttf'), 17)

def run(args):
    return subprocess.check_output(args, stderr=subprocess.PIPE, timeout=180)

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def probe(path):
    return json.loads(run(['ffprobe', '-v', 'error', '-select_streams', 'v:0',
                          '-show_streams', '-show_format', '-of', 'json', str(path)]))

def decode(path):
    run(['ffmpeg', '-v', 'error', '-xerror', '-threads', '2', '-i', str(path),
         '-threads', '2', '-f', 'null', '-'])

def frame(path, *, number=None, seconds=None):
    args = ['ffmpeg', '-v', 'error', '-threads', '2']
    if seconds is not None:
        args += ['-ss', str(seconds)]
    args += ['-i', str(path)]
    if number is not None:
        args += ['-vf', 'select=eq(n\\,%d)' % number]
    args += ['-frames:v', '1', '-threads', '2', '-f', 'image2pipe', '-vcodec', 'png', 'pipe:1']
    return Image.open(io.BytesIO(run(args))).convert('RGB')

def sheet(tiles, destination, columns, thumb=(480, 270)):
    rows = (len(tiles) + columns - 1) // columns
    image = Image.new('RGB', (columns * thumb[0], rows * (thumb[1] + 34)), '#161a18')
    draw = ImageDraw.Draw(image)
    for index, (label, tile) in enumerate(tiles):
        x = index % columns * thumb[0]
        y = index // columns * (thumb[1] + 34)
        tile.thumbnail(thumb)
        image.paste(tile, (x + (thumb[0] - tile.width) // 2, y + 34))
        draw.text((x + 10, y + 8), label, font=FONT, fill='#e9eee8')
    image.save(destination, optimize=True)

benchmark = json.loads((ROOT / 'evidence/benchmark.json').read_text())
assert benchmark['status'] == 'passed' and benchmark['exportedVideos'] == 18
report = {'startedAt': datetime.now(timezone.utc).isoformat(), 'status': 'awaiting-visual-inspection',
          'method': 'Complete FFmpeg decoding with error exit checks; frame75 contact sheets for all18 UI exports; evenly spaced visual samples of the continuous actual UI recording and reference comparison. This is not a claim of human-watched full playback.',
          'benchmarkSHA256': digest(ROOT / 'evidence/benchmark.json'), 'exports': [], 'videos': [], 'contactSheets': []}
for effect in ['title', 'lower-third', 'logo-reveal']:
    tiles = []
    for suffix in ['original'] + ['variant-%d' % number for number in range(1, 6)]:
        path = ROOT / ('evidence/variants/%s-%s.mp4' % (effect, suffix))
        data = probe(path)
        stream = data['streams'][0]
        assert (stream['width'], stream['height'], stream['r_frame_rate'], int(stream['nb_frames'])) == (1920, 1080, '30/1', 150)
        assert abs(float(data['format']['duration']) - 5) < .001
        decode(path)
        report['exports'].append({'path': str(path.relative_to(ROOT)), 'sha256': digest(path), 'frames': 150, 'completeDecode': True})
        tiles.append((effect + ' / ' + suffix, frame(path, number=75)))
    destination = OUT / (effect + '-six-versions.png')
    sheet(tiles, destination, 2)
    report['contactSheets'].append(str(destination.relative_to(ROOT)))
for name, fractions, columns in [
        ('continuous-ui-benchmark.webm', [.04, .16, .28, .40, .52, .64, .76, .88, .97], 3),
        ('reference-vs-magic-effects.mp4', [1/6, .5, 5/6], 1)]:
    path = OUT / name
    data = probe(path)
    duration = float(data['format']['duration'])
    decode(path)
    tiles = [('%.2fs / %.2fs' % (duration * fraction, duration), frame(path, seconds=duration * fraction)) for fraction in fractions]
    destination = OUT / (path.stem + '-samples.png')
    sheet(tiles, destination, columns, (640, 400) if columns == 3 else (1280, 386))
    report['contactSheets'].append(str(destination.relative_to(ROOT)))
    report['videos'].append({'path': str(path.relative_to(ROOT)), 'sha256': digest(path), 'seconds': duration,
                             'completeDecode': True, 'sampleSeconds': [round(duration * fraction, 3) for fraction in fractions]})
report['decodedAt'] = datetime.now(timezone.utc).isoformat()
# These offsets are within the long original-authoring windows. Video capture
# begins near session startup, not at an instrumented action boundary, so they
# are approximate session references rather than frame-accurate action timings.
path = OUT / 'continuous-ui-benchmark.webm'
authoring_times = []
for effect in benchmark['classes']:
    trial = effect['original']
    for fraction in [.4, .8]:
        authoring_times.append((effect['id'], (trial['sessionOffsetMillis'] + trial['editMillis'] * fraction) / 1000))
destination = OUT / 'continuous-ui-authoring-samples.png'
sheet([(name + ' / ~%.2fs' % seconds, frame(path, seconds=seconds)) for name, seconds in authoring_times], destination, 2, (800, 500))
report['contactSheets'].append(str(destination.relative_to(ROOT)))
report['authoringSamples'] = {'method': 'Approximate session offsets inside each original authoring window; video capture start was not separately instrumented.',
                             'samples': [{'effect': name, 'seconds': seconds} for name, seconds in authoring_times]}
(OUT / 'playback-verification.json').write_text(json.dumps(report, indent=2) + '\n')
print(json.dumps({'status': report['status'], 'exports': len(report['exports']), 'videos': len(report['videos']), 'sheets': report['contactSheets']}))
