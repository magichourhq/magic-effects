#!/usr/bin/env python3
"""Reproduce the three original Magic Effects reference animations.

Run: python3 render_references.py
Requires Python 3, Pillow, and ffmpeg on PATH. No network access is used.
All frames stream directly to FFmpeg; no disposable image sequence is written.
Original artwork/code: CC0-1.0. Fonts retain the license in fonts/.
"""
import hashlib
import json
import math
from pathlib import Path
import subprocess
import sys
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
WIDTH, HEIGHT, FPS, DURATION = 1920, 1080, 30, 5
BG = (24, 25, 29)
PANEL = (35, 36, 41)
WHITE = (247, 244, 235)
MUTED = (166, 167, 173)
YELLOW = (247, 218, 60)


def font(size, bold=False):
    return ImageFont.truetype(str(ROOT / 'fonts' / ('DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf')), size)


def clamp(x):
    return max(0, min(1, x))


def ease(x):
    x = clamp(x)
    return 1 - (1 - x) ** 3


def opacity(t):
    return clamp((DURATION - t) / .55) if t > DURATION - .55 else 1


def mix(a, b, f):
    return tuple(round(a[i] + (b[i] - a[i]) * f) for i in range(3))


def text(im, xy, value, size, color=WHITE, bold=False, alpha=1):
    d = ImageDraw.Draw(im)
    d.text((round(xy[0]), round(xy[1])), value, font=font(size, bold), fill=mix(BG, color, alpha), stroke_width=0)


def centered(im, y, value, size, color=WHITE, bold=False, alpha=1):
    f = font(size, bold)
    width = ImageDraw.Draw(im).textlength(value, font=f)
    text(im, ((WIDTH - width) / 2, y), value, size, color, bold, alpha)


def mark(im, cx, cy, size, progress=1, angle=0):
    """Original geometric mark: two offset arrow forms, no third-party logo."""
    if progress <= 0:
        return
    layer = Image.new('RGBA', (size * 3, size * 3), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    c, s = size * 1.5, size * .5 * progress
    color = (*YELLOW, 255)
    d.polygon([(c-s,c), (c,c-s), (c+s*.28,c-s*.72), (c-s*.44,c), (c+s*.28,c+s*.72), (c,c+s)], fill=color)
    d.polygon([(c+s*.15,c-s*.60), (c+s*.75,c-s*.60), (c+s*.75,c+s*.60), (c+s*.15,c+s*.60), (c+s*.52,c),], fill=color)
    if angle:
        layer = layer.rotate(angle, resample=Image.Resampling.BICUBIC)
    im.paste(layer, (round(cx-size*1.5), round(cy-size*1.5)), layer)


def title(t, cfg):
    im = Image.new('RGB', (WIDTH, HEIGHT), BG)
    d = ImageDraw.Draw(im)
    intro = ease(t / .75)
    line = ease((t-.1) / .8)
    d.rectangle((190, 250, 190+round(110*line), 261), fill=YELLOW)
    text(im, (190, 183+28*(1-intro)), cfg['eyebrow'], 26, MUTED, alpha=intro)
    p1 = ease((t-.2)/.75)
    p2 = ease((t-.38)/.9)
    text(im, (180, 304+95*(1-p1)), cfg['line_1'], 150, WHITE, True, p1)
    text(im, (177, 465+110*(1-p2)), cfg['line_2'], 210, WHITE, True, p2)
    p3 = ease((t-.65)/.75)
    text(im, (190, 753+24*(1-p3)), cfg['footer'], 29, MUTED, alpha=p3)
    p4 = ease((t-.35)/1.0)
    bx = 1425+190*(1-p4)
    by = 291
    d.rectangle((round(bx), by, round(bx+255*p4), 736), fill=mix(BG,YELLOW,p4))
    # Two original cutout arrows create a directional counterpoint to the type.
    for y in (380, 555):
        d.polygon([(round(bx+58),y), (round(bx+115),y), (round(bx+191),y+78), (round(bx+115),y+156), (round(bx+58),y+156), (round(bx+133),y+78)], fill=BG)
    return im


def lower_third(t, cfg):
    im = Image.new('RGB', (WIDTH, HEIGHT), BG)
    d = ImageDraw.Draw(im)
    intro = ease((t-.1)/.85)
    text(im, (180, 135+25*(1-intro)), cfg['eyebrow'], 26, MUTED, alpha=intro)
    # Composition guide motif is part of the reference design, not editor UI.
    d.line((180,235,1740,235), fill=(49,50,55), width=2)
    d.ellipse((1510,350,1690,530), outline=(49,50,55), width=3)
    d.line((1550,440,1650,440),fill=(49,50,55),width=3)
    d.line((1600,390,1600,490),fill=(49,50,55),width=3)
    p = ease((t-.35)/.85)
    x = round(180 - 210*(1-p))
    y = round(731+35*(1-p))
    d.rectangle((x,y,x+1120,y+192), fill=mix(BG,PANEL,p))
    d.rectangle((x,y,x+round(1120*p),y+7), fill=mix(BG,YELLOW,p))
    mark(im,x+105,y+101,135,p,-22*(1-p))
    pn = ease((t-.60)/.75)
    pr = ease((t-.79)/.75)
    text(im,(x+211+35*(1-pn),y+27),cfg['name'],64,WHITE,True,pn)
    text(im,(x+214+35*(1-pr),y+111),cfg['role'],33,MUTED,False,pr)
    return im


def logo_reveal(t, cfg):
    im = Image.new('RGB',(WIDTH,HEIGHT),BG)
    d = ImageDraw.Draw(im)
    ring = ease(t/1.1)
    if 0 < ring < 1:
        r = 75+200*ring
        d.ellipse((960-r,420-r,960+r,420+r),outline=mix(BG,YELLOW,1-ring),width=max(1,round(9*(1-ring))))
    p = ease((t-.2)/1.05)
    mark(im,960,405,300,p,-75*(1-p))
    p2 = ease((t-.9)/.85)
    centered(im,615+45*(1-p2),cfg['wordmark'],88,WHITE,True,p2)
    p3 = ease((t-1.15)/.8)
    centered(im,751+24*(1-p3),cfg['tagline'],25,MUTED,False,p3)
    width = round(80*ease((t-.75)/.8))
    d.rectangle((960-width,561,960+width,567),fill=mix(BG,YELLOW,p2))
    return im


RENDERERS = {'kinetic-title':title, 'lower-third':lower_third, 'logo-reveal':logo_reveal}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    configs = sorted(ROOT.glob('*.reference.json'))
    results=[]
    for path in configs:
        cfg=json.loads(path.read_text())
        output=ROOT/(cfg['id']+'.mp4')
        cmd=['ffmpeg','-y','-hide_banner','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{WIDTH}x{HEIGHT}','-r',str(FPS),'-i','-','-an','-c:v','libx264','-threads','2','-preset','fast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(output)]
        proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
        render=RENDERERS[cfg['id']]
        for i in range(FPS*DURATION):
            t=i/FPS
            im=render(t,cfg)
            fade=opacity(t)
            if fade<1:
                im=Image.blend(Image.new('RGB',(WIDTH,HEIGHT),BG),im,fade)
            if i==60:
                im.save(ROOT/(cfg['id']+'.poster.png'))
            proc.stdin.write(im.tobytes())
        proc.stdin.close()
        if proc.wait()!=0:
            raise RuntimeError('FFmpeg failed for '+cfg['id'])
        receipt=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height,r_frame_rate,codec_name,pix_fmt,nb_frames:format=duration','-of','json',str(output)]))
        results.append({'id':cfg['id'],'design_source':path.name,'source_sha256':sha(path),'export':output.name,'export_sha256':sha(output),'poster':cfg['id']+'.poster.png','poster_sha256':sha(ROOT/(cfg['id']+'.poster.png')),'probe':receipt})
        print(cfg['id']+' rendered and pinned',flush=True)
    tracked=['render_references.py','README.md','fonts/DEJAVU-LICENSE.txt','fonts/DejaVuSans.ttf','fonts/DejaVuSans-Bold.ttf']
    manifest={'schema':'magic-effects.references/v1','status':'pinned original reference animations before app build clock','rights':{'original_artwork':'CC0-1.0','renderer_source':'CC0-1.0','fonts':'Bitstream Vera license with DejaVu public-domain additions; see fonts/DEJAVU-LICENSE.txt','third_party_artwork':False,'audio':False},'export_spec':{'width':WIDTH,'height':HEIGHT,'fps':FPS,'duration_seconds':DURATION,'frames':FPS*DURATION,'preview_codec':'H.264','preview_pixel_format':'yuv420p','preview_container':'MP4','color':'sRGB artwork encoded by FFmpeg defaults','audio':False,'safe_margins_px':{'left':180,'right':180,'top':108,'bottom':108},'alpha_delivery_target':'Optional PNG RGBA sequence or supported alpha-capable video, verified separately from these opaque reference previews.'},'references':results,'reproduction_files':[{'path':p,'sha256':sha(ROOT/p)} for p in tracked],'environment':{'python':sys.version.split()[0],'pillow':__import__('PIL').__version__,'ffmpeg':subprocess.check_output(['ffmpeg','-version'],text=True).splitlines()[0]}}
    (ROOT/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')


if __name__=='__main__':
    main()
