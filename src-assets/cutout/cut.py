"""Cut the nine sneakers out of their studio backdrops for the gravity drop:
OpenCV GrabCut seeded by how far each pixel is from the backdrop colour, then
trimmed to the shoe and saved as transparent WebP.

Two seeds are tried. "colour" treats any clear difference as shoe; it loses
soles and panels that are close to the backdrop. "bright" also takes anything
brighter than the backdrop (white soles) but then grabs a backdrop that is
lit brighter in the middle. The bright cut wins unless it reaches well above or
beside the colour cut, which means it swallowed backdrop."""
import sys, cv2, numpy as np
from pathlib import Path

R = Path(sys.argv[1]); out = R / 'assets' / 'drop'; out.mkdir(exist_ok=True)


def grab(img, d, lo, hi):
    h, w = img.shape[:2]
    mask = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
    mask[d > lo] = cv2.GC_PR_FGD
    mask[d > hi] = cv2.GC_FGD
    mask[:, :12] = mask[:, -12:] = cv2.GC_BGD; mask[:12] = mask[-12:] = cv2.GC_BGD
    bgm, fgm = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
    cv2.grabCut(img, mask, None, bgm, fgm, 6, cv2.GC_INIT_WITH_MASK)
    a = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    # keep the biggest piece (the shoe), drop specks and a stray shadow
    n, lbl, st, _ = cv2.connectedComponentsWithStats(a)
    if n > 1:
        a = np.where(lbl == 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA])), 255, 0).astype(np.uint8)
    return cv2.morphologyEx(a, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))


for f in sorted((R / 'assets' / 'shoes').glob('*.webp')):
    img = cv2.imread(str(f)); h, w = img.shape[:2]
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
    # the backdrop colour row by row (it shades top to bottom), from both side margins
    bg = np.median(np.concatenate([lab[:, :40], lab[:, -40:]], axis=1), axis=1, keepdims=True)
    dl, dc = lab[..., 0] - bg[..., 0], np.linalg.norm(lab[..., 1:] - bg[..., 1:], axis=2)
    colour = grab(img, np.linalg.norm((lab - bg) * np.array([0.6, 1.0, 1.0]), axis=2), 26, 48)
    bright = grab(img, np.maximum.reduce([dl * 1.4, dc * 1.6, np.where(-dl > 40, -dl * 0.8, 0)]), 12, 30)
    # the bright cut swallowed backdrop if it reaches well above or beside the colour cut
    bx, by, bw_, bh_ = cv2.boundingRect(bright); cx, cy, cw, ch = cv2.boundingRect(colour)
    swallowed = by < cy - 0.05 * h or bx < cx - 0.05 * w or bx + bw_ > cx + cw + 0.05 * w
    pick, a = ('colour', colour) if swallowed else ('bright', bright)
    # the bright cut can run on into the floor shadow under a white sole: keep it to
    # a sole's depth below where the colour cut ends
    if not swallowed: a = a.copy(); a[int(cy + ch + 0.07 * h):] = 0
    # a shoe close to its backdrop comes out of the colour cut full of holes: then
    # let GrabCut find it inside a box round the colour cut instead
    if swallowed and (colour > 0).sum() < 0.5 * cw * ch:
        m = np.full((h, w), cv2.GC_BGD, np.uint8)
        px, py = int(0.03 * w), int(0.03 * h)
        m[max(cy - py, 0):cy + ch + py // 2, max(cx - px, 0):cx + cw + px] = cv2.GC_PR_FGD
        m[colour > 0] = cv2.GC_FGD
        bgm, fgm = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
        cv2.grabCut(img, m, None, bgm, fgm, 8, cv2.GC_INIT_WITH_MASK)
        a = np.where((m == cv2.GC_FGD) | (m == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
        a = cv2.morphologyEx(a, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)); pick = 'box'
        # backdrop caught in the box: backdrop-coloured patches that reach the box edge
        near = ((np.linalg.norm((lab - bg) * np.array([0.6, 1.0, 1.0]), axis=2) < 9) & (a > 0)).astype(np.uint8)
        n, lbl, st, _ = cv2.connectedComponentsWithStats(near)
        x, y, bw, bh = cv2.boundingRect(a)
        for i in range(1, n):
            l, t, ww, hh = st[i, :4]
            if t <= y + 3 or l <= x + 3 or l + ww >= x + bw - 3: a[lbl == i] = 0
        a = cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    a = cv2.GaussianBlur(a, (3, 3), 0)
    x, y, bw, bh = cv2.boundingRect((a > 127).astype(np.uint8))
    pad = 6; x0, y0, x1, y1 = max(x - pad, 0), max(y - pad, 0), min(x + bw + pad, w), min(y + bh + pad, h)
    cv2.imwrite(str(out / f.name), np.dstack([img, a])[y0:y1, x0:x1], [cv2.IMWRITE_WEBP_QUALITY, 90])
    print(f.name, pick)
