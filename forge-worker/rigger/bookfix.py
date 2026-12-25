# bookfix (v2.80, FORGE_BOOK_FIX=<token>, set by the API for the book characters in BOOK below only):
#  face    the mask and helmet turn with the head as one piece. In the fight stance the head turns some 45 deg back to the front
#          against the side-on chest, and a chin that sits in a scarf was held by the chest: the lower face twisted. Everything
#          above the chin line follows the head whole, the blend runs in the scarf below it, and the neck takes half the turn.
#  upright the character stands straight: legs nearly straight and the back upright in idle, and in the stances, walks, runs and
#          strikes the upper back lifts by part of what the actor hunched (arms, weapon and head go with it, so grips hold).
#  cuff    (v2.82, "round and smooth, the same shape as the arm") a round cylinder on each wrist, on the forearm's own line and as wide as
#          the arm there: the arm guards of these two were sculpted open, with torn ends. What the guard and the glove's own cuff had
#          sticking out past it goes inside.
# usage: python3 bookfix.py <token> rig.glb [moves.glb games.glb ...]      (in place; the first file has the body)
import json, sys
import numpy as np
from headcloth import Glb
from standtall import Clips, P, qmul, qinv, qrot, knee, about_x
# face: chin line at the front and at the back of the head, how far below it the blend runs, how far out the scarf reaches (m, 1.8 m
# body), and whether what hangs on the collarbones is armour (left alone) or scarf
BOOK = {'104': {'face': (1.505, 1.505, .07, .15, 1)}, '106': {'face': (1.485, 1.525, .07, .16, 1), 'cuff': (.0, .7)}, '107': {'face': (1.465, 1.53, .08, .22, 0), 'upright': 1, 'cuff': (.55, .38, (.33, .185, .12), .0038)}, '105': {'upright': 1}}
SHARE, HUNCH, MOST, LEG, LOW = .5, .6, 12.0, .996, .16
WILD = {'cartwheel', 'backflip', 'front_flip', 'flip_kick', 'spin_flip_kick', 'hurricane_kick', 'roundhouse_kick', 'knockdown', 'get_up', 'jump', 'jump_run', 'front_kick', 'side_kick', 'crescent_kick', 'hit_reaction',
        'game_swim', 'game_dig', 'game_pick_up', 'stand_to_sit', 'sit_clap', 'sit_laugh', 'sit_idle', 'sword_spin_attack', 'sword_jump_attack'}


def face(path, chin):
    g = Glb(path); j = g.j; front, back, deep, out, plates = chin; par = {c: i for i, n in enumerate(j['nodes']) for c in n.get('children', [])}; moved = 0; parts = []; done = set(); step = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
    def under(k):                                # the head and what hangs on it (antennae, bandana)
        while k is not None:
            if j['nodes'][k].get('name') == P + 'Head': return True
            k = par.get(k)
        return False
    sk = j['skins'][0]; names = [j['nodes'][k].get('name', '') for k in sk['joints']]; ib = g.view(sk['inverseBindMatrices'])[0].reshape(-1, 4, 4).transpose(0, 2, 1).astype(float); zn = np.linalg.inv(ib[names.index(P + 'Neck')])[2, 3]
    head, neck = names.index(P + 'Head'), names.index(P + 'Neck'); sub = np.array([under(k) for k in sk['joints']]); arms = np.array(['Arm' in n or 'Hand' in n or bool(plates and 'Shoulder' in n) for n in names]); trunk = ~sub; trunk[neck] = False
    for m in j['meshes']:
        for p in m['primitives']:
            a = p['attributes']
            if 'WEIGHTS_0' in a and a['WEIGHTS_0'] not in done: done.add(a['WEIGHTS_0']); parts.append((a, g.view(p['indices'])[0].astype(int).ravel()))
    V = np.concatenate([g.view(a['POSITION'])[0].astype(float) for a, _ in parts]); W = np.zeros((len(V), len(names))); o = 0; tri = []
    for a, t in parts:
        J, w = g.view(a['JOINTS_0'])[0].astype(int), g.view(a['WEIGHTS_0'])[0].astype(float); n = len(J); np.add.at(W, (o + np.arange(n)[:, None], J), w); tri.append(t.reshape(-1, 3) + o); o += n
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9); tri = np.concatenate(tri); was = W.copy(); _, one = np.unique(np.round(V, 4), axis=0, return_inverse=True); one = one.ravel()
    line = back + (front - back) * np.clip((V[:, 2] - zn + .06) / .14, 0, 1); rad = np.hypot(V[:, 0], V[:, 2] - zn); free = step(((.12 if plates else .4) - (W * arms).sum(1)) / (.1 if plates else .3))                  # (sleeves and shoulder plates stay with the arms)
    s = step((V[:, 1] - line + deep) / deep) * free * step((.25 - np.abs(V[:, 0])) / .05); own = (W * sub).sum(1); up = s > own
    f = np.where(up, (1 - s) / np.maximum(1 - own, 1e-9), 1); W[:, ~sub] *= f[:, None]; W[:, head] += np.where(up, s - own, 0)
    # the scarf under the chin turns with the neck (half the head's turn), fading out over the chest and toward the shoulders
    t = step((V[:, 1] - line + LOW) / (LOW - .03)) * step((out - rad) / (out / 3)) * free; own = (W * sub).sum(1); want = np.maximum(W[:, neck], t * (1 - own)); f = (1 - own - want) / np.maximum(1 - own - W[:, neck], 1e-9)
    W[:, trunk] *= np.maximum(f, 0)[:, None]; W[:, neck] = want
    hit = np.abs(W - was).sum(1) > 1e-3; soft = hit & (V[:, 1] < line) & (free > .5) & (rad < out)                   # and an even blend from point to point, or the folds of the cloth crease
    from scipy.sparse import coo_matrix, diags
    e = one[np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])]; e = np.concatenate([e, e[:, ::-1]]); N = one.max() + 1; A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (N, N)).tocsr(); A.data[:] = 1; A = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    U = np.zeros((N, len(names))); U[one] = W; S = np.zeros(N, bool); S[one[soft]] = True
    for _ in range(24): U[S] = (.5 * U + .5 * (A @ U))[S]
    W = np.where(S[one][:, None], U[one], W); hit |= S[one]; o = 0
    for a, _ in parts:
        J, raw = g.view(a['JOINTS_0'])[0].copy(), g.view(a['WEIGHTS_0'])[0].copy(); n = len(J); q = np.where(hit[o:o + n])[0]; w = W[o + q]; k = np.argsort(-w, 1)[:, :J.shape[1]]; v = np.take_along_axis(w, k, 1); v /= v.sum(1, keepdims=True)
        J[q] = np.where(v > 0, k, 0)
        if raw.dtype == np.float32: raw[q] = v
        else: M = np.iinfo(raw.dtype).max; z = np.round(v * M).astype(int); z[np.arange(len(z)), 0] += M - z.sum(1); raw[q] = z
        g.write(a['JOINTS_0'], J); g.write(a['WEIGHTS_0'], raw); moved += len(q); o += n
    g.save(path); return moved


def cuff(path, metal):
    import io, os
    from PIL import Image
    g = Glb(path); j = g.j; sk = j['skins'][0]; names = [j['nodes'][k].get('name', '') for k in sk['joints']]; ib = g.view(sk['inverseBindMatrices'])[0].reshape(-1, 4, 4).transpose(0, 2, 1).astype(float); rest = [np.linalg.inv(m) for m in ib]; said = {}
    mesh = next(m for m in j['meshes'] if any('JOINTS_0' in p['attributes'] for p in m['primitives'])); prims = [p for p in mesh['primitives'] if 'JOINTS_0' in p['attributes']]; pics = {}
    def picture(p):                               # the colour of the guard's own picture at a point
        t = j['materials'][p['material']].get('pbrMetallicRoughness', {}).get('baseColorTexture')
        if t is None or 'TEXCOORD_0' not in p['attributes']: return None
        T = j['textures'][t['index']]; k = T.get('source', T.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))
        if k not in pics: b = j['bufferViews'][j['images'][k]['bufferView']]; o = b.get('byteOffset', 0); pics[k] = np.asarray(Image.open(io.BytesIO(bytes(g.bin[o:o + b['byteLength']]))).convert('RGB')).astype(float)
        I = pics[k]; uv = g.view(p['attributes']['TEXCOORD_0'])[0].astype(float); uv = uv - np.floor(uv); return I[np.clip((uv[:, 1] * I.shape[0]).astype(int), 0, I.shape[0] - 1), np.clip((uv[:, 0] * I.shape[1]).astype(int), 0, I.shape[1] - 1)]
    AP, AN, AJ, AW, AF, cols = [], [], [], [], [], []; base = 0
    for side in ('Left', 'Right'):
        fa = names.index(P + side + 'ForeArm'); own = [i for i, n in enumerate(names) if n.startswith(P + side + 'ForeArm')]; hand = [i for i, n in enumerate(names) if n.startswith(P + side + 'Hand')]
        W0 = rest[names.index(P + side + 'Hand')][:3, 3]; gl = [p for p in prims if j['materials'][p['material']].get('name', '') in ('Glove', 'GloveCuff')]; arm = [p for p in prims if p not in gl]; V, R, C = [], [], []
        for p in arm:
            v, J, w = (g.view(p['attributes'][k])[0] for k in ('POSITION', 'JOINTS_0', 'WEIGHTS_0')); w = w.astype(float); w /= np.maximum(w.sum(1, keepdims=True), 1e-9); on = (w * np.isin(J, own + hand)).sum(1) > .5; V.append(v.astype(float)[on]); c = picture(p); C.append(c[on] if c is not None else np.full((on.sum(), 3), np.nan))
        V, C = np.concatenate(V), np.concatenate(C); E = rest[fa][:3, 3]; x = W0 - E; x /= np.linalg.norm(x)
        for _ in range(4):                        # the forearm's own line: the middles of its outline over the 9 cm before the wrist
            t = (V - W0) @ x; mid = []; a1 = np.cross(x, [0, 0, 1.0]); a1 /= np.linalg.norm(a1); a2 = np.cross(x, a1)
            for t0 in np.arange(-.10, -.012, .008):
                m = np.abs(t - t0) < .006; q = V[m] - W0 - np.outer(t[m], x); u, w = q @ a1, q @ a2
                if m.sum() > 12: mid.append(W0 + x * t0 + a1 * (np.percentile(u, 4) + np.percentile(u, 96)) / 2 + a2 * (np.percentile(w, 4) + np.percentile(w, 96)) / 2)
            mid = np.array(mid); c0 = mid.mean(0); d = np.linalg.svd(mid - c0)[2][0]; d *= np.sign(d @ x); x = d; W0 = c0 + x * ((W0 - c0) @ x)
        a1 = np.cross(x, [0, 0, 1.0]); a1 /= np.linalg.norm(a1); a2 = np.cross(x, a1); n = 48; an = np.linspace(0, 2 * np.pi, n, endpoint=False); wave = lambda q: np.stack([np.ones_like(q), np.cos(q), np.sin(q), np.cos(2 * q), np.sin(2 * q)], -1)
        def polar(X): d_ = X - W0; z = d_ @ x; u, w = d_ @ a1, d_ @ a2; return z, np.hypot(u, w), np.arctan2(w, u)
        def outline(z, r, q, a, b, room):         # a smooth round outline (an ellipse, off centre if need be) that holds what lies between a and b along the arm
            m = (z > a) & (z < b) & (r < .1); rr = []; qq = []
            for h in np.linspace(-np.pi, np.pi, 24, endpoint=False):
                k = m & (np.abs(np.angle(np.exp(1j * (q - h - .13)))) < .2)
                if k.sum() > 2: rr.append(np.percentile(r[k], 90)); qq.append(h + .13)
            f = np.linalg.lstsq(np.concatenate([wave(np.array(qq)), np.eye(5)[1:] * .8]), np.r_[rr, np.zeros(4)], rcond=None)[0]; return f + np.eye(5)[0] * (max(0, float(np.percentile(np.array(rr) - wave(np.array(qq)) @ f, 85))) + room)
        t, rad, ang = polar(V); hv = np.concatenate([g.view(p['attributes']['POSITION'])[0].astype(float) for p in gl]); hz, hr, ha = polar(hv); A, B = -.046, .012
        fA = outline(t, rad, ang, A - .012, A + .010, metal[3] if len(metal) > 3 else .0012); fB = outline(hz, hr, ha, B - .006, B + .007, .0022); fB = fB + np.eye(5)[0] * max(0, .8 * fA[0] - fB[0]); r1 = float(fA[0])
        def line(z, q): e = np.clip((z - A) / (B - A), 0, 1); e = e * e * (3 - 2 * e) * .5 + e * .5; return wave(q) @ fA * (1 - e) + wave(q) @ fB * e             # from the arm's own width down to the wrist's
        # its outline, from inside the guard round the back lip, along, round the front lip and in to the hand
        lip = .0026; k = np.linspace(0, np.pi, 7); pro = [(A + .004, -.012)] + [(A - lip * np.sin(q), -lip - lip * np.cos(q)) for q in k] + [(z, 0.0) for z in np.linspace(A, B, 11)[1:-1]] + [(B + lip * np.sin(q), -lip + lip * np.cos(q)) for q in k] + [(B - .003, -.4)]
        pro = np.array(pro, float); ring = np.cos(an)[:, None] * a1 + np.sin(an)[:, None] * a2; RR = np.stack([line(z, an) + d_ if d_ > -.1 else line(z, an) * .45 for z, d_ in pro]); Pv = (W0 + x * pro[:, 0].reshape(-1, 1, 1) + RR[..., None] * ring[None])
        dz, dq = np.gradient(Pv, axis=0), np.roll(Pv, -1, 1) - np.roll(Pv, 1, 1); N = np.cross(dq, dz); N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12; N *= np.sign((N[len(pro) // 2] * ring).sum()); N, Pv = N.reshape(-1, 3), Pv.reshape(-1, 3)
        m = len(pro); q = np.arange(m * n).reshape(m, n); a, b, c_, d_ = q[:-1].ravel(), np.roll(q, -1, 1)[:-1].ravel(), np.roll(q, -1, 1)[1:].ravel(), q[1:].ravel(); F = np.concatenate([np.c_[a, b, c_], np.c_[a, c_, d_]]); fn = np.cross(Pv[F[:, 1]] - Pv[F[:, 0]], Pv[F[:, 2]] - Pv[F[:, 0]])
        if (fn * N[F[:, 0]]).sum() < 0: F = F[:, ::-1]
        AP.append(Pv); AN.append(N); AF.append(F + base); base += len(Pv); AJ.append(np.tile([fa, 0, 0, 0], (len(Pv), 1))); AW.append(np.tile([1.0, 0, 0, 0], (len(Pv), 1))); z_ = (t > -.10) & (t < -.02) & (rad > .75 * r1) & ~np.isnan(C[:, 0]); cols.append(np.median(C[z_], 0) if z_.sum() > 9 else [90, 70, 60])
        # the torn end of the guard, and the glove's own cuff, inside it
        inn = 0
        for p in prims:
            a = p['attributes']; v = g.view(a['POSITION'])[0].astype(float); J, w = g.view(a['JOINTS_0'])[0], g.view(a['WEIGHTS_0'])[0].astype(float); w /= np.maximum(w.sum(1, keepdims=True), 1e-9); tv, rv, qv = polar(v); o = v - W0 - np.outer(tv, x); glove = p in gl
            on = ((w * np.isin(J, own + hand)).sum(1) > .5) & (rv < .13); lim = line(tv, qv) - .0035; hit = on & (tv > A) & (tv < (B - .001 if glove else .05)) & (rv > lim); nv = v.copy(); nv[hit] = (v - o + o * (lim / np.maximum(rv, 1e-9))[:, None])[hit]
            if not glove: past = on & (tv > B - .006) & (tv < .06) & ((w * np.isin(J, own)).sum(1) > .5); nv[past] -= x * (tv[past] - B + .006)[:, None]; hit |= past
            if hit.any(): g.write(a['POSITION'], nv.astype(np.float32)); inn += int(hit.sum())
        said[side] = {'wide': [round(float(fA[0]) * 200, 1), round(float(fB[0]) * 200, 1)], 'inside': inn}
    rgb = np.array(metal[2]) if len(metal) > 2 else np.mean(cols, 0) / 255; e = os.environ.get('FORGE_CUFF_RGB')
    if e: rgb = np.array([float(v) for v in e.split(',')])
    lin = np.where(rgb <= .04045, rgb / 12.92, ((rgb + .055) / 1.055) ** 2.4); PV, PN = np.concatenate(AP), np.concatenate(AN); j['materials'].append({'name': 'WristCuff', 'pbrMetallicRoughness': {'baseColorFactor': [float(v) for v in lin] + [1.0], 'metallicFactor': metal[0], 'roughnessFactor': metal[1]}})
    at = {'POSITION': g.append(PV.astype(np.float32), 5126, 'VEC3'), 'NORMAL': g.append((PN / np.linalg.norm(PN, axis=1, keepdims=True)).astype(np.float32), 5126, 'VEC3'), 'JOINTS_0': g.append(np.concatenate(AJ).astype(np.uint8), 5121, 'VEC4'), 'WEIGHTS_0': g.append(np.concatenate(AW).astype(np.float32), 5126, 'VEC4')}
    j['accessors'][at['POSITION']].update(min=[float(v) for v in PV.astype(np.float32).min(0)], max=[float(v) for v in PV.astype(np.float32).max(0)]); mesh['primitives'].append({'attributes': at, 'indices': g.append(np.concatenate(AF).astype(np.uint16).reshape(-1, 1), 5123, 'SCALAR'), 'material': len(j['materials']) - 1}); g.save(path); return said


def twist_share(r):                              # half of the head's turn against the neck goes to the neck
    n, h = r.idx[P + 'Neck'], r.idx[P + 'Head']; h0 = np.array(r.nodes[h].get('rotation', [0, 0, 0, 1]), float); c = 0
    for an in r.j['animations']:
        tr = r.tracks(an)
        if (h, 'rotation') not in tr or (n, 'rotation') not in tr or (r.hips, 'rotation') not in tr: continue
        tm = r.times(an, tr); qn, qh = r.sample(an, tr, n, 'rotation', tm), r.sample(an, tr, h, 'rotation', tm)
        E = qmul(qh, qinv(np.repeat(h0[None], len(tm), 0))); th = 2 * np.arctan2(E[:, 1], E[:, 3]); th = np.arctan2(np.sin(th), np.cos(th)) * SHARE / 2
        T = np.stack([0 * th, np.sin(th), 0 * th, np.cos(th)], 1); r.put(an, tr, n, 'rotation', qmul(qn, T)); r.put(an, r.tracks(an), h, 'rotation', qmul(qinv(T), qh)); c += 1
    return c


def upright(r):
    I = {b: r.idx[P + b] for b in ('Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head') + tuple(s + b for s in ('Left', 'Right') for b in ('UpLeg', 'Leg', 'Foot'))}; said = {}
    def restq(i):
        q = np.array([[0, 0, 0, 1.0]])
        for k in r.chain(i): q = qmul(q, np.array(r.nodes[k].get('rotation', [0, 0, 0, 1]), float)[None])
        return q
    def pitch(an, tr, b, tm):                    # forward lean of a bone against its rest, in the way the body faces
        D = qmul(r.world(an, tr, I[b], tm)[0], np.repeat(qinv(restq(I[b])), len(tm), 0)); fw, up = qrot(D, np.repeat([[0, 0, 1.0]], len(tm), 0)), qrot(D, np.repeat([[0, 1.0, 0]], len(tm), 0))
        fl = fw * [1, 0, 1]; fl /= np.maximum(np.linalg.norm(fl, axis=1, keepdims=True), 1e-6); return np.degrees(np.arctan2((up * fl).sum(1), up[:, 1])), fl
    def lift(an, bones, deg, tm):                # turn bones (and all above) about the body's own side axis
        for b, d in zip(bones, deg):
            tr = r.tracks(an); W, PQ = r.world(an, tr, I[b], tm)[0], r.world(an, tr, r.par[I[b]], tm)[0]; fl = pitch(an, tr, 'Hips', tm)[1]; ax = np.cross(np.repeat([[0, 1.0, 0]], len(tm), 0), fl)
            h = np.radians(d) / 2; Q = np.concatenate([ax * np.sin(h), np.full((len(tm), 1), np.cos(h))], 1); r.put(an, tr, I[b], 'rotation', qmul(qinv(PQ), qmul(Q, W)))
    for an in r.j['animations']:
        name = an['name']; tr = r.tracks(an)
        if name in WILD or (r.hips, 'rotation') not in tr or (I['Spine1'], 'rotation') not in tr: continue
        tm = r.times(an, tr); hd = float(pitch(an, tr, 'Head', tm)[0].mean())
        if name == 'idle':
            at = lambda b: r.world(an, tr, I[b], tm)[1]; mid = lambda b: (at('Left' + b) + at('Right' + b)) / 2
            lean = float(np.degrees(np.arctan2(*(at('Neck') - at('Hips')).mean(0)[[2, 1]]))); W = {b: r.world(an, tr, i, tm) for b, i in I.items()}; PQ = r.world(an, tr, r.par[I['Hips']], tm); n = len(tm)
            U, A = mid('UpLeg'), mid('Foot'); size = [np.linalg.norm(W[s + 'UpLeg'][1] - W[s + 'Leg'][1], axis=1) + np.linalg.norm(W[s + 'Leg'][1] - W[s + 'Foot'][1], axis=1) for s in ('Left', 'Right')]
            fwd = -(U - A).mean(0)[2] * .7; up = 0.0                                     # hips over the feet, as high as both legs reach nearly straight
            reach = lambda u: all((np.linalg.norm(W[s + 'UpLeg'][1] + [0, u, fwd] - W[s + 'Foot'][1], axis=1) < LEG * z).all() for s, z in zip(('Left', 'Right'), size))
            while up < .08 and reach(up + .0005): up += .0005
            new = {}
            for s in ('Left', 'Right'):
                H, K, F = (W[s + b][1] for b in ('UpLeg', 'Leg', 'Foot')); th, sh = knee(H, K, F, H + [0, up, fwd], F); uq, lq = qmul(th, W[s + 'UpLeg'][0]), qmul(sh, W[s + 'Leg'][0])
                new[s + 'UpLeg'] = qmul(qinv(W['Hips'][0]), uq); new[s + 'Leg'] = qmul(qinv(uq), lq); new[s + 'Foot'] = qmul(qinv(lq), W[s + 'Foot'][0])
            hp = W['Hips'][1] + [0, up, fwd]
            for b, v in new.items(): r.put(an, r.tracks(an), I[b], 'rotation', v)
            r.put(an, r.tracks(an), I['Hips'], 'translation', qrot(qinv(PQ[0]), hp - PQ[1]) / PQ[2]); d = float(np.clip(4 - lean, 0, 10)); lift(an, ('Spine', 'Neck'), (d, -d * .8), tm); said[name] = ['up %.3f' % up, 'back %.1f' % d]
            continue
        d = float(np.clip(HUNCH * hd, 0, MOST))
        if d > 2: lift(an, ('Spine1', 'Spine2'), (-d / 2, -d / 2), tm); said[name] = round(-d, 1)
    return said


if __name__ == '__main__':
    tok, files = sys.argv[1], sys.argv[2:]; F = BOOK.get(tok)
    if not F: print('bookfix: nothing for', tok); sys.exit(0)
    if 'face' in F: print('bookfix face: points moved to the head', face(files[0], F['face']))
    if 'cuff' in F: print('bookfix cuff', json.dumps(cuff(files[0], F['cuff'])))
    for f in files:
        r = Clips(f); a = twist_share(r) if 'face' in F else 0; u = upright(r) if F.get('upright') else {}; r.g.save(f); print('bookfix', f.split('/')[-1], 'neck', a, 'upright', json.dumps(u))
