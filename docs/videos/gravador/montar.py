# builds the lesson video: caption strip on top, whole phone screen below, outline + tap on the button in use
import json,os,subprocess,sys,math
from PIL import Image,ImageDraw,ImageFont
D=os.environ["AULA_DIR"]+"/"; N=sys.argv[1]; P=D+N+"/"; J=json.load(open(P+"tl.json",encoding="utf8"))
F=os.environ["AULA_FONTES"]+"/"
TIT=J["titulo"]; LEG=J["legs"]; tl=J["tl"]; PC=J["tela"]=="pc"
FPS=30
if PC: W,H,SW,SH,SY,FX,CW=1920,1080,1600,900,152,130,1280
else: W,H,SW,SH,SY,FX,CW=1080,1920,860,1600,286,250,375
SX=(W-SW)//2; K=SW/CW
RED=(217,13,23); INK=(33,24,24); BG=(243,238,237); AZ=(20,86,214)
fb=ImageFont.truetype(F+"outfit-bold.ttf",56); fg=ImageFont.truetype(F+"gagalin.ttf",104); fr=ImageFont.truetype(F+"outfit-regular.ttf",48)
def quebra(t,f,larg):
    out=[""]
    for p in t.split():
        c=(out[-1]+" "+p).strip()
        if f.getlength(c)<=larg: out[-1]=c
        else: out.append(p)
    return out
masc=Image.new("L",(SW,SH),0); ImageDraw.Draw(masc).rounded_rectangle([0,0,SW-1,SH-1],44,fill=255)
def fundo(i):
    im=Image.new("RGB",(W,H),BG); d=ImageDraw.Draw(im); d.rectangle([0,0,W,FX],fill=RED)
    n=len(LEG); g=12; w=(W-120-g*(n-1))/n
    for j in range(n): x=60+j*(w+g); d.rounded_rectangle([x,16 if PC else 30,x+w,24 if PC else 40],5,fill="white" if j<=i else (236,120,126))
    ls=quebra(LEG[i],fb,W-120); y=(76 if PC else 145)-len(ls)*33
    for l in ls: d.text((60,y),l,font=fb,fill="white"); y+=66
    d.rounded_rectangle([SX-5,SY-5,SX+SW+4,SY+SH+4],48,fill=(205,196,195)); return im
FD=[fundo(i) for i in range(len(LEG))]
def tela(t):
    im=FD[t["leg"]].copy(); s=Image.open(P+t["img"]).convert("RGB")
    if s.size!=(SW,SH): s=s.resize((SW,SH))
    im.paste(s,(SX,SY),masc); return im
def marca(im,t,u,dur):
    if not t.get("rect"): return im
    im=im.copy(); x,y,w,h=t["rect"]; d=ImageDraw.Draw(im,"RGBA"); f=9+3*math.sin(u*7)
    a=[max(SX+4,SX+x*K-f),max(SY+4,SY+y*K-f),min(SX+SW-4,SX+(x+w)*K+f),min(SY+SH-4,SY+(y+h)*K+f)]
    d.rounded_rectangle(a,22,outline=AZ+(255,),width=8)
    r=dur-u
    if t.get("toque") and r<.4:
        cx,cy=SX+(x+w/2)*K,SY+(y+h/2)*K; p=1-r/.4; R=26+44*p
        d.ellipse([cx-R,cy-R,cx+R,cy+R],fill=AZ+(int(150*(1-p*.6)),),outline=(255,255,255,230),width=5)
    return im
def mistura(a,b,f):
    m=Image.blend(a,b,f)
    if a is not c: m.paste(b.crop((0,0,W,FX)),(0,0))  # the caption changes at once
    return m
def capa():
    im=Image.new("RGB",(W,H),RED); d=ImageDraw.Draw(im); ls=quebra(TIT,fg,W-160); y=H/2-len(ls)*62
    d.text((80,y-90),"Como usar o Hub",font=fr,fill=(255,225,225))
    for l in ls: d.text((80,y),l,font=fg,fill="white"); y+=124
    return im
out=D+f"aula-{int(N):02d}.mp4"
ff=subprocess.Popen(["ffmpeg","-y","-loglevel","error","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(FPS),"-i","-","-c:v","libx264","-crf","23","-preset","fast","-threads","4","-pix_fmt","yuv420p","-movflags","+faststart",out],stdin=subprocess.PIPE)
tot=0; ini=[]
def solta(b,n=1):
    global tot; tot+=n
    for _ in range(n): ff.stdin.write(b)
c=capa(); solta(c.tobytes(),int(1.6*FPS)); ant=c; la=-1
for t in tl:
    if t["leg"]!=la: la=t["leg"]; ini.append(tot/FPS)
    base=tela(t); n=max(1,round(t["seg"]*FPS)); ult=base
    if not t.get("rect"):
        k0=0 if t.get("rol") else min(4,n-1)
        for k in range(1,k0+1): solta(mistura(ant,base,k/5).tobytes())
        solta(base.tobytes(),n-k0)
    else:
        for k in range(n):
            ult=marca(base,t,k/FPS,t["seg"])
            if n>6 and k<4: ult=mistura(ant,ult,(k+1)/5)
            solta(ult.tobytes())
    ant=ult
ff.stdin.close(); ff.wait()
print(f"aula {N}: {tot/FPS:.1f}s", "legendas em", [round(i,1) for i in ini])
