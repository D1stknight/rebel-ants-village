#!/usr/bin/env python3
"""Hub refresh step 1 (Dec 24): the Hub's models lighter, looking the same. Each input is the file as it was before
(git show d1b908e:assets/...), never an output of this script: running it on its own output shrinks twice.

  python3 tools/hub-lite.py join <dojo_9 in.glb> <out.glb>            48 parts, each with a 128 px picture -> 2 parts, one atlas
  python3 tools/hub-lite.py pics <in.glb> <out.glb> <n=px> [n=px ..]  picture n stored at px (longest side), lossless WebP
                                                                     (n=pxq: quality 95, for colours and normals);
                                                                     everything else in the file byte for byte
  python3 tools/hub-lite.py merge <in.glb> <out.glb>                 parts that share one material and stand unmoved -> one part
Needs Pillow only.
"""
import io, json, struct, sys
from PIL import Image


def load(p):
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + n]), b[28 + n:]


def save(p, g, B):
    B += b'\0' * (-len(B) % 4); g['buffers'] = [{'byteLength': len(B)}]
    j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    open(p, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(B)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(B), b'BIN\0') + B)


def view(g, B, i):
    v = g['bufferViews'][i]; o = v.get('byteOffset', 0); return B[o:o + v['byteLength']]


def webp(I, q=0):
    o = io.BytesIO(); I.save(o, 'WEBP', **(dict(quality=q, method=6) if q else dict(lossless=True, quality=100, method=6, exact=True))); return o.getvalue()


def pics(src, dst, want):
    g, B = load(src); new = {}
    for i, (px, q) in want.items():
        im = g['images'][i]; I = Image.open(io.BytesIO(view(g, B, im['bufferView']))); I.load()
        if I.mode not in ('RGB', 'RGBA'): I = I.convert('RGBA' if 'transparency' in I.info else 'RGB')
        k = px / max(I.size)
        if k < 1: I = I.resize((max(1, round(I.width * k)), max(1, round(I.height * k))), Image.LANCZOS)
        new[im['bufferView']] = webp(I, q); im['mimeType'] = 'image/webp'
        for t in g['textures']:
            if t.get('source') == i: # a PNG / JPEG picture is a WebP one now
                del t['source']; t.setdefault('extensions', {})['EXT_texture_webp'] = {'source': i}
                for k2 in ('extensionsUsed', 'extensionsRequired'):
                    if 'EXT_texture_webp' not in g.setdefault(k2, []): g[k2].append('EXT_texture_webp')
    out = b''
    for i, v in enumerate(g['bufferViews']):
        d = new.get(i) or view(g, B, i); out += b'\0' * (-len(out) % 4); v['byteOffset'] = len(out); v['byteLength'] = len(d); out += d
    save(dst, g, out)


def join(src, dst):
    g, B = load(src); PAD, T, C = 32, 128, 192
    def acc(i, n):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', 4 * n); f = 'f' if a['componentType'] == 5126 else {5125: 'I', 5123: 'H'}[a['componentType']]
        if n == 1: st = {'I': 4, 'H': 2, 'f': 4}[f]
        return [struct.unpack_from('<%d%s' % (n, f), B, o + k * st) for k in range(a['count'])]
    sg = lambda m: m['extensions']['KHR_materials_pbrSpecularGlossiness']
    img = lambda t: g['textures'][t['index']]['extensions']['EXT_texture_webp']['source']
    holders = [n for n in g['nodes'] if 'mesh' in n]
    assert not any(k in n for n in holders for k in ('matrix', 'rotation', 'scale', 'translation')), 'a part has a transform of its own'
    parts = [(n, g['meshes'][n['mesh']]['primitives'][0]) for n in holders]
    lit = [p for p in parts if g['materials'][p[1]['material']].get('emissiveTexture')]; plain = [p for p in parts if p not in lit]
    # the atlas: every picture with its own repeat round it (32 px), so filtering and small mips see what they saw before
    W, H = 8 * C, 7 * C; atlas = Image.new('RGB', (W, H)); cells = [(x, y) for y in range(7) for x in range(8)]; at = {}
    def put(i, I, c):
        n = I.width; x, y = c[0] * C, c[1] * C
        t = Image.new('RGB', (3 * n, 3 * n))
        for a in range(3):
            for b in range(3): t.paste(I, (a * n, b * n))
        atlas.paste(t.crop((n - PAD, n - PAD, 2 * n + PAD, 2 * n + PAD)), (x, y)); at[i] = (x + PAD, y + PAD, n)
    order = sorted({img(sg(g['materials'][p['material']])['diffuseTexture']) for _, p in plain}, key=lambda i: -Image.open(io.BytesIO(view(g, B, g['images'][i]['bufferView']))).width)
    for i in order:
        I = Image.open(io.BytesIO(view(g, B, g['images'][i]['bufferView']))).convert('RGB')
        if I.width == 512:
            c = (5, 4); [cells.remove((c[0] + a, c[1] + b)) for a in range(3) for b in range(3)]; put(i, I, c)
        else: assert I.size == (T, T); put(i, I, cells.pop(0))
    pos, nor, uvs, idx = [], [], [], []; base = 0
    for _, p in plain:
        x, y, n = at[img(sg(g['materials'][p['material']])['diffuseTexture'])]; P = acc(p['attributes']['POSITION'], 3); U = acc(p['attributes']['TEXCOORD_0'], 2)
        assert min(min(u) for u in U) > -PAD / T - 1e-3 and max(max(u) for u in U) < 1 + PAD / T
        pos += P; nor += acc(p['attributes']['NORMAL'], 3); uvs += [((x + u * n) / W, (y + v * n) / H) for u, v in U]; idx += [i[0] + base for i in acc(p['indices'], 1)]; base += len(P)
    out = b''; views = []; accs = []
    def add(d, target=None):
        nonlocal out
        out += b'\0' * (-len(out) % 4); v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': len(d)}
        if target: v['target'] = target
        views.append(v); out += d; return len(views) - 1
    def arr(rows, typ, comp='f', target=34962):
        d = b''.join(struct.pack('<%d%s' % (len(r), comp), *r) for r in rows); a = {'bufferView': add(d, target), 'componentType': 5126 if comp == 'f' else 5125, 'count': len(rows), 'type': typ}
        if typ == 'VEC3': a['min'] = [min(r[k] for r in rows) for k in range(3)]; a['max'] = [max(r[k] for r in rows) for k in range(3)]
        accs.append(a); return len(accs) - 1
    m0 = json.loads(json.dumps(g['materials'][plain[0][1]['material']])); m0['name'] = 'dojo_9_atlas'; sg(m0)['diffuseTexture'] = {'index': 0}
    mats, meshes, tex, images = [m0], [], [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': 0}}}], [{'bufferView': add(webp(atlas)), 'mimeType': 'image/webp'}]
    meshes.append({'name': 'dojo_9_house', 'primitives': [{'attributes': {'POSITION': arr(pos, 'VEC3'), 'NORMAL': arr(nor, 'VEC3'), 'TEXCOORD_0': arr(uvs, 'VEC2')}, 'indices': arr([(i,) for i in idx], 'SCALAR', 'I', 34963), 'material': 0}]})
    plain[0][0]['mesh'] = 0
    for n, _ in plain[1:]: del n['mesh']
    for n, p in lit: # the paper lanterns glow: a part of their own, as they were
        m = json.loads(json.dumps(g['materials'][p['material']])); ti = {}
        for t in (sg(m).get('diffuseTexture'), m.get('emissiveTexture')):
            if not t: continue
            i = img(t)
            if i not in ti: images.append({'bufferView': add(view(g, B, g['images'][i]['bufferView'])), 'mimeType': 'image/webp'}); tex.append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(images) - 1}}}); ti[i] = len(tex) - 1
            t['index'] = ti[i]
        mats.append(m); at2 = {k: arr(acc(v, 2 if 'TEX' in k else 3), 'VEC2' if 'TEX' in k else 'VEC3') for k, v in p['attributes'].items()}
        meshes.append({'name': 'dojo_9_lanterns', 'primitives': [{'attributes': at2, 'indices': arr(acc(p['indices'], 1), 'SCALAR', 'I', 34963), 'material': len(mats) - 1}]}); n['mesh'] = len(meshes) - 1
    s = {'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}; s.update((g.get('samplers') or [{}])[0])
    g.update(accessors=accs, bufferViews=views, meshes=meshes, materials=mats, textures=tex, images=images, samplers=[s]); print(len(parts), 'parts ->', len(meshes), 'samplers', s); save(dst, g, out)


def merge(src, dst):
    g, B = load(src); H = [n for n in g['nodes'] if 'mesh' in n]; P = [q for n in H for q in g['meshes'][n['mesh']]['primitives']]
    assert len({q['material'] for q in P}) == 1 and not any(k in n for n in H for k in ('matrix', 'rotation', 'scale', 'translation'))
    W = {'POSITION': 12, 'NORMAL': 12, 'TEXCOORD_0': 8}; keep = [i['bufferView'] for i in g['images']]; out = b''; views = []; accs = []
    def raw(i, w):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', w); return b''.join(B[o + k * st:o + k * st + w] for k in range(a['count'])), a
    def add(d, **k):
        nonlocal out
        out += b'\0' * (-len(out) % 4); views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(d), **k}); out += d; return len(views) - 1
    at = {}
    for k, w in W.items():
        R = [raw(q['attributes'][k], w) for q in P]; a = {'bufferView': add(b''.join(r[0] for r in R), target=34962), 'componentType': 5126, 'count': sum(r[1]['count'] for r in R), 'type': R[0][1]['type']}
        if k == 'POSITION': a['min'] = [min(r[1]['min'][j] for r in R) for j in range(3)]; a['max'] = [max(r[1]['max'][j] for r in R) for j in range(3)]
        accs.append(a); at[k] = len(accs) - 1
    idx = b''; base = n = 0
    for q in P:
        d, a = raw(q['indices'], 4); assert a['componentType'] == 5125; idx += struct.pack('<%dI' % a['count'], *(i + base for i in struct.unpack('<%dI' % a['count'], d))); n += a['count']; base += g['accessors'][q['attributes']['POSITION']]['count']
    accs.append({'bufferView': add(idx, target=34963), 'componentType': 5125, 'count': n, 'type': 'SCALAR'})
    for im, v in zip(g['images'], keep): im['bufferView'] = add(view(g, B, v))
    m0 = dict(P[0], attributes=at, indices=len(accs) - 1); g['meshes'] = [{'name': g['meshes'][H[0]['mesh']].get('name', 'part'), 'primitives': [m0]}]; H[0]['mesh'] = 0
    for x in H[1:]: del x['mesh']
    g['bufferViews'] = views; g['accessors'] = accs; print(len(P), 'parts -> 1'); save(dst, g, out)


if __name__ == '__main__':
    if len(sys.argv) < 4: sys.exit(__doc__)
    if sys.argv[1] in ('join', 'merge'): (join if sys.argv[1] == 'join' else merge)(sys.argv[2], sys.argv[3])
    else: pics(sys.argv[2], sys.argv[3], {int(a.split('=')[0]): (int(a.split('=')[1].rstrip('q')), 95 if a.endswith('q') else 0) for a in sys.argv[4:]})
