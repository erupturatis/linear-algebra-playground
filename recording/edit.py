"""Edit full-length and vertical masters straight from the app recorder.
Run from the playground root. Requires FFmpeg with libass, Georgia and Helvetica Neue.
"""
from pathlib import Path
import subprocess as sp, sys, os
root=Path(__file__).resolve().parents[1]
os.chdir(root/'media/launch')
build=Path('build')
chapters=[
 ('basis',20,'Where can Ax go?', 'Two columns  /  Three dimensions', [
   (0,'Where can Ax go?'),(6,'Every weighted sum\nstays on this plane.'),(12,'The red line is perpendicular\nto both columns.')]),
 ('tilt',18,'Moving a column','Column space',[
   (0,'Now change the columns.'),(7,'The plane turns with them.'),(12,'Ax stays on it.')]),
 ('dots',18,'Reading the rows','Dot products',[
   (0,'Take the dot product of each row with x.'),(7,'Each measurement gives one coordinate of Ax.')]),
 ('circle',18,'Circle to ellipse','Stretch and squeeze',[
   (0,'Let x trace a circle.'),(6,'Double the first coordinate. Halve the second.'),(13,'The area stays the same.')]),
 ('shear',18,'Shearing a circle','Shear',[
   (0,'Add the height to the horizontal coordinate.'),(7,'Each horizontal slice shifts sideways.'),(13,'Again, the area stays the same.')]),
 ('cancel',18,'When two columns coincide','Cancellation',[
   (0,'The two columns are identical.'),(5,'Opposite weights cancel.'),(8,'Change one weight and Ax moves.'),(14,'Balance them again and Ax vanishes.')]),
 ('kernel',18,'What differences forget','Null space',[
   (0,'Take the differences between adjacent entries.'),(6,'Add the same amount to all three inputs.'),(12,'Both differences stay fixed.')]),
 ('line',18,'Projecting onto a line','Orthogonal projection',[
   (0,'Watch the green point.'),(6,'Move x parallel\nto the red line.'),(12,'Its projection stays put.')]),
 ('shadow',20,'Projecting onto a plane','One more dimension',[
   (0,'Now project onto a plane.'),(5,'An entire line of inputs\nlands on one point.'),(14,'Only the component\nnormal to the plane changes.')]),
 ('demo',24,'Inside the playground','',[]) ]
shorts=[
 ('basis',10,0,'Two columns. One plane.', 'Every weighted sum stays on it.'),
 ('circle',9,56,'Same area?', 'Twice as wide. Half as tall.'),
 ('shadow',10,148,'Watch the green point.', 'The projection stays fixed.'),
 ('kernel',9,112,'What does this matrix forget?', 'Add the same number to all three entries.\nThe differences stay fixed.')]
def src(name,fmt):
    if name=='demo': return build/f'a-plane-in-3d-{fmt}-2160p.mp4'
    if name=='basis': return build/f'column-basis-3d-{fmt}-2160p.mp4'
    return build/f'{name}-{fmt}-2160p.mp4'
def clock(t):return f'0:{int(t//60):02d}:{t%60:05.2f}'
def subtitle(path,vertical=False):
    w,h=(1080,1920) if vertical else (1920,1080)
    path.write_text(f"""[Script Info]
ScriptType: v4.00+
PlayResX: {w}
PlayResY: {h}
ScaledBorderAndShadow: yes
WrapStyle: 2
YCbCr Matrix: TV.709
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: title,Georgia,45,&H00FFF9F2,&H00FFFFFF,&H90110B06,&H900A0805,0,0,0,0,100,100,0,0,1,1,1,8,0,0,0,1
Style: note,Helvetica Neue,26,&H00FFE4B3,&H00FFFFFF,&H90110B06,&H900A0805,0,0,0,0,100,100,1,0,1,1,1,8,0,0,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
""")
    def add(t,u,style,x,y,text,size,align=8,sp=0,fade=500):
        code=f'{{\\an{align}\\pos({x},{y})\\fs{size}\\fsp{sp}\\fad({fade},{fade})}}'
        with path.open('a') as f:f.write(f'Dialogue: 0,{clock(t)},{clock(u)},{style},,0,0,0,,{code}'+text.replace('\n',r'\N')+'\n')
    return add
def ff(*args):
    sp.run(['ffmpeg','-nostdin','-y','-loglevel','error','-filter_threads','3',*map(str,args)],check=True)
codec=['-c:v','libx264','-preset','veryfast','-threads','4','-tune','zerolatency','-crf','15','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-pix_fmt','yuv420p','-movflags','+faststart']
def ready(f):
    if not f.is_file() or not f.stat().st_size:
        raise FileNotFoundError(f'Missing render {f}')
def vertical(i,preview=False):
    key,sec,pos,title,note=shorts[i]
    path=build/f'short-{key}.ass'
    add=subtitle(path,True)
    pair=key in ('circle','kernel')
    if pair:
        add(.05,3.8,'title',506,868,title,64 if key=='circle' else 54,fade=240)
        add(3.9,sec-.1,'note',508,852 if key=='kernel' else 869,note,43 if key=='kernel' else 50,fade=260)
    else:
        add(.05,sec-.2,'title',520,268,title,69,fade=320)
        add(3.6,sec-.25,'note',520,1470,note,39 if key=='shadow' else 46,fade=300)
    band = 'drawbox=x=0:y=1660:w=iw:h=260:color=0x07090E:t=fill,' if pair else ''
    clip=src(key,'phone')
    ready(clip)
    if preview:
        ff('-i',clip,'-vf',f'{band}fps=1/3,scale=360:640,ass={path},tile=3x1','-frames:v',1,f'review/{key}-short.jpg')
    else:
        ff('-i',clip,'-ss',pos,'-t',sec,'-i','build/score.wav','-vf',f'{band}ass={path}','-af',f'afade=t=in:d=0.22,afade=t=out:st={sec-.6}:d=0.6','-c:a','aac','-b:a','256k',*codec,f'Shorts/{i+1:02}-{key}.mp4')
def segment(i,preview=False):
    key,sec,title,label,lines=chapters[i]
    path=build/f'film-{key}.ass'
    add=subtitle(path)
    side=key in ('basis','tilt','line','shadow')
    x=68 if side else 960
    if label:
        add(.25,sec-.5,'note',x,65 if side else 25,f'{i+1:02}   /   '+label.upper(),20,7 if side else 8,2)
    for k,(t,text) in enumerate(lines):
        end=lines[k+1][0] if k<len(lines)-1 else sec-.1
        add(t+.22,end-.22,'title',x,107 if side else 58,text,55 if i==0 and k==0 else (41 if side else 40),7 if side else 8)
    if key=='demo':
        add(19,23.98,'title',960,450,'Try a matrix of your own.',76)
        add(19.4,23.98,'note',960,568,'eugenbarbulescu.com/work/linear-algebra/',37)
    clip=src(key,'desktop')
    ready(clip)
    # Use every original frame exactly once, slowing 60 fps footage to 30 fps.
    filters=f'settb=1/60,setpts=2*N,fps=30,tpad=stop_mode=clone:stop=1,fade=in:d=0.45,fade=out:st={sec-.5 if key!="demo" else 17.7}:d={.5 if key!="demo" else 1.4}'
    if preview:
        ff('-i',clip,'-vf',filters+f',scale=960:540,ass={path},fps=1/6,tile=1x{sec//6}','-frames:v',1,f'review/{key}-film.jpg')
    else:
        ff('-i',clip,'-vf',filters+f',ass={path}','-frames:v',int(sec*30),*codec,build/f'{i:02}-{key}.mp4')
def assemble():
    clips=[];metadata=';FFMETADATA1\ntitle=Where can Ax go?\nartist=Eugen Bărbulescu\n'
    t=0
    for i,(key,sec,title,*_) in enumerate(chapters):
        clip=build/f'{i:02}-{key}.mp4'
        length=float(sp.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',clip]))
        assert abs(length-sec)<.05,(clip,length)
        clips.append("file '"+clip.name+"'")
        metadata+=f'[CHAPTER]\nTIMEBASE=1/1000\nSTART={t*1000}\nEND={(t+sec)*1000}\ntitle={title}\n'
        t+=sec
    (build/'chapters.txt').write_text(metadata)
    (build/'segments.txt').write_text('\n'.join(clips)+'\n')
    ff('-f','concat','-safe','0','-i','build/segments.txt','-i','build/score.wav','-i','build/chapters.txt','-map','0:v','-map','1:a','-map_metadata','2','-map_chapters','2','-c:v','copy','-c:a','aac','-b:a','320k','-movflags','+faststart','YouTube/Where-can-Ax-go-4K.mp4')
if __name__=='__main__':
    mode=sys.argv[1]
    if mode=='join':assemble()
    else:
        short=mode.startswith('short')
        for i in list(map(int,sys.argv[2:])) or range(len(shorts if short else chapters)):
            print(mode,i,flush=True)
            (vertical if short else segment)(i,'preview' in mode)
