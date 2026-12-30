"""Original stereo score for the matrix film. No external samples. Requires NumPy and FFmpeg."""
from pathlib import Path
import numpy as np
import wave, subprocess
P=Path(__file__).resolve().parents[1]/'media/launch/build'
P.mkdir(exist_ok=True,parents=True)
sr=48000
rng=np.random.default_rng(2160)
mix=np.zeros((sr*194,2),dtype=np.float32)
# Voicings leave a gap between the bass and the common tones on top.
harmony=[
 (38,54,57,61,64,69), (33,52,57,59,61,66), (35,50,54,57,61,64), (31,50,54,57,59,62),
 (40,52,55,59,62,66), (30,50,54,57,61,64), (31,50,54,57,59,62), (33,52,55,59,62,64),
 (35,54,57,61,62,66), (30,52,54,57,61,64), (31,50,54,57,59,62), (38,54,57,61,64,69)]
progression=[0,1,2,3,4,5,6,7, 8,9,10,11,6,5,4,7, 3,1,2,0,4,5,6,7, 8,9,6,5,4,6,7,1,
             3,5,4,7,8,1,6,0, 4,5,6,7,3,1,0,0]
def tone(start,note,kind,gain,pan):
    offset=round(start*sr);length={'pad':8.9,'bass':7.4,'keys':6.2,'glass':5.4}[kind]
    t=np.arange(min(round(length*sr),len(mix)-offset),dtype=np.float32)/sr
    f=440*2**((note-69)/12)
    ph=2*np.pi*f*t
    if kind=='pad':
        out=np.zeros_like(t)
        for k,r in enumerate([.9973,1,1.0021]):
            z=r*ph+rng.random()*6.28+.07*np.sin(2*np.pi*(.13+.012*k)*t)
            out+=.34*np.sin(z)+.048*np.sin(2*z)+.011*np.sin(3*z)
        out*=np.sin(np.pi*t/length)**1.85
    elif kind=='bass':
        out=(np.sin(ph)+.25*np.sin(ph*2)+.06*np.sin(ph*3))*(1-np.exp(-2*t))*np.exp(-.32*t)
    else:
        bright=kind=='glass'
        out=np.zeros_like(t)
        for k,a in enumerate([1,.33,.13,.057,.024,.009],1):
            z=k*ph*(1+.000055*k*k)
            out+=a*(np.sin(z)+.56*np.sin(z*1.0013))*np.exp(-(.82+.61*(k-1))*t)
        if bright: out+=.11*np.sin(ph*4.08)*np.exp(-2.2*t)
        out*=1-np.exp(-t*(85 if bright else 175))
    out*=np.clip((length-t)*2,0,1)*gain
    mix[offset:offset+len(t)] += out[:,None]*np.sqrt(np.array([(1-pan)/2,(1+pan)/2],dtype='f'))
# A small descending figure returns in different inversions as the views change.
figures=[[(0,2),(1.5,4),(2,3)],[(.5,1),(2,4)],[(0,3),(.75,2),(2.5,1)],[(.25,2),(1.5,3),(3,4)],
         [(0,1),(1,3),(1.5,2),(3,4)],[(.25,4),(1.5,3),(2,1)],[(0,2),(1,4),(2.5,3)],[(0,1),(2,2)]]
for bar,idx in enumerate(progression):
    base=bar*4
    if bar==47:break
    notes=harmony[idx]
    tone(base,notes[0],'bass',.15,0)
    for k,n in enumerate(notes[1:]):
        tone(base+.08*k,n,'pad',.047,(-1)**k*(.37+k*.11))
    if bar>=46:
        for i,k in enumerate([1,2,3,5]): tone(base+i*.16,notes[k],'keys',.135-i*.019,.15*i-.3)
        break
    for i,(dt,k) in enumerate(figures[(bar+bar//8*3)%8]):
        tone(base+dt+rng.uniform(.012,.048),notes[k]+(12 if bar%16 in [4,5,11] else 0),'keys',rng.uniform(.082,.124),rng.uniform(-.45,.45))
    if bar%4==0 or (16<=bar<39 and bar%2==0):
        for i,k in enumerate([5,4,3] if bar%8==0 else [3,5]):
            tone(base+i*.77+.05,notes[k]+12,'glass',.044 if i==0 else .03,.42-i*.4)
    if 13<=bar<=32:
        for i,k in enumerate([1,2,4,3]):
            tone(base+.48+i*.98,notes[k],'keys',.033,(-1)**i*.61)
# Diffuse stereo decay and a very soft cross-channel echo.
for lag,g in [(0.375,.12),(0.749,.064),(1.495,.044)]:
    delay=round(lag*sr)
    mix[delay:]+=mix[:-delay,::-1]*g
for j in range(2):
    t=np.arange(4*sr)/sr
    ir=rng.standard_normal(len(t))*np.exp(-1.85*t)*np.clip((t-.028)*35,0,1)
    ir=np.convolve(ir,np.hanning(12)/6,mode='same')
    ir*=.39/(np.linalg.norm(ir)*2.65)
    size=2**19
    transfer=np.fft.rfft(ir.astype('f'),size)
    wet=np.zeros(len(mix)+size,dtype='f')
    for off in range(0,len(mix),size//2):
        wet[off:off+size]+=np.fft.irfft(np.fft.rfft(mix[off:off+size//2,j],size)*transfer)
    mix[:,j]+=wet[:len(mix)]
mix=mix[:190*sr]
mix[:12000]*=np.linspace(0,1,12000)[:,None]
mix[-5*sr:]*=np.linspace(1,0,5*sr)[:,None]
mix*=.85/np.max(abs(mix))
with wave.open(str(P/'score.wav'),'wb') as f:
    f.setparams((2,2,sr,0,'NONE','NONE'))
    f.writeframes((mix*32767).astype('<i2').tobytes())
