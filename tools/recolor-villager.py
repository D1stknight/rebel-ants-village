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
# the parts of each villager: [hue from, hue to, sat min, val min, val max, its usual sat, its usual val]. A clan's look only
# names the new colour of each part (the usual colour becomes that one, folds and weave stay)
PARTS = {
    'corwin': dict(skin=[8, 25, .6, .66, 1.01, .85, .85], cap=[205, 240, .55, 0, .58, .95, .34], vest=[345, 366, .5, 0, .66, .9, .42]),
    'pomona': dict(skin=[285, 325, .35, 0, 1.01, .77, .55], scarf=[27, 60, .4, .5, 1.01, .72, .88], dress=[150, 195, .3, 0, .6, .95, .32], fruit=[348, 368, .6, .3, 1.01, .85, .75]),
    'pip': dict(skin=[212, 236, .6, 0, 1.01, .97, .7], trousers=[190, 211, .35, .3, 1.01, .75, .85], vest=[27, 56, .4, .5, 1.01, .8, .85], scarf=[350, 368, .6, .4, 1.01, .85, .93]),
    'tilly': dict(skin=[13, 34, .6, .62, 1.01, .88, .92], hat=[331, 359, .55, .24, 1.01, .92, .62], dress=[296, 331, .3, 0, .4, .75, .24]),
    'finn': dict(skin=[172, 196, .6, 0, 1.01, .97, .54], overalls=[208, 242, .3, 0, .5, .72, .29], cap=[30, 48, .62, .6, 1.01, .85, .9]),
    'sage': dict(skin=[95, 165, .12, .34, .8, .3, .52], hood=[80, 140, .15, 0, .34, .38, .22], dress=[268, 312, .22, .3, 1.01, .42, .68]),
    'fennick': dict(skin=[5, 22, .7, .64, 1.01, .9, .8], cloak=[42, 125, .3, 0, .42, .62, .24]),
    'opal': dict(skin=[202, 252, .5, .36, .8, .92, .6], boots=[202, 252, .5, 0, .36, .85, .26], coat=[178, 206, .65, 0, .52, .92, .34], sleeves=[164, 186, .28, .5, 1.01, .5, .85]),
    'flint': dict(shirt=[350, 372, .6, .38, 1.01, .82, .78]),
    # the kids
    'kid-taro': dict(skin=[132, 160, .45, .2, 1.01, .83, .53], trousers=[218, 250, .4, 0, .5, .76, .26]),
    'kid-berry': dict(skin=[349, 371, .62, .5, 1.01, .82, .76], dress=[174, 194, .5, 0, .5, .85, .26], shirt=[90, 126, .18, .55, 1.01, .33, .78]),
    'kid-hana': dict(skin=[284, 334, .18, .55, 1.01, .33, .8], dress=[346, 367, .6, .36, 1.01, .87, .66]),
    'kid-rowan': dict(skin=[13, 31, .7, .64, 1.01, .89, .85], cape=[56, 112, .5, 0, .6, .8, .33], trim=[37, 54, .5, .7, 1.01, .72, .91]),
    'kid-maple': dict(skin=[150, 174, .35, .45, 1.01, .63, .84], coat=[324, 351, .48, 0, .56, .73, .36], sleeves=[258, 294, .14, .6, 1.01, .27, .8]),
}
# <village>-<job>: the villager, then a colour for each part
CLANS = {
    'ronin-tea': ('fennick', dict(skin='#7d8796', cloak='#5a1219')), 'ronin-herbs': ('sage', dict(skin='#c7a58f', hood='#24232b', dress='#7c1f25')),
    'shogun-silk': ('tilly', dict(skin='#e2b04a', hat='#6a2d92', dress='#2a2358')), 'shogun-sweets': ('corwin', dict(skin='#7f8fdc', cap='#53207c', vest='#2c2466')),
    'bushi-maps': ('fennick', dict(skin='#d6a24c', cloak='#22356b')), 'bushi-stew': ('pomona', dict(skin='#5b9dbb', scarf='#d3a94c', dress='#22356b', fruit='#c0392b')),
    'buke-tools': ('flint', dict(shirt='#7b8a3a')), 'buke-bread': ('pomona', dict(skin='#d2794a', scarf='#8c2530', dress='#56622c', fruit='#e7c35a')), 'buke-kid': ('pip', dict(skin='#93b04a', trousers='#8b7b52', vest='#8c2530', scarf='#e0bd58')),
    'ashigaru-rice': ('corwin', dict(skin='#c98a4a', cap='#2f6433', vest='#7a5c30')), 'ashigaru-greens': ('pomona', dict(skin='#8fbf52', scarf='#e8cf8e', dress='#2f6433', fruit='#d9622b')), 'ashigaru-kid': ('pip', dict(skin='#e0a03a', trousers='#7a6238', vest='#3f7a3c', scarf='#f0e2b6')),
    'kenshi-tea': ('sage', dict(skin='#d9c08c', hood='#1f4f4c', dress='#8fb5b8')), 'kenshi-scrolls': ('fennick', dict(skin='#93a5bd', cloak='#1f6660')),
    'yamabushi-guide': ('finn', dict(skin='#86c5e2', overalls='#1c4f50', cap='#e4f1f5')), 'yamabushi-wool': ('tilly', dict(skin='#c9dcea', hat='#2c8490', dress='#164a52')), 'yamabushi-kid': ('pip', dict(skin='#5cc0c9', trousers='#1f5a60', vest='#dcebf0', scarf='#58b8ea')),
    'sohei-incense': ('sage', dict(skin='#c78e5e', hood='#6e3a16', dress='#ee9a35')), 'sohei-dumplings': ('corwin', dict(skin='#ecc88e', cap='#d8741e', vest='#74401c')),
    'wokou-fish': ('finn', dict(skin='#e27a56', overalls='#5b2226', cap='#ecc64c')), 'wokou-pearls': ('opal', dict(skin='#e3a062', boots='#3c2b24', coat='#26457c', sleeves='#f1dfb4')), 'wokou-kid': ('pip', dict(skin='#e58a4a', trousers='#26457c', vest='#8a2f2c', scarf='#f2d25c')),
    'warrior-shields': ('flint', dict(shirt='#3f6d3a')), 'warrior-stew': ('pomona', dict(skin='#cf5f45', scarf='#3f6d3a', dress='#7c3f20', fruit='#edc255')), 'warrior-kid': ('pip', dict(skin='#c0673a', trousers='#6b4a2c', vest='#3f6d3a', scarf='#e6b84a')),
    # the clans' second kids, from Miguel's five (their light copies: 5600 triangles, idle,walk,talking,wave_short,bow,nod_yes with
    # tools/light-villager.py + glb-still-tracks.py, given as the third argument)
    'ronin-rowan': ('kid-rowan', dict(skin='#8a93a8', cape='#6a1219', trim='#c9c2b4')), 'shogun-hana': ('kid-hana', dict(skin='#e6bd6a', dress='#5b2a8c')), 'bushi-taro': ('kid-taro', dict(skin='#d79a4e', trousers='#22356b')),
    'kenshi-berry': ('kid-berry', dict(skin='#7fb2b0', dress='#1f5753', shirt='#e3d9b4')), 'sohei-maple': ('kid-maple', dict(skin='#e0b07a', coat='#a8501a', sleeves='#f2dfb8')), 'samurai-hana': ('kid-hana', dict(skin='#a9c98a', dress='#a5202a')),
    'buke-rowan': ('kid-rowan', dict(skin='#7fae8e', cape='#8c2530', trim='#d8b35c')), 'ashigaru-maple': ('kid-maple', dict(skin='#e2a24a', coat='#2f6433', sleeves='#eddcae')), 'yamabushi-taro': ('kid-taro', dict(skin='#7cc4e0', trousers='#1c4f50')),
    'wokou-berry': ('kid-berry', dict(skin='#e58a4a', dress='#26457c', shirt='#f1dfb4')), 'warrior-rowan': ('kid-rowan', dict(skin='#c9653f', cape='#34502e', trim='#e6b84a')),
    # Sherwood's four (their copies keep `run` too: two of them play tag)
    'sherwood-rowan': ('kid-rowan', dict(skin='#8fc05a', cape='#7a4a22', trim='#e8c65a')), 'sherwood-berry': ('kid-berry', dict(skin='#b98ad0', dress='#2f6433', shirt='#f0e2b6')),
    'sherwood-maple': ('kid-maple', dict(skin='#e8925a', coat='#3f6b34', sleeves='#f3e6c4')), 'sherwood-pip': ('pip', dict(skin='#5aa7c9', trousers='#6b4a2c', vest='#3f7a3c', scarf='#d8562e')),
    # the Hub's other shops
    'hub-noodles': ('finn', dict(skin='#d9a066', overalls='#7a2c22', cap='#f0e6cf')), 'hub-tea': ('opal', dict(skin='#e3aeb9', boots='#3a2340', coat='#6a2f6b', sleeves='#f3d7e0')), 'hub-lanterns': ('fennick', dict(skin='#eeb03e', cloak='#8a2a1c')),
    'hub-bakery': ('pomona', dict(skin='#e8a27c', scarf='#f6efe0', dress='#a8552f', fruit='#c98a3a')), 'hub-flowers': ('sage', dict(skin='#9fd08a', hood='#b83f75', dress='#f2a7c3')), 'hub-masks': ('corwin', dict(skin='#8a8fa6', cap='#1f1d28', vest='#7c1f25')),
    'hub-pottery': ('sage', dict(skin='#c98858', hood='#5a4634', dress='#3f8790')), 'hub-umbrellas': ('tilly', dict(skin='#8fd0c8', hat='#2f5fa8', dress='#1f3f6e')),
    # the Hub's crowd (assets/npcs/crowd): made from very light copies of the villagers (5200 triangles, idle,walk,run,talking,nod_yes,
    # wave_short with tools/light-villager.py + glb-still-tracks.py), given as the third argument
    'crowd-shopper': ('pomona', dict(skin='#7fb8d8', scarf='#f0b95a', dress='#7a3b5e', fruit='#c0392b')), 'crowd-gent': ('corwin', dict(skin='#c3a0d8', cap='#3d5a3c', vest='#4d3a6b')), 'crowd-porter': ('finn', dict(skin='#d8894a', overalls='#31465f', cap='#b8432f')),
    'crowd-sweeper': ('sage', dict(skin='#c2a67c', hood='#4c5f3a', dress='#c9b98a')), 'crowd-visitor': ('tilly', dict(skin='#9ed07a', hat='#c9722a', dress='#6a3a1e')),
}
def clan(name):
    of, col = CLANS[name]; R = []
    for part, hexc in col.items():
        h0, h1, sm, v0, v1, s0, vv = PARTS[of][part]; c = np.array([[int(hexc[i:i + 2], 16) / 255 for i in (1, 3, 5)]]); h, s, v = hsv(c); R.append([h0, h1, sm, v0, v1, h[0], s[0] / s0, v[0] / vv])
    return dict(of=of, hands=0 if 'skin' in col else None, rules=R)
def hsv(c):
    mx, mn = c.max(-1), c.min(-1); d = mx - mn; h = np.zeros_like(mx); k = d > 1e-6; r, g, b = c[..., 0], c[..., 1], c[..., 2]; D = np.where(k, d, 1)
    h = np.where(mx == r, ((g - b) / D) % 6, np.where(mx == g, (b - r) / D + 2, (r - g) / D + 4)) * 60; return np.where(k, h, 0), np.where(mx > 0, d / np.maximum(mx, 1e-6), 0), mx
def rgb(h, s, v):
    f = lambda n: (lambda q: v - v * s * np.clip(np.minimum(q, 4 - q), 0, 1))((n + h / 60) % 6); return np.stack([f(5), f(3), f(1)], -1)
def soft(x, a, b, w): return np.clip((x - a) / w + .5, 0, 1) * np.clip((b - x) / w + .5, 0, 1)
def paint(img, look):
    c = np.asarray(img.convert('RGB')).astype(float) / 255; h, s, v = hsv(c); left = np.ones_like(h); out = np.zeros_like(c); R = look['rules']
    strip = np.zeros_like(h, bool); strip[-int(c.shape[0] * 15 / 512):, :int(c.shape[1] * 31 / 512)] = True   # (the gloves' own colour; the cuffs' is beside it)
    for i, (h0, h1, smin, v0, v1, nh, ks, kv) in enumerate(R):
        hh = np.where(h < h1 - 360 + 6, h + 360, h) if h1 > 360 else h
        w = soft(hh, h0, h1, 8) * np.clip((s - smin) / .12 + .5, 0, 1) * (np.clip((v - v0) / .08 + .5, 0, 1) if v0 > 0 else 1) * (np.clip((v1 - v) / .08 + .5, 0, 1) if v1 < 1 else 1)
        if i == look['hands']: w = np.where(strip, 1, w)
        elif look['hands'] is not None: w = np.where(strip, 0, w)
        w = w * left; left = left - w; out += w[..., None] * rgb(np.full_like(h, nh % 360), np.clip(s * ks, 0, 1), np.clip(v * kv, 0, 1))
    return Image.fromarray((np.clip(out + left[..., None] * c, 0, 1) * 255 + .5).astype(np.uint8))
def main(name, dst, src=None):
    look = LOOKS.get(name) or clan(name); r = open(src or os.path.join(SHOP, look['of'] + '.glb'), 'rb').read(); n = struct.unpack('<I', r[12:16])[0]; j = json.loads(r[20:20 + n]); B = r[28 + n:]
    k = j['images'][0]['bufferView']; bv = j['bufferViews']; v = bv[k]; o = v.get('byteOffset', 0); f = io.BytesIO()
    paint(Image.open(io.BytesIO(B[o:o + v['byteLength']])), look).save(f, 'WEBP', quality=90, method=6); new = f.getvalue(); out = bytearray()
    for i, q in enumerate(bv):
        d = new if i == k else B[q.get('byteOffset', 0):q.get('byteOffset', 0) + q['byteLength']]; out += b'\0' * (-len(out) % 4); q['byteOffset'] = len(out); q['byteLength'] = len(d); out += d
    out += b'\0' * (-len(out) % 4); j['buffers'][0]['byteLength'] = len(out); J = json.dumps(j, separators=(',', ':')).encode(); J += b' ' * (-len(J) % 4)
    open(dst, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(J) + len(out)) + struct.pack('<I4s', len(J), b'JSON') + J + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out)); print(name, len(out), '->', dst)
if __name__ == '__main__':
    if len(sys.argv) < 2: print('\n'.join('%s (of %s)' % (k, q) for k, q in [(k, q['of']) for k, q in LOOKS.items()] + [(k, q[0]) for k, q in CLANS.items()]))
    else: main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.join(SHOP, sys.argv[1] + '.glb'), sys.argv[3] if len(sys.argv) > 3 else None)
