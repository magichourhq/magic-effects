#!/usr/bin/env bash
# Native Shotcut/MLT verification of the final Magic Effects export batch.
# Invoke only after the owning build has declared its final export batch ready.
# No install, network request, shared display or existing app configuration used.
set -euo pipefail
if [[ "${1:-}" != "--exports-ready" ]]; then
  printf '%s\n' 'Wait for the owning build to declare final exports ready, then run tests/editor-check.sh --exports-ready.' >&2
  exit 2
fi
MFX_ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
MFX_EDITOR_DIR="$MFX_ROOT/evidence/editor"
mkdir -p "$MFX_EDITOR_DIR"
MFX_EDITOR_DISPLAY=''
MFX_XVFB_PID=''
MFX_SHOTCUT_PID=''
MFX_RENDER_PID=''
MFX_CLEANUP_DONE=0
export MFX_ROOT MFX_EDITOR_DIR

stop_owned_process() {
  local task_pid="$1"
  if [[ -z "$task_pid" ]]; then return; fi
  if kill -0 "$task_pid" 2>/dev/null; then
    ps -p "$task_pid" -o pid=,ppid=,args= >> "$MFX_EDITOR_DIR/cleanup-processes.txt" || true
    kill -TERM "$task_pid" 2>/dev/null || true
    for attempt in $(seq 1 30); do
      if ! kill -0 "$task_pid" 2>/dev/null || [[ "$(ps -p "$task_pid" -o stat= 2>/dev/null)" == Z* ]]; then break; fi
      sleep .1
    done
    if kill -0 "$task_pid" 2>/dev/null; then kill -KILL "$task_pid" 2>/dev/null || true; fi
  fi
  wait "$task_pid" 2>/dev/null || true
}

cleanup() {
  local status=$?
  if [[ "$MFX_CLEANUP_DONE" == 1 ]]; then return; fi
  MFX_CLEANUP_DONE=1
  for task_pid in "$MFX_SHOTCUT_PID" "$MFX_RENDER_PID" "$MFX_XVFB_PID"; do
    # These exact child PIDs were created by this script. Preserve all others.
    stop_owned_process "$task_pid"
  done
  python3 - "$status" <<'PY'
from pathlib import Path
import hashlib,json,os,sys
from datetime import datetime,timezone
root=Path(os.environ['MFX_ROOT'])
p=root/'evidence/editor/processes.json'
state=json.loads(p.read_text()) if p.exists() else {}
state['cleanup_at_utc']=datetime.now(timezone.utc).isoformat()
state['script_exit_status']=int(sys.argv[1])
for process in state.get('owned_processes',[]):
    process['alive_after_cleanup']=Path('/proc/'+str(process['pid'])).exists()
p.write_text(json.dumps(state,indent=2)+'\n')
verification=root/'evidence/editor-verification.json'
if verification.exists():
    receipt=json.loads(verification.read_text())
    for artifact in receipt.get('artifacts',[]):
        f=root/artifact['path']
        if f.exists():
            artifact['sha256']=hashlib.sha256(f.read_bytes()).hexdigest()
            artifact['bytes']=f.stat().st_size
    receipt['process_cleanup']={'receipt':'evidence/editor/processes.json','all_current_owned_processes_stopped':all(not p.get('alive_after_cleanup') for p in state.get('owned_processes',[])),'cleanup_at_utc':state['cleanup_at_utc']}
    verification.write_text(json.dumps(receipt,indent=2)+'\n')
PY
}
trap cleanup EXIT

# Inspect source receipts and establish stable input hashes before any native run.
python3 - <<'PY'
from pathlib import Path
from datetime import datetime,timezone
import hashlib,json,os,subprocess,time
root=Path(os.environ['MFX_ROOT']); out=Path(os.environ['MFX_EDITOR_DIR'])
receipt=root/'evidence/ui-smoke.json'
assert receipt.exists(),'UI smoke receipt is not complete yet.'
smoke=json.loads(receipt.read_text())
assert len(smoke['results'])==5 and not smoke['errors'] and not smoke['external'],smoke
names=['kinetic-title.mp4','lower-third.mp4','logo-reveal.mp4','lower-third-alpha.mov','kinetic-title-alpha.zip']
paths=[root/'evidence/exports'/name for name in names]
stats=[(p.stat().st_size,p.stat().st_mtime_ns) for p in paths]
assert all(size>0 for size,_ in stats)
time.sleep(1)
assert stats==[(p.stat().st_size,p.stat().st_mtime_ns) for p in paths],'Export files are still changing.'
previous=json.loads((out/'input-receipt.json').read_text()) if (out/'input-receipt.json').exists() else {}
prior={x['path']:x for x in previous.get('inputs',[])}
inputs=[]
for p in paths:
    item={'path':str(p.relative_to(root)),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}
    if p.suffix in ('.mp4','.mov'):
        item['probe']=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=codec_name,width,height,pix_fmt,r_frame_rate,nb_frames:format=duration','-of','json',str(p)]))
        s=item['probe']['streams'][0]
        assert (s['width'],s['height'],s['r_frame_rate'],s['nb_frames'])==(1920,1080,'30/1','150'),item
        assert abs(float(item['probe']['format']['duration'])-5)<.001,item
        old=prior.get(item['path'],{})
        if old.get('sha256')==item['sha256'] and old.get('all_150_frames_decoded'):
            item['decode_receipt_reused_from_utc']=previous['started_at_utc']
        else:
            result=subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-threads','2','-i',str(p),'-f','null','-'],capture_output=True,text=True)
            assert result.returncode==0,result.stderr
        item['all_150_frames_decoded']=True
    inputs.append(item)
initial={'started_at_utc':datetime.now(timezone.utc).isoformat(),'smoke_receipt_sha256':hashlib.sha256(receipt.read_bytes()).hexdigest(),'smoke_at':smoke['at'],'inputs':inputs}
(out/'input-receipt.json').write_text(json.dumps(initial,indent=2)+'\n')
print('Final export input hashes and all video frame decodes verified.',flush=True)
PY

# Select an unused X socket and verify that no matching Xvfb process owns it.
for task_display in $(seq 94 110); do
  if [[ ! -e "/tmp/.X11-unix/X$task_display" && ! -e "/tmp/.X${task_display}-lock" ]] && ! pgrep -af '(^|/)Xvfb' | awk -v d=":$task_display" '{for(i=2;i<=NF;i++)if($i==d)found=1} END{exit !found}'; then
    MFX_EDITOR_DISPLAY=":$task_display"
    break
  fi
done
if [[ -z "$MFX_EDITOR_DISPLAY" ]]; then printf '%s\n' 'No isolated display is free in 94..110.' >&2; exit 1; fi
export DISPLAY="$MFX_EDITOR_DISPLAY"
export XDG_CONFIG_HOME="$MFX_EDITOR_DIR/config"
export XDG_CACHE_HOME="$MFX_EDITOR_DIR/cache"
export XDG_DATA_HOME="$MFX_EDITOR_DIR/data"
export XDG_RUNTIME_DIR="$MFX_EDITOR_DIR/runtime"
export QT_QPA_PLATFORM=xcb QT_OPENGL=software LIBGL_ALWAYS_SOFTWARE=1 QSG_RHI_BACKEND=opengl
unset QT_XCB_GL_INTEGRATION QT_QUICK_BACKEND
export SDL_AUDIODRIVER=dummy
mkdir -p "$XDG_CONFIG_HOME" "$XDG_CACHE_HOME" "$XDG_DATA_HOME" "$XDG_RUNTIME_DIR"
chmod 700 "$XDG_RUNTIME_DIR"
Xvfb "$DISPLAY" -screen 0 1440x1000x24 -nolisten tcp > "$MFX_EDITOR_DIR/xvfb.log" 2>&1 &
MFX_XVFB_PID=$!
export MFX_XVFB_PID
for attempt in $(seq 1 30); do
  if DISPLAY="$DISPLAY" xdpyinfo >/dev/null 2>&1; then break; fi
  sleep .2
done
DISPLAY="$DISPLAY" xdpyinfo >/dev/null
MFX_PRIOR_PROJECT_HASH=''
if [[ -f "$MFX_EDITOR_DIR/lower-third-alpha-on-cyan.mlt" ]]; then
  MFX_PRIOR_PROJECT_HASH="$(sha256sum "$MFX_EDITOR_DIR/lower-third-alpha-on-cyan.mlt" | cut -d ' ' -f 1)"
fi
python3 - <<'PY'
from pathlib import Path
from datetime import datetime,timezone
import json,os,subprocess
out=Path(os.environ['MFX_EDITOR_DIR'])
pid=int(os.environ['MFX_XVFB_PID'])
previous=json.loads((out/'processes.json').read_text()) if (out/'processes.json').exists() else {}
prior_runs=previous.get('prior_runs',[])
if previous:
    prior_runs.append({k:previous[k] for k in ('created_at_utc','display','owned_processes','cleanup_at_utc','script_exit_status') if k in previous})
state={'created_at_utc':datetime.now(timezone.utc).isoformat(),'display':os.environ['DISPLAY'],'owned_processes':[{'role':'Xvfb','pid':pid,'command':Path('/proc/'+str(pid)+'/cmdline').read_bytes().replace(b'\0',b' ').decode()}],'isolation':{'XDG_CONFIG_HOME':os.environ['XDG_CONFIG_HOME'],'XDG_CACHE_HOME':os.environ['XDG_CACHE_HOME'],'XDG_DATA_HOME':os.environ['XDG_DATA_HOME'],'XDG_RUNTIME_DIR':os.environ['XDG_RUNTIME_DIR']},'versions':subprocess.check_output(['dpkg-query','-W','-f=${Package} ${Version}\n','shotcut','melt','libmlt7'],text=True)}
state['prior_runs']=prior_runs
(out/'processes.json').write_text(json.dumps(state,indent=2)+'\n')
PY

python3 - <<'PY'
from pathlib import Path
import os,xml.etree.ElementTree as E
root=Path(os.environ['MFX_ROOT']); out=Path(os.environ['MFX_EDITOR_DIR'])
def prop(node,name,value):E.SubElement(node,'property',name=name).text=str(value)
def project(id,source,alpha=False):
    m=E.Element('mlt',{'LC_NUMERIC':'C','version':'7.22.0','producer':'tractor','title':'Shotcut version 24.04.01'})
    E.SubElement(m,'profile',{'description':'HD 1080p30','width':'1920','height':'1080','frame_rate_num':'30','frame_rate_den':'1','progressive':'1','sample_aspect_num':'1','sample_aspect_den':'1','display_aspect_num':'16','display_aspect_den':'9','colorspace':'709'})
    bg=E.SubElement(m,'producer',id='bg',**{'in':'0','out':'149'})
    prop(bg,'resource','#000000' if alpha else '#18191c');prop(bg,'mlt_service','color');prop(bg,'mlt_image_format','rgba');prop(bg,'set.test_audio',1)
    back=E.SubElement(m,'playlist',id='background');E.SubElement(back,'entry',producer='bg',**{'in':'0','out':'149'})
    if alpha:
        # Shotcut owns/replaces its hidden track0 background. A contrasting test
        # underlay must be a real V1 color clip so the editor retains it.
        cyan=E.SubElement(m,'producer',id='cyan-color',**{'in':'0','out':'149'})
        for name,value in [('resource','#009fa8'),('mlt_service','color'),('mlt_image_format','rgba'),('set.test_audio',1),('shotcut:producer',1),('shotcut:caption','Cyan alpha test background')]:prop(cyan,name,value)
        cyan_track=E.SubElement(m,'playlist',id='cyan-track')
        prop(cyan_track,'shotcut:name','V1 · Cyan alpha test background');prop(cyan_track,'shotcut:trackHeight',72)
        E.SubElement(cyan_track,'entry',producer='cyan-color',**{'in':'0','out':'149'})
    video=E.SubElement(m,'chain',id='clip',**{'in':'0','out':'149'})
    prop(video,'resource',source);prop(video,'mlt_service','avformat');prop(video,'audio_index',-1);prop(video,'video_index',0);prop(video,'seekable',1)
    prop(video,'shotcut:producer',1);prop(video,'shotcut:caption',Path(source).name)
    track=E.SubElement(m,'playlist',id='video-track');prop(track,'shotcut:name',('V2 · ' if alpha else 'V1 · ')+Path(source).name);prop(track,'shotcut:trackHeight',72 if alpha else 88)
    E.SubElement(track,'entry',producer='clip',**{'in':'0','out':'149'})
    timeline=E.SubElement(m,'tractor',id='tractor',shotcut='1',**{'in':'0','out':'149'})
    prop(timeline,'shotcut',1);prop(timeline,'shotcut:name','Timeline');prop(timeline,'shotcut:projectAudioChannels',2)
    prop(timeline,'shotcut:projectNote','Magic Effects exported media verification. Cyan underlay tests alpha.' if alpha else 'Magic Effects exported media verification.')
    E.SubElement(timeline,'track',producer='background')
    if alpha:E.SubElement(timeline,'track',producer='cyan-track')
    E.SubElement(timeline,'track',producer='video-track')
    for b_track in range(1,3 if alpha else 2):
        transition=E.SubElement(timeline,'transition',**{'in':'0','out':'149'})
        # Shotcut disables compositing on its lowest real video track. Blend
        # the overlay directly onto that V1 frame, not the hidden black track0.
        a_track=1 if alpha and b_track==2 else 0
        for name,value in [('a_track',a_track),('b_track',b_track),('mlt_service','frei0r.cairoblend'),('0',1),('1','normal')]:prop(transition,name,value)
        if alpha and b_track==1:prop(transition,'disable',1)
    E.indent(m)
    E.ElementTree(m).write(out/(id+'.mlt'),encoding='utf-8',xml_declaration=True)
for id in ['kinetic-title','lower-third','logo-reveal']:
    project(id,str(root/'evidence/exports'/(id+'.mp4')))
project('lower-third-alpha-on-cyan',str(root/'evidence/exports/lower-third-alpha.mov'),True)
PY

# The native MLT engine renders the same editable timeline opened in Shotcut.
if [[ "${MFX_REUSE_MLT_RENDER:-0}" == 1 ]]; then
  test -s "$MFX_EDITOR_DIR/lower-third-alpha-on-cyan.mp4"
  test "$MFX_PRIOR_PROJECT_HASH" = "$(sha256sum "$MFX_EDITOR_DIR/lower-third-alpha-on-cyan.mlt" | cut -d ' ' -f 1)"
else
QT_QPA_PLATFORM=offscreen melt "$MFX_EDITOR_DIR/lower-third-alpha-on-cyan.mlt" \
  -consumer "avformat:$MFX_EDITOR_DIR/lower-third-alpha-on-cyan.mp4" \
  vcodec=libx264 crf=18 preset=fast pix_fmt=yuv420p an=1 threads=2 real_time=-2 \
  > "$MFX_EDITOR_DIR/mlt-render.log" 2>&1 &
MFX_RENDER_PID=$!
export MFX_RENDER_PID
python3 - <<'PY'
from pathlib import Path
import json,os
p=Path(os.environ['MFX_EDITOR_DIR'])/'processes.json';s=json.loads(p.read_text());pid=int(os.environ['MFX_RENDER_PID'])
cmd=Path('/proc/'+str(pid)+'/cmdline')
s['owned_processes'].append({'role':'MLT alpha timeline renderer','pid':pid,'command':cmd.read_bytes().replace(b'\0',b' ').decode() if cmd.exists() else 'process completed before command capture'})
p.write_text(json.dumps(s,indent=2)+'\n')
PY
wait "$MFX_RENDER_PID"
MFX_RENDER_PID=''
fi

MFX_EDITOR_CASES="${MFX_EDITOR_ONLY:-kinetic-title lower-third logo-reveal lower-third-alpha-on-cyan}"
for editor_id in $MFX_EDITOR_CASES; do
  shotcut "$MFX_EDITOR_DIR/$editor_id.mlt" > "$MFX_EDITOR_DIR/shotcut-$editor_id.log" 2>&1 &
  MFX_SHOTCUT_PID=$!
  export MFX_SHOTCUT_PID
  python3 - "$editor_id" <<'PY'
from pathlib import Path
import json,os,sys
p=Path(os.environ['MFX_EDITOR_DIR'])/'processes.json';s=json.loads(p.read_text());pid=int(os.environ['MFX_SHOTCUT_PID'])
cmd=Path('/proc/'+str(pid)+'/cmdline')
s['owned_processes'].append({'role':'Shotcut '+sys.argv[1],'pid':pid,'command':cmd.read_bytes().replace(b'\0',b' ').decode() if cmd.exists() else 'process completed before command capture'})
p.write_text(json.dumps(s,indent=2)+'\n')
PY
  editor_window=''
  # Qt can replace a native window while initializing its OpenGL viewer. Allow
  # that startup to settle before addressing the final top-level main window.
  sleep 8
  for attempt in $(seq 1 60); do
    # The splash screen is a transient visible Shotcut window. Wait for the
    # actual project title before selecting a native window for transport.
    editor_window="$(xdotool search --maxdepth 1 --onlyvisible --pid "$MFX_SHOTCUT_PID" --name "$editor_id.mlt" 2>/dev/null | tail -n 1 || true)"
    if [[ -n "$editor_window" ]]; then break; fi
    if ! kill -0 "$MFX_SHOTCUT_PID" 2>/dev/null; then cat "$MFX_EDITOR_DIR/shotcut-$editor_id.log" >&2; exit 1; fi
    sleep .5
  done
  if [[ -z "$editor_window" ]]; then printf '%s\n' "Shotcut window did not appear for $editor_id." >&2; exit 1; fi
  xdotool windowsize "$editor_window" 1440 1000
  xdotool windowmove "$editor_window" 0 0
  xdotool windowfocus "$editor_window"
  sleep 5
  # A freshly opened timeline can leave the Source monitor showing a selected
  # clip. Verify the combined Project monitor, especially with two video tracks.
  xdotool mousemove --window "$editor_window" 700 706 click 1
  sleep 1
  # Enter the middle frame through Shotcut's native timecode input. Repeated
  # frame-step key presses can coalesce while the decoder is catching up.
  xdotool mousemove --window "$editor_window" 650 674 click 1
  xdotool key ctrl+a
  xdotool type --clearmodifiers --delay 120 '00:00:02:15'
  xdotool key Return
  sleep 3
  import -display "$DISPLAY" -window root "$MFX_EDITOR_DIR/shotcut-$editor_id.png"
  xdotool getwindowname "$editor_window" > "$MFX_EDITOR_DIR/shotcut-$editor_id-window-title.txt"
  if [[ "${MFX_DEBUG_HOLD_SECONDS:-0}" != 0 ]]; then sleep "$MFX_DEBUG_HOLD_SECONDS"; fi
  stop_owned_process "$MFX_SHOTCUT_PID"
  MFX_SHOTCUT_PID=''
done

python3 - <<'PY'
from pathlib import Path
from datetime import datetime,timezone
from PIL import Image
import hashlib,io,json,os,re,subprocess,zipfile
root=Path(os.environ['MFX_ROOT']);out=Path(os.environ['MFX_EDITOR_DIR'])
source=root/'evidence/exports/lower-third-alpha.mov';render=out/'lower-third-alpha-on-cyan.mp4'
def frame(path):
    b=subprocess.check_output(['ffmpeg','-hide_banner','-loglevel','error','-threads','2','-ss','2.5','-i',str(path),'-frames:v','1','-threads','1','-f','image2pipe','-vcodec','png','-'])
    return Image.open(io.BytesIO(b)).convert('RGBA')
src=frame(source);dst=frame(render)
src.save(out/'alpha-source-frame075.png');dst.convert('RGB').save(out/'alpha-on-cyan-frame075.png')
assert src.getpixel((100,400))[3]==0,'Source alpha sample is not transparent.'
cyan=dst.getpixel((100,400))[:3]
assert max(abs(cyan[i]-(0,159,168)[i]) for i in range(3))<20,cyan
# The panel is an authored opaque rectangle; its pixels must conceal cyan.
panel_src=src.getpixel((1100,860));panel_dst=dst.getpixel((1100,860))
assert panel_src[3]>=250,panel_src
assert max(abs(panel_src[i]-panel_dst[i]) for i in range(3))<22,(panel_src,panel_dst)
# Find an opaque near-white name pixel inside the actual lower-third text area.
white=None
for y in range(750,835):
    for x in range(390,1100):
        px=src.getpixel((x,y))
        if px[3]==255 and min(px[:3])>230:
            white=(x,y,px,dst.getpixel((x,y)));break
    if white:break
assert white,'No opaque name glyph pixel found.'
assert min(white[3][:3])>210,white
probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=codec_name,width,height,pix_fmt,r_frame_rate,nb_frames:format=duration','-of','json',str(render)]))
s=probe['streams'][0]
assert (s['width'],s['height'],s['r_frame_rate'],s['nb_frames'])==(1920,1080,'30/1','150'),probe
subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-threads','2','-i',str(render),'-f','null','-'],check=True,capture_output=True)
archive=root/'evidence/exports/kinetic-title-alpha.zip'
with zipfile.ZipFile(archive) as z:
    images=sorted(n for n in z.namelist() if n.endswith('.png'))
    assert len(images)==150
    z.testzip()
    png=Image.open(io.BytesIO(z.read(images[75]))).convert('RGBA')
    png.save(out/'title-alpha-png-frame075.png')
    assert png.getpixel((0,0))[3]==0
    sequence_manifest=json.loads(z.read('manifest.json'))
    assert sequence_manifest['alpha'] is True and sequence_manifest['frames']==150
inputs=json.loads((out/'input-receipt.json').read_text())
for item in inputs['inputs']:
    assert hashlib.sha256((root/item['path']).read_bytes()).hexdigest()==item['sha256'],'Inputs changed during editor verification.'
artifacts=[]
for p in sorted(out.glob('*')):
    if p.is_file() and p.suffix in ('.mlt','.png','.mp4','.txt'):
        artifacts.append({'path':str(p.relative_to(root)),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
runtime_version=re.search(r'Starting Shotcut version ([^\s]+)',(out/'shotcut-kinetic-title.log').read_text()).group(1)
receipt={'verified_at_utc':datetime.now(timezone.utc).isoformat(),'status':'awaiting visual inspection of native editor screenshots','method':'Native Shotcut imports of all three opaque exports and one alpha MOV timeline; MLT frei0r.cairoblend render over cyan; complete video decodes plus sampled frame and alpha checks. No claim of human-watched full playback.','inputs':inputs,'native_editor':{'package_versions':json.loads((out/'processes.json').read_text())['versions'],'runtime_version':runtime_version,'version_note':'Shotcut runtime reports24.04.01 while its installed Ubuntu package is24.02.29+ds-1build1. Both are retained rather than equated.','projects':['evidence/editor/'+i+'.mlt' for i in ('kinetic-title','lower-third','logo-reveal','lower-third-alpha-on-cyan')],'screenshots':['evidence/editor/shotcut-'+i+'.png' for i in ('kinetic-title','lower-third','logo-reveal','lower-third-alpha-on-cyan')],'seek_requested_frame':75,'visual_inspection_required':True},'alpha':{'editor_timeline':'evidence/editor/lower-third-alpha-on-cyan.mlt','transition':'frei0r.cairoblend, opacity1, normal blend mode','compatibility_note':'This common alpha transition works in both the installed Qt6 Shotcut and standalone MLT. Shotcut intentionally skips the installed Qt5 qtblend plugin. An earlier standalone qtblend render is separately retained as additional evidence.','render':'evidence/editor/lower-third-alpha-on-cyan.mp4','source_transparent_pixel':{'xy':[100,400],'rgba':src.getpixel((100,400))},'background_visible_pixel':{'xy':[100,400],'rgba':dst.getpixel((100,400))},'authored_opaque_panel':{'xy':[1100,860],'source_rgba':panel_src,'composited_rgba':panel_dst},'opaque_text_sample':{'xy':white[:2],'source_rgba':white[2],'composited_rgba':white[3]},'render_probe':probe,'all_150_composited_frames_decoded':True},'png_sequence':{'archive_frames':150,'alpha_sample_checked':True,'manifest':sequence_manifest},'artifacts':artifacts,'run_command':'bash tests/editor-check.sh --exports-ready','ownership':'Only child PIDs created by this script are terminated. Process and isolated config receipts are in evidence/editor/processes.json.'}
(root/'evidence/editor-verification.json').write_text(json.dumps(receipt,indent=2)+'\n')
print('Native editor artifacts and alpha checks complete; inspect screenshots before setting verified status.',flush=True)
PY
