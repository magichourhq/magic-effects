#!/usr/bin/env python3
"""Reproduce the original CC0 sample template data and transparent logos.

Uses Python + Pillow and the task's pinned reference source. This development
helper is not needed by the app at runtime. No network or external art.
"""
from pathlib import Path
import base64
import importlib.util
import json
import shutil
from PIL import Image, ImageDraw

ROOT=Path(__file__).resolve().parents[2]
HERE=Path(__file__).resolve().parent
ASSETS=ROOT/'public/assets'
REFS=ROOT/'references'
ASSETS.mkdir(parents=True,exist_ok=True)
spec=importlib.util.spec_from_file_location('references',REFS/'render_references.py')
ref=importlib.util.module_from_spec(spec)
spec.loader.exec_module(ref)

mark=Image.new('RGBA',(512,512),(0,0,0,0))
ref.mark(mark,256,256,460)
mark.save(ASSETS/'logo-original-mark.png')
arrows=Image.new('RGBA',(320,512),(0,0,0,0))
d=ImageDraw.Draw(arrows)
for y in (28,270):
    d.polygon([(38,y),(113,y),(251,y+108),(113,y+216),(38,y+216),(176,y+108)],fill=(24,25,28,255))
arrows.save(ASSETS/'logo-title-arrows.png')


def asset(filename):
    return 'data:image/png;base64,'+base64.b64encode((ASSETS/filename).read_bytes()).decode('ascii')


def k(frame,x,y,scale=100,rotation=0,opacity=100,easing='ease-out'):
    return dict(frame=frame,x=x,y=y,scale=scale,rotation=rotation,opacity=opacity,easing=easing)


def motion(x,y,start=0,settle=28,dx=0,dy=.06,rotation=0,scale=100):
    a=[k(0,x+dx,y+dy,scale,rotation,0)]
    if start:
        a.append(k(start,x+dx,y+dy,scale,rotation,0))
    a += [k(settle,x,y),k(126,x,y,easing='ease-in'),k(149,x,y-.025,opacity=0,easing='linear')]
    return a


def base(id,name,type,x,y,w,h,slot=None,**kwargs):
    return dict(id=id,name=name,type=type,visible=True,locked=False,slot=slot,x=x,y=y,w=w,h=h,keyframes=motion(x,y),**kwargs)


def text(id,name,value,x,y,w,h,size,weight=400,color='#f7f4eb',align='left',lines=1,slot=None,**kwargs):
    return base(id,name,'text',x,y,w,h,slot,text=value,font='MFX Sans',fontSize=size,fontWeight=weight,color=color,align=align,maxLines=lines,**kwargs)


def shape(id,name,x,y,w,h,color,kind='rect',**kwargs):
    return base(id,name,'shape',x,y,w,h,shape=kind,color=color,**kwargs)


def image(id,name,x,y,w,h,filename,naturalWidth,naturalHeight,slot='Logo'):
    return base(id,name,'image',x,y,w,h,slot,asset=asset(filename),naturalWidth=naturalWidth,naturalHeight=naturalHeight)


def project(id,name,description,layers):
    # Lottie and the authoring layer list are topmost first. Design construction
    # above is bottom-to-top for clarity, so reverse only at serialization.
    return {'schema':'magic-effects/1','name':name,'description':description,'author':'Magic Effects by Magic Hour','license':'CC0-1.0','width':1920,'height':1080,'fps':30,'duration':5,'background':'#18191c','referenceId':id,'layers':list(reversed(layers))}


title=[
    shape('title-accent-rule','Accent rule',.1279,.2366,.0573,.0111,'#f7da3c'),
    text('title-eyebrow','Eyebrow','A LITTLE TYPE. A LOT OF ENERGY.',.099,.184,.65,.06,26,color='#a6a7ad'),
    shape('title-logo-panel','Logo panel',.809,.4759,.1328,.4120,'#f7da3c'),
    image('title-logo','Graphic or logo',.809,.4759,.121,.352,'logo-title-arrows.png',320,512),
    text('title-headline','Headline','MAKE IT\nMOVE',.094,.465,.60,.40,184,700,lines=3,slot='Headline'),
    text('title-subheading','Subheading','MAKE EVERY FRAME YOURS',.099,.714,.60,.075,29,color='#a6a7ad',lines=2,slot='Subheading')
]
title[0]['keyframes']=motion(.1279,.2366,start=3,settle=25,scale=1,dy=0)
title[1]['keyframes']=motion(.099,.184,start=0,settle=23,dy=.025)
title[2]['keyframes']=motion(.809,.4759,start=7,settle=31,dx=.12,dy=0)
title[3]['keyframes']=motion(.809,.4759,start=9,settle=33,dx=.12,dy=0)
title[4]['keyframes']=motion(.094,.465,start=6,settle=32,dy=.09)
title[5]['keyframes']=motion(.099,.714,start=19,settle=43,dy=.025)

lower=[
    shape('lower-top-line','Composition rule',.50,.218,.8125,.0018,'#313237'),
    text('lower-eyebrow','Eyebrow','A NAME. A ROLE. A STRONG FIRST IMPRESSION.',.09375,.139,.82,.07,26,color='#a6a7ad'),
    shape('lower-panel','Lower third panel',.3854,.7657,.5833,.1778,'#232429'),
    shape('lower-rule','Accent rule',.3854,.6801,.5833,.0065,'#f7da3c'),
    image('lower-logo','Logo',.1484,.7704,.084,.14,'logo-original-mark.png',512,512),
    text('lower-name','Name','ALEX RIVERA',.2036,.7398,.455,.090,64,700,lines=2,slot='Name'),
    text('lower-role','Role','Creative Director',.2052,.8000,.455,.072,33,color='#a6a7ad',lines=2,slot='Role')
]
lower[0]['keyframes']=motion(.50,.218,start=0,settle=23,dy=0)
lower[1]['keyframes']=motion(.09375,.139,start=0,settle=26,dy=.025)
for layer in lower[2:5]:
    layer['keyframes']=motion(layer['x'],layer['y'],start=10,settle=36,dx=-.12,dy=.033,rotation=-22 if layer['type']=='image' else 0)
lower[5]['keyframes']=motion(.2036,.7398,start=18,settle=41,dx=.028,dy=0)
lower[6]['keyframes']=motion(.2052,.8000,start=24,settle=47,dx=.028,dy=0)

logo=[
    image('reveal-logo','Logo',.50,.375,.19,.3378,'logo-original-mark.png',512,512),
    shape('reveal-rule','Accent rule',.50,.5222,.084,.0056,'#f7da3c'),
    text('reveal-headline','Headline','MOTION LAB',.50,.6176,.72,.13,88,700,align='center',lines=2,slot='Headline'),
    text('reveal-subheading','Subheading','IDEAS IN MOTION',.50,.710,.65,.08,25,color='#a6a7ad',align='center',lines=2,slot='Subheading')
]
logo[0]['keyframes']=motion(.50,.375,start=6,settle=38,dy=0,rotation=-75,scale=15)
logo[1]['keyframes']=motion(.50,.5222,start=22,settle=47,dy=0,scale=1)
logo[2]['keyframes']=motion(.50,.6176,start=27,settle=53,dy=.045)
logo[3]['keyframes']=motion(.50,.710,start=34,settle=59,dy=.025)

items=[
    ('kinetic-title','Kinetic title','Bold two-line title with a sliding graphic. Change the headline, subheading and logo.',title),
    ('lower-third','Lower third','A name, role and original geometric logo. Staggered movement keeps the introduction readable.',lower),
    ('logo-reveal','Logo reveal','An original rotating mark and a clear wordmark. Replace the logo and both lines of text.',logo)
]
manifest=[]
for id,name,description,layers in items:
    (HERE/(id+'.mfx')).write_text(json.dumps(project(id,name,description,layers),indent=2)+'\n')
    shutil.copyfile(REFS/(id+'.poster.png'),HERE/(id+'.poster.png'))
    manifest.append({'id':id,'name':name,'description':description,'file':id+'.mfx','poster':id+'.poster.png','referenceThumbnail':True,'thumbnailNote':'Pinned reference artwork. Replace with actual engine render after verification.'})
(HERE/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('Created 3 editable Magic Effects templates with self-contained PNG logo assets.')
