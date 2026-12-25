# bookfix (v2.80, FORGE_BOOK_FIX=<token>, set by the API for the book characters in BOOK below only):
#  face    the mask and helmet turn with the head as one piece. In the fight stance the head turns some 45 deg back to the front
#          against the side-on chest, and a chin that sits in a scarf was held by the chest: the lower face twisted. Everything
#          above the chin line follows the head whole, the blend runs in the scarf below it, and the neck takes half the turn.
#  upright the character stands straight: legs nearly straight and the back upright in idle, and in the stances, walks, runs and
#          strikes the upper back lifts by part of what the actor hunched (arms, weapon and head go with it, so grips hold).
# usage: python3 bookfix.py <token> rig.glb [moves.glb games.glb ...]      (in place; the first file has the body)
import json, sys
import numpy as np
from headcloth import Glb
from standtall import Clips, P, qmul, qinv, qrot, knee, about_x
# face: chin line at the front and at the back of the head, how far below it the blend runs, how far out the scarf reaches (m, 1.8 m
# body), and whether what hangs on the collarbones is armour (left alone) or scarf
BOOK = {'104': {'face': (1.505, 1.505, .07, .15, 1)}, '106': {'face': (1.485, 1.525, .07, .16, 1)}, '107': {'face': (1.465, 1.53, .08, .22, 0), 'upright': 1}, '105': {'upright': 1}}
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
    for f in files:
        r = Clips(f); a = twist_share(r) if 'face' in F else 0; u = upright(r) if F.get('upright') else {}; r.g.save(f); print('bookfix', f.split('/')[-1], 'neck', a, 'upright', json.dumps(u))
