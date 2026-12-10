import sys
from PIL import Image, ImageFilter
import numpy as np
from collections import deque
src, out = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert('RGB')).astype(int)
H,W,_ = im.shape
# whiteness distance
d = 255*3 - im.sum(2)          # 0 = pure white
bg = np.zeros((H,W),bool)
q = deque()
T = 140
for x in range(W):
    for y in (0,H-1): q.append((y,x))
for y in range(H):
    for x in (0,W-1): q.append((y,x))
while q:
    y,x = q.popleft()
    if bg[y,x] or d[y,x] > T: continue
    bg[y,x]=True
    for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
        ny,nx=y+dy,x+dx
        if 0<=ny<H and 0<=nx<W and not bg[ny,nx]: q.append((ny,nx))
alpha = np.where(bg,0,255).astype(np.uint8)
# soften the edge: slight blur of the mask, then keep core opaque
a = Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(0.7))
a = np.asarray(a)
a = np.where(alpha==255, np.maximum(a, 0), a)
col = Image.fromarray(np.where(bg[...,None],0,im).astype(np.uint8))
m = Image.fromarray(np.where(bg,0,255).astype(np.uint8))
from PIL import ImageChops
for _ in range(3):
    col2 = col.filter(ImageFilter.MaxFilter(3)); m2 = m.filter(ImageFilter.MaxFilter(3))
    col = Image.composite(col, col2, m); m = m2
rgba = np.dstack([np.asarray(col), a])
img = Image.fromarray(rgba,'RGBA')
bbox = Image.fromarray((a>8).astype(np.uint8)*255).getbbox()
print('bbox',bbox)
img.crop(bbox).save(out)
