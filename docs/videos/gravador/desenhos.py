# desenhos inventados para as aulas: foto de crianças (sem gente de verdade) e uma nota fiscal de mentira
import os
from PIL import Image,ImageDraw,ImageFilter,ImageFont
D=os.environ["AULA_DIR"]+"/"; F=os.environ["AULA_FONTES"]+"/"
def crianca(d,x,y,r,pele,cab,roupa):
    d.rounded_rectangle([x-r*1.1,y+r*.9,x+r*1.1,y+r*4],r*.6,fill=roupa); d.rectangle([x-r*.3,y+r*.7,x+r*.3,y+r*1.2],fill=pele)
    d.ellipse([x-r*1.12,y-r*1.25,x+r*1.12,y+r*.7],fill=cab); d.ellipse([x-r*.9,y-r,x+r*.9,y+r*1.05],fill=pele); d.pieslice([x-r*.95,y-r*1.15,x+r*.95,y+r*.35],180,360,fill=cab)
    for s in(-1,1):
        ex=x+s*r*.36; d.ellipse([ex-r*.15,y-r*.05,ex+r*.15,y+r*.2],fill="white"); d.ellipse([ex-r*.08,y,ex+r*.08,y+r*.17],fill=(40,25,20)); d.arc([ex-r*.2,y-r*.3,ex+r*.2,y],200,340,fill=cab,width=max(2,int(r*.07)))
    d.line([x,y+r*.15,x-r*.06,y+r*.42,x+r*.06,y+r*.42],fill=tuple(int(c*.8) for c in pele),width=max(2,int(r*.05))); d.chord([x-r*.35,y+r*.4,x+r*.35,y+r*.85],0,180,fill=(170,40,50))
im=Image.new("RGB",(1200,900),(190,222,238)); d=ImageDraw.Draw(im); d.rectangle([0,560,1200,900],fill=(142,190,120))
d.rectangle([60,180,420,600],fill=(243,213,160)); d.polygon([(30,190),(240,60),(450,190)],fill=(196,84,60)); d.rectangle([190,400,290,600],fill=(130,80,50))
d.ellipse([930,90,1180,420],fill=(80,150,80)); d.rectangle([1035,380,1075,600],fill=(110,75,45))
for a in[(330,430,95,(198,134,92),(45,28,20),(217,13,23)),(610,390,100,(150,96,64),(25,18,15),(250,200,60)),(890,440,92,(226,172,130),(90,55,30),(40,110,190))]: crianca(d,*a)
im.save(D+"foto.jpg",quality=92)
# a mesma foto com os rostos cobertos, para o Relatório Anual
borrada=im.filter(ImageFilter.GaussianBlur(34)); m=Image.new("L",im.size,0); md=ImageDraw.Draw(m)
for x,y,r in[(330,430,95),(610,390,100),(890,440,92)]: md.ellipse([x-r*1.25,y-r*1.35,x+r*1.25,y+r*1.3],fill=255)
im.paste(borrada,(0,0),m.filter(ImageFilter.GaussianBlur(8))); im.save(D+"foto-protegida.jpg",quality=92)
n=Image.new("RGB",(700,900),"white"); d=ImageDraw.Draw(n); b=lambda s:ImageFont.truetype(F+"outfit-bold.ttf",s); r=lambda s:ImageFont.truetype(F+"outfit-regular.ttf",s)
d.text((60,60),"PADARIA EXEMPLO LTDA",font=b(44),fill="black"); d.text((60,125),"CUPOM FISCAL",font=r(34),fill="black"); d.text((60,180),"Data: 25/04/2025  18:42",font=r(34),fill="black")
for i,(a,v) in enumerate([("PAO FRANCES 200 UN","120,00"),("LEITE 20 L","96,50"),("CAFE 3 KG","72,00")]): d.text((60,290+i*70),a,font=r(34),fill="black"); d.text((520,290+i*70),v,font=r(34),fill="black")
d.line([60,530,640,530],fill="black",width=3); d.text((60,560),"TOTAL R$",font=b(48),fill="black"); d.text((470,560),"288,50",font=b(48),fill="black"); n.save(D+"nota.jpg",quality=95)
