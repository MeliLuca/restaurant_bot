import sys, os, numpy as np
from PIL import Image, ImageDraw, ImageFilter
S, R = sys.argv[1], sys.argv[2]
logo = Image.open(f'{S}/logo_cut.png').convert('RGBA')
BG = (0xFB,0xF6,0xEC,255)
A = np.asarray(logo)[...,3] > 128
H,W = A.shape
ys,xs = np.nonzero(A)
# find scale + vertical offset (in dp, canvas 108) so every opaque pixel is inside safe circle r=33 at centre 54,54
best=(0,0)
for off in np.linspace(-6,6,49):
    lo,hi=0.0,1.0
    for _ in range(30):
        s=(lo+hi)/2  # dp per source px
        px=(xs-W/2)*s; py=(ys-H/2)*s+off
        if np.max(px*px+py*py) <= 32.5**2: lo=s
        else: hi=s
    if lo>best[0]: best=(lo,off)
s,off=best
print('scale dp/px',s,'height dp',H*s,'offset',off)
dens={'mdpi':1,'hdpi':1.5,'xhdpi':2,'xxhdpi':3,'xxxhdpi':4}
# monochrome source: light areas of the illustration (halo, face, sun, gold) + arch ring
arr=np.asarray(logo).astype(float)
lum=(0.299*arr[...,0]+0.587*arr[...,1]+0.114*arr[...,2])
inner = Image.fromarray((A*255).astype(np.uint8)).filter(ImageFilter.MinFilter(int(sys.argv[3]) if len(sys.argv)>3 else 13))
inner=np.asarray(inner)>128
ring = A & ~inner
mono_a = np.clip((lum-140)/40,0,1)*255
mono_a = np.where(ring,255,np.where(inner,mono_a,0)).astype(np.uint8)
mono = Image.fromarray(np.dstack([np.full((H,W,3),255,np.uint8),mono_a]),'RGBA')
mono.save(f'{S}/mono_src.png')
def place(src,k,size_dp=108,scale=s,offset=off):
    n=round(size_dp*k); c=Image.new('RGBA',(n,n),(0,0,0,0))
    w=round(W*scale*k); h=round(H*scale*k)
    im=src.resize((w,h),Image.LANCZOS)
    c.alpha_composite(im,(round((n-w)/2),round((n-h)/2+offset*k)))
    return c
for d,k in dens.items():
    od=f'{R}/mipmap-{d}'; os.makedirs(od,exist_ok=True)
    place(logo,k).save(f'{od}/ic_launcher_foreground.png',optimize=True)
    place(mono,k).save(f'{od}/ic_launcher_monochrome.png',optimize=True)
    # legacy 48dp: square = arch on transparent, round = cream disc + arch
    n=round(48*k)
    sq=Image.new('RGBA',(n,n),(0,0,0,0))
    h=round(n*0.92); w=round(W*h/H)
    sq.alpha_composite(logo.resize((w,h),Image.LANCZOS),((n-w)//2,(n-h)//2))
    sq.save(f'{od}/ic_launcher.png',optimize=True)
    big=4*n; disc=Image.new('RGBA',(big,big),(0,0,0,0)); ImageDraw.Draw(disc).ellipse((0,0,big-1,big-1),fill=BG)
    disc=disc.resize((n,n),Image.LANCZOS)
    fg=place(logo,k*4).resize((round(108*k),)*2,Image.LANCZOS)
    m=round(30*k/1)  # crop 108->48 centre... scale foreground so 72dp visible area maps onto 48
    fg=place(logo,k*48/72); off_=(fg.width-n)//2
    disc.alpha_composite(fg.crop((off_,off_,off_+n,off_+n)))
    disc.save(f'{od}/ic_launcher_round.png',optimize=True)
# previews: masks circle / squircle / rounded square + monochrome themed
P=432
fg=place(logo,4); mo=place(mono,4)
def mask(kind):
    m=Image.new('L',(P*4,P*4),0); dr=ImageDraw.Draw(m)
    if kind=='circle': dr.ellipse((0,0,P*4-1,P*4-1),fill=255)
    else: dr.rounded_rectangle((0,0,P*4-1,P*4-1),radius=P*4*(0.5 if kind=='circle' else 0.22),fill=255)
    return m.resize((P,P),Image.LANCZOS)
tiles=[]
for kind in ('circle','rr'):
    t=Image.new('RGBA',(P,P),BG); t.alpha_composite(fg)
    out=Image.new('RGBA',(P,P),(0,0,0,0)); out.paste(t,(0,0),mask(kind)); tiles.append(out)
t=Image.new('RGBA',(P,P),(0x2b,0x3a,0x55,255)); tint=Image.new('RGBA',(P,P),(0xc9,0xdc,0xff,255)); t.paste(tint,(0,0),mo.split()[3])
out=Image.new('RGBA',(P,P),(0,0,0,0)); out.paste(t,(0,0),mask('circle')); tiles.append(out)
sheet=Image.new('RGBA',(P*3+80,P+40),(40,40,44,255))
for i,tl in enumerate(tiles): sheet.alpha_composite(tl,(20+i*(P+20),20))
sheet.save(f'{S}/preview_adaptive.png')
