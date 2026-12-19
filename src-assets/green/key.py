# chroma key a Flow green-screen shoe into a trimmed RGBA cut-out
# python -I key.py in.webp out.webp [width]
import sys
import numpy as np
from PIL import Image, ImageFilter

src, dst = sys.argv[1], sys.argv[2]
width = int(sys.argv[3]) if len(sys.argv) > 3 else 709

im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
spill = g - np.maximum(r, b)              # how much greener than the other two
a = 1 - np.clip((spill - 18) / (90 - 18), 0, 1)

# keep only the biggest blob (drop stray specks)
from scipy import ndimage
lab, n = ndimage.label(a > 0.5)
if n > 1:
    sizes = ndimage.sum(np.ones_like(a), lab, range(1, n + 1))
    keep = lab == (1 + int(np.argmax(sizes)))
    keep = ndimage.binary_dilation(keep, iterations=3)
    a = a * keep

# eat the 2px green fringe, then despill harder near the edge
a = ndimage.grey_erosion(a, size=(5, 5))
edge = ndimage.binary_dilation(a < 0.99, iterations=4)
g2 = np.minimum(g, np.maximum(r, b))
g2 = np.where(edge, np.minimum(g2, (r + b) / 2), g2)
out = np.dstack([r, g2, b, a * 255]).clip(0, 255).astype(np.uint8)
img = Image.fromarray(out, 'RGBA')

# soften the edge by a hair
al = img.getchannel('A').filter(ImageFilter.GaussianBlur(0.6))
img.putalpha(al)

ys, xs = np.nonzero(np.asarray(al) > 8)
pad = 6
box = (max(xs.min() - pad, 0), max(ys.min() - pad, 0), min(xs.max() + pad, im.shape[1]), min(ys.max() + pad, im.shape[0]))
img = img.crop(box)
h = round(img.height * width / img.width)
img = img.resize((width, h), Image.LANCZOS)
img.save(dst, 'WEBP', quality=92, alpha_quality=100, method=6)
print(dst, img.size)
