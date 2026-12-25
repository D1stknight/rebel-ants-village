# Takes the tracks that never move out of a GLB's clips (each joint keeps its place: the value goes into the node when every
# clip agrees with it), and packs the file again without them.   python3 tools/glb-still-tracks.py <in.glb> <out.glb>
import json, struct, sys, array
b = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); bn = b[28 + n:]
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def read(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); k = NC[a['type']]; q = array.array('f'); q.frombytes(bn[o:o + 4 * k * a['count']]); return q, k
REST = {'translation': [0, 0, 0], 'rotation': [0, 0, 0, 1], 'scale': [1, 1, 1]}; EPS = {'translation': 2e-4, 'rotation': 6e-4, 'scale': 1e-3}
before = sum(len(a['channels']) for a in j['animations']); near = lambda p, q, path: all(abs(x - y) < EPS[path] for x, y in zip(p, q)) or (path == 'rotation' and all(abs(x + y) < EPS[path] for x, y in zip(p, q)))
for a in j['animations']:
    keep = []
    for c in a['channels']:
        t = c['target']; q, k = read(a['samplers'][c['sampler']]['output']); rest = j['nodes'][t['node']].get(t['path'], REST[t['path']])
        if all(near(q[i:i + k], rest, t['path']) for i in range(0, len(q), k)): continue
        keep.append(c)
    S = []
    for c in keep: S.append(a['samplers'][c['sampler']]); c['sampler'] = len(S) - 1
    a['channels'], a['samplers'] = keep, S
used = set()
for m in j['meshes']:
    for p in m['primitives']: used |= set(p['attributes'].values()) | ({p['indices']} if 'indices' in p else set())
for s in j.get('skins', []): used.add(s['inverseBindMatrices'])
for a in j['animations']:
    for s in a['samplers']: used |= {s['input'], s['output']}
A = sorted(used); am = {o: i for i, o in enumerate(A)}; views, out = [], bytearray()
def view(i):
    v = dict(j['bufferViews'][i]); o = v.get('byteOffset', 0); d = bn[o:o + v['byteLength']]
    while len(out) % 4: out.append(0)
    v['byteOffset'] = len(out); out.extend(d); views.append(v); return len(views) - 1
vm = {}; acc = []
for i in A: a = dict(j['accessors'][i]); a['bufferView'] = vm[a['bufferView']] if a['bufferView'] in vm else vm.setdefault(a['bufferView'], view(a['bufferView'])); acc.append(a)
for im in j.get('images', []): im['bufferView'] = view(im['bufferView'])
for m in j['meshes']:
    for p in m['primitives']:
        p['attributes'] = {k: am[v] for k, v in p['attributes'].items()}
        if 'indices' in p: p['indices'] = am[p['indices']]
for s in j.get('skins', []): s['inverseBindMatrices'] = am[s['inverseBindMatrices']]
for a in j['animations']:
    for s in a['samplers']: s['input'], s['output'] = am[s['input']], am[s['output']]
j['accessors'], j['bufferViews'] = acc, views
while len(out) % 4: out.append(0)
j['buffers'] = [{'byteLength': len(out)}]; t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
open(sys.argv[2], 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(out)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))
print(sys.argv[1].split('/')[-1], 'tracks', before, '->', sum(len(a['channels']) for a in j['animations']), 'KB', len(b) // 1024, '->', (28 + len(t) + len(out)) // 1024, [len(a['channels']) for a in j['animations']])
