# The same forged villager in other colours (Dec 25, Miguel: "you can probably change their colors to make them look
# different"): takes a light copy (assets/npcs/shop/<name>.glb: one 512 px picture), turns the ranges of colour named in
# LOOKS below into others and writes a new copy. Shape, moves and size stay. Run with a Python that has numpy + Pillow:
#   python tools/recolor-villager.py <look> [out.glb]        (no look: lists them)
# A look = the villager it comes from + rules [hue from, hue to, sat min, val min, val max, new hue, new sat x, new val x,
# (new sat floor)]; edges are soft, the first rule wins; 'hands' = the rule its glove swatches (the strip at the bottom) take.
import io, json, os, struct, sys
import numpy as np
from PIL import Image
SHOP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'npcs', 'shop')
LOOKS = {
    # Samurai: crimson, charcoal and gold
    'samurai-merchant': dict(of='corwin', hands=0, rules=[
        [8, 25, .6, .66, 1.01, 152, .62, .72], [205, 240, .55, 0, .58, 352, .98, 1.55], [345, 366, .5, 0, .66, 235, .22, .62]]),
    'samurai-gardener': dict(of='pomona', hands=0, rules=[
        [285, 325, .35, 0, 1.01, 27, 1.05, 1.5], [27, 60, .4, .5, 1.01, 351, 1.12, .7], [150, 195, .3, 0, .6, 232, .38, 1.15], [348, 368, .6, .3, 1.01, 44, .85, 1.25]]),
    'samurai-kid': dict(of='pip', hands=0, rules=[
        [212, 236, .6, 0, 1.01, 176, .82, .8], [190, 211, .35, .3, 1.01, 235, .24, .42], [27, 56, .4, .5, 1.01, 352, 1.1, .74], [350, 368, .6, .4, 1.01, 45, .85, 1.05]]),
}
def hsv(c):
    mx, mn = c.max(-1), c.min(-1); d = mx - mn; h = np.zeros_like(mx); k = d > 1e-6; r, g, b = c[..., 0], c[..., 1], c[..., 2]; D = np.where(k, d, 1)
    h = np.where(mx == r, ((g - b) / D) % 6, np.where(mx == g, (b - r) / D + 2, (r - g) / D + 4)) * 60; return np.where(k, h, 0), np.where(mx > 0, d / np.maximum(mx, 1e-6), 0), mx
def rgb(h, s, v):
    f = lambda n: (lambda q: v - v * s * np.clip(np.minimum(q, 4 - q), 0, 1))((n + h / 60) % 6); return np.stack([f(5), f(3), f(1)], -1)
def soft(x, a, b, w): return np.clip((x - a) / w + .5, 0, 1) * np.clip((b - x) / w + .5, 0, 1)
def paint(img, look):
    c = np.asarray(img.convert('RGB')).astype(float) / 255; h, s, v = hsv(c); left = np.ones_like(h); out = np.zeros_like(c); R = look['rules']
    strip = np.zeros_like(h, bool); strip[-int(c.shape[0] * 15 / 512):, :] = True
    for i, (h0, h1, smin, v0, v1, nh, ks, kv) in enumerate(R):
        hh = np.where(h < h1 - 360 + 6, h + 360, h) if h1 > 360 else h
        w = soft(hh, h0, h1, 8) * np.clip((s - smin) / .12 + .5, 0, 1) * (np.clip((v - v0) / .08 + .5, 0, 1) if v0 > 0 else 1) * (np.clip((v1 - v) / .08 + .5, 0, 1) if v1 < 1 else 1)
        if i == look['hands']: w = np.where(strip & (s > .25), 1, w)
        elif look['hands'] is not None: w = np.where(strip, 0, w)
        w = w * left; left = left - w; out += w[..., None] * rgb(np.full_like(h, nh % 360), np.clip(s * ks, 0, 1), np.clip(v * kv, 0, 1))
    return Image.fromarray((np.clip(out + left[..., None] * c, 0, 1) * 255 + .5).astype(np.uint8))
def main(name, dst):
    look = LOOKS[name]; r = open(os.path.join(SHOP, look['of'] + '.glb'), 'rb').read(); n = struct.unpack('<I', r[12:16])[0]; j = json.loads(r[20:20 + n]); B = r[28 + n:]
    k = j['images'][0]['bufferView']; bv = j['bufferViews']; v = bv[k]; o = v.get('byteOffset', 0); f = io.BytesIO()
    paint(Image.open(io.BytesIO(B[o:o + v['byteLength']])), look).save(f, 'WEBP', quality=90, method=6); new = f.getvalue(); out = bytearray()
    for i, q in enumerate(bv):
        d = new if i == k else B[q.get('byteOffset', 0):q.get('byteOffset', 0) + q['byteLength']]; out += b'\0' * (-len(out) % 4); q['byteOffset'] = len(out); q['byteLength'] = len(d); out += d
    out += b'\0' * (-len(out) % 4); j['buffers'][0]['byteLength'] = len(out); J = json.dumps(j, separators=(',', ':')).encode(); J += b' ' * (-len(J) % 4)
    open(dst, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(J) + len(out)) + struct.pack('<I4s', len(J), b'JSON') + J + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out)); print(name, len(out), '->', dst)
if __name__ == '__main__':
    if len(sys.argv) < 2: print('\n'.join('%s (of %s)' % (k, q['of']) for k, q in LOOKS.items()))
    else: main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.join(SHOP, sys.argv[1] + '.glb'))
