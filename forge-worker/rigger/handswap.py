# Forge Rigger v2.0 hands, the Unity way: a standard rigged hand on every Rebel.
# The generated hands are fused blobs (4 fingers, fingertips fused to the thigh, no joints), so they could never close.
# They are cut off at the wrist and replaced by the standard 5-finger glove (glove.py), sized to the Rebel's own hand,
# tinted with the colour of the Rebel's own glove, with real finger bones and weights. Every clip then gets a hand pose:
# fists for strikes, kicks and the guard, open hands for cartwheels and getting up, relaxed hands for the rest.
# v2.14 NPC gestures: the hand shape follows the mocap actor's fingers frame by frame (rallying: fist, open, fist;
# pointing: the index goes out while the arm points; clapping: flat hands).
# usage: python3.13 handswap.py -- in.blend out.blend
import bpy, bmesh, sys, os, math, json, numpy as np, mathutils as mu
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import glove

a = sys.argv[sys.argv.index('--') + 1:]; src, dst = a
bpy.ops.wm.open_mainfile(filepath=src)
arm = bpy.data.objects['Armature']; body = [o for o in bpy.data.objects if o.type == 'MESH'][0]; P = 'mixamorig_'
FING = ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky')
Aw = arm.matrix_world; Bw = body.matrix_world; Bi = Bw.inverted()
names = [g.name for g in body.vertex_groups]
isarm = np.array([('Hand' in n or 'ForeArm' in n) for n in names])
me = body.data
co = np.array([Bw @ v.co for v in me.vertices])
nv = len(me.vertices)
Wt = np.zeros((nv, len(names)), np.float32)
for v in me.vertices:
    for g in v.groups: Wt[v.index, g.group] = g.weight
Wsum = Wt.sum(1) + 1e-9
hips = np.array((Aw @ arm.data.bones[P + 'Hips'].head_local)[:])

# ---- the Rebel's own glove colour: the base-colour texture under the hand being removed ----
def base_image():
    m = me.materials[0]
    for n in m.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image and any('Base Color' in l.to_socket.name for l in n.outputs[0].links): return n.image
    return None
img = base_image(); IMG = None
if img is not None:
    w, h = img.size; IMG = np.array(img.pixels[:], np.float32).reshape(h, w, 4)[:, :, :3]
uvl = me.uv_layers.active

def srgb2lin(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)

# v2.18 NPC hands (FORGE_NPC, the admin NPC Forge): both gloves one size, from the two generated hands together and
# kept within what the approved villagers have (11.2-12.4 % of the body height); a lone big or small blob hand made one
# glove 40 % bigger than the other (Shogun). Rebels keep their own per-hand sizes.
NPCM = bool(os.environ.get('FORGE_NPC') or os.environ.get('FORGE_NPC_BODY'))   # v2.36 + Chumpz / Saints players (their gestures' finger poses stay NPC only: FORGE_NPC below)
HGT = float(co[:, 2].max() - co[:, 2].min())
# v2.25 Chumpz (ape) and Saints (human) NPCs wear the gloves too. Their sculpted hands are drawn oversized (1.6-1.8x a
# glove's surface), so the glove takes a set share of the height instead of their reach: a human hand ~10.6 %, an ape's
# a little longer
SPECIES = os.environ.get('FORGE_NPC_SPECIES', '') if NPCM else ''
# v2.46 Rebels (Miguel, Dec 17: "the glove is not exactly connected to the forearm ... the system should align the glove and
# wrist correctly to the forearm"): the glove went on the wrist joint, along the elbow -> wrist joint line, and on most
# Rebels that joint sits 2-4 cm off the forearm's middle with the line 11-19 deg off the forearm (#898 V5: 2.4 cm and 13
# deg; the friends' and NPCs' gloves were already re-centred). The glove now goes on the forearm's own line (the middles of
# its cross-sections over the 8.5 cm before the sleeve's end) and, as on the NPCs and friend players, the hand turns about
# the glove's middle and the cuff rides a bone of its own. Not #001 (its own joints, FORGE_JOINTS). Only when the site asks
# (FORGE_GLOVE_ALIGN=1): the worker image is shared by every site, and a site whose code doesn't send it (main before this
# version) keeps the v2.45 gloves on every rig and pack, so a pack never disagrees with its rig.
# (v2.82: the book's Wokou too, whose joints are his own only at the knees: FORGE_BOOK_FIX)
ALIGN = not NPCM and (not os.environ.get('FORGE_JOINTS') or bool(os.environ.get('FORGE_BOOK_FIX'))) and os.environ.get('FORGE_GLOVE_ALIGN') == '1'
CUFFB = NPCM or ALIGN   # the hand's pivot on the glove + the cuff bone (v2.21 NPCs, v2.36 friend players, v2.46 Rebels)


def hull_centre(Q2):
    from scipy.spatial import ConvexHull
    if len(Q2) < 8: return None
    try: h = ConvexHull(Q2)
    except Exception: return None
    Pq = Q2[h.vertices]; x_, y_ = Pq[:, 0], Pq[:, 1]; x1, y1 = np.roll(x_, -1), np.roll(y_, -1); cr = x_ * y1 - x1 * y_
    A_ = cr.sum() / 2
    if abs(A_) < 1e-10: return None
    return np.array([((x_ + x1) * cr).sum() / (6 * A_), ((y_ + y1) * cr).sum() / (6 * A_)])
GLOVE_LEN = {'human': 0.106, 'ape': 0.118}
# the NPC Forge hands panel: per side {along, thumb, back} (fractions of the hand length), size (x), v2.20 cuffSize and cuffLen (x)
# v2.33 the Rebel Forge gloves panel too (Rebels). The fit moves only the glove: the crumbs of the old hand and the
# sleeve-end caps are found round the wrist before the fit (W0, L0); a glove moved 2 cm out left 7 crumbs on #262
try: FIT = json.loads(os.environ.get('FORGE_HAND_FIT') or '{}') or {}
except Exception: FIT = {}
ROUNDW = float(os.environ.get('FORGE_ROUND_WRIST') or 0)
L_NPC = None
if NPCM:
    reaches = []
    for side in ('Left', 'Right'):
        hb = arm.data.bones[P + side + 'Hand']; fb = arm.data.bones[P + side + 'ForeArm']
        W = np.array((Aw @ hb.head_local)[:]); E = np.array((Aw @ fb.head_local)[:]); x = (W - E) / np.linalg.norm(W - E)
        tt = (co - W) @ x; handw = Wt[:, names.index(P + side + 'Hand')] / Wsum; own = (handw > 0.5) & (tt > 0.0)
        if os.environ.get('FORGE_OWN_HAND') == '1': own = (Wt[:, isarm].sum(1) / Wsum > 0.5) & (tt > 0.0) & (np.linalg.norm(co - W - np.outer(tt, x), axis=1) < 0.11 * HGT)   # v2.62 to the fingertips (the fingers' own bones hold them)
        reaches.append(np.percentile(tt[own], 98) if own.sum() > 20 else 0.75 * np.linalg.norm(W - E))
    L_NPC = float(np.clip(np.mean(reaches), 0.112 * HGT, 0.124 * HGT))
    if SPECIES in GLOVE_LEN: L_NPC = GLOVE_LEN[SPECIES] * HGT
    if os.environ.get('FORGE_OWN_HAND') == '1':   # v2.62 the new villagers: the hand they were drawn with (their wrist is found on the arm itself)
        L_NPC = float(np.clip(np.mean(reaches), 0.115 * HGT, 0.16 * HGT))
        if os.environ.get('FORGE_HAND_MAX'): L_NPC = min(L_NPC, float(os.environ['FORGE_HAND_MAX']) * HGT)   # v2.71 thin bare arms (Berry): the usual smallest hand is too big for them
    print(f'handswap NPC: one glove length {L_NPC:.3f} for both hands (reach {np.round(reaches, 3).tolist()}, height {HGT:.3f}{", " + SPECIES if SPECIES in GLOVE_LEN else ""})')

plan, cut = {}, np.zeros(nv, bool)
for side in ('Left', 'Right'):
    hb = arm.data.bones[P + side + 'Hand']; fb = arm.data.bones[P + side + 'ForeArm']
    W = np.array((Aw @ hb.head_local)[:]); E = np.array((Aw @ fb.head_local)[:])
    x = (W - E) / np.linalg.norm(W - E)
    out = np.array([np.sign(W[0] - hips[0]) or (1 if side == 'Left' else -1), 0.0, 0.0])
    z = out - (out @ x) * x; z /= np.linalg.norm(z)          # the back of the hand faces away from the body
    y = np.cross(z, x)                                         # right hand: thumb side; the left glove is mirrored
    hg = names.index(P + side + 'Hand')
    rel = co - W; tt = rel @ x; rr = np.linalg.norm(rel - np.outer(tt, x), axis=1)
    handw = Wt[:, hg] / Wsum
    armw = (Wt[:, isarm].sum(1)) / Wsum
    own = (handw > 0.5) & (tt > 0.0)
    reach = np.percentile(tt[own], 98) if own.sum() > 20 else 0.75 * np.linalg.norm(W - E)
    fore = np.linalg.norm(W - E)
    L = float(np.clip(reach, 0.55 * fore, 1.05 * fore)) if L_NPC is None else L_NPC
    rm = ((handw > 0.5) & (tt > -0.004)) | ((armw > 0.5) & (tt > 0.012) & (rr < 0.9 * L))
    if ALIGN:
        # the sleeve / bracer's end on the joint line (as found below), then the middle of the arm's cross-section every 5 mm
        # over the 8.5 cm before it (convex outline's area centre), a straight line through them: the glove's axis, and its
        # point on the wrist's plane the glove's middle
        ring0 = (np.abs(tt) < 0.015) & (armw > 0.5)
        g0 = float(np.clip(np.percentile(rr[ring0], 92), 0.14 * L, 0.32 * L)) if ring0.sum() > 10 else 0.16 * L
        sh0 = (armw > 0.5) & ~rm & (rr > 0.5 * g0) & (tt > -0.08) & (tt < 0.03)
        end0 = float(np.percentile(tt[sh0], 98)) if sh0.sum() > 10 else 0.0
        sel_ = (armw > 0.5) & ~rm & (rr < 0.6 * L)
        T_, C_ = [], []
        for t0 in np.arange(end0 - 0.0875, end0 - 0.002, 0.005):
            m_ = sel_ & (np.abs(tt - t0) <= 0.0025)
            if m_.sum() < 16: continue
            # only the arm itself: per angle round it the innermost layer (a loose sleeve hanging round the forearm is a
            # second layer past a gap, as the v2.10 wrist probe below; #4's left sleeve pulled the line 16.5 deg off)
            us_, vs_ = rel[m_] @ y, rel[m_] @ z; rs_ = np.hypot(us_, vs_)
            bs_ = ((np.arctan2(vs_, us_) + np.pi) / (2 * np.pi) * 24).astype(int) % 24; kp_ = np.zeros(len(rs_), bool)
            for b_ in range(24):
                ii = np.nonzero(bs_ == b_)[0]
                if not len(ii): continue
                srt = np.sort(rs_[ii]); jg = np.nonzero(np.diff(srt) > 0.1 * L)[0]
                kp_[ii[rs_[ii] <= (srt[jg[0]] if len(jg) else srt[-1]) + 1e-9]] = True
            c_ = hull_centre(np.c_[us_[kp_], vs_[kp_]])
            if c_ is not None: T_.append(t0); C_.append(c_)
        if len(T_) >= 8:
            T_, C_ = np.array(T_), np.array(C_)
            k_ = np.linalg.lstsq(np.c_[T_, np.ones_like(T_)], C_, rcond=None)[0]; sl_, c0_ = k_[0], k_[1]
            ang_ = math.degrees(math.atan(float(np.linalg.norm(sl_)))); mv_ = float(np.linalg.norm(c0_))
            if ang_ < 25 and mv_ < 0.35 * L:
                x = x + sl_[0] * y + sl_[1] * z; x /= np.linalg.norm(x)
                W = W + c0_[0] * y + c0_[1] * z
                z = out - (out @ x) * x; z /= np.linalg.norm(z); y = np.cross(z, x)
                rel = co - W; tt = rel @ x; rr = np.linalg.norm(rel - np.outer(tt, x), axis=1)
                print(f'handswap {side}: glove on the forearm line ({len(T_)} sections): middle moved {mv_ * 100:.1f} cm, axis turned {ang_:.1f} deg')
            else: print(f'handswap {side}: forearm line not used (moved {mv_ * 100:.1f} cm, turned {ang_:.1f} deg)')
        else: print(f'handswap {side}: forearm line not found ({len(T_)} sections)')
    # wrist girth: the glove cuff should fill the sleeve opening, not float inside it
    ring = (np.abs(tt) < 0.015) & (armw > 0.5)
    girth = float(np.percentile(rr[ring], 92)) if ring.sum() > 10 else 0.16 * L
    # v2.6 a wrist ring that picked up the body (arms hanging against the torso) made giant disc cuffs: keep the girth
    # within what a forearm can be for this hand
    girth_raw = girth; girth = float(np.clip(girth, 0.14 * L, 0.32 * L))
    # v2.10 the wrist itself, not a loose sleeve hanging around it (#4 V2 left arm): per angle around the forearm only
    # the innermost layer is the wrist (a wide sleeve shows up as a second layer past a gap); a circle through it gives
    # the wrist's real centre and size. When a loose sleeve hangs around the wrist, the glove is centred on the real
    # wrist and the cuff follows the wrist. Otherwise nothing changes (same numbers as v2.9).
    NB = 24; off = np.zeros(2); fixw = False
    pw = (armw > 0.5) & ~rm & (tt > -0.035) & (tt < 0.005) & (rr < 0.6 * L)
    if pw.sum() > 40:
        u_ = rel[pw] @ y; v_ = rel[pw] @ z; r_ = rr[pw]; b0 = ((np.arctan2(v_, u_) + np.pi) / (2 * np.pi) * NB).astype(int) % NB
        keep = np.zeros(len(r_), bool); gapbins = 0
        for b_ in range(NB):
            ii = np.nonzero(b0 == b_)[0]
            if not len(ii): continue
            rs = np.sort(r_[ii]); j = np.nonzero(np.diff(rs) > 0.1 * L)[0]
            lim = rs[j[0]] if len(j) else rs[-1]; gapbins += int(len(j) > 0)
            keep[ii[r_[ii] <= lim + 1e-9]] = True
        if keep.sum() > 30:
            A_ = np.c_[2 * u_[keep], 2 * v_[keep], np.ones(keep.sum())]
            c_ = np.linalg.lstsq(A_, u_[keep] ** 2 + v_[keep] ** 2, rcond=None)[0]
            R_ = float(np.sqrt(max(1e-9, c_[2] + c_[0] ** 2 + c_[1] ** 2))); o_ = np.array(c_[:2])
            print(f'handswap {side} wrist probe: sleeve bins {gapbins} off {np.linalg.norm(o_) / L:.3f}L radius {R_ / L:.3f}L')
            # only a loose sleeve around a bare / wrapped wrist (#4: 4-8 sleeve bins, wrist 0.09 L off the bone). Suits and
            # gauntlets (#1738, #4722: wrist ring 0.22 L off) and every Rebel without a sleeve layer keep the v2.9 cuff.
            # v2.18 NPCs: the glove goes to the middle of the wrist / arm guard opening whenever the wrist joint sits off
            # its centre (Shogun: 0.16 L and 0.24 L off, the hand hung out of the bottom of the cuff)
            if (0.08 * L < R_ < 0.3 * L and gapbins >= 3 and np.linalg.norm(o_) < 0.15 * L) or (NPCM and 0.08 * L < R_ < 0.35 * L and 0.05 * L < np.linalg.norm(o_) < 0.35 * L):
                fixw = True; off = o_
                uu = u_[keep] - off[0]; vv = v_[keep] - off[1]; r2 = np.hypot(uu, vv)
                girth = float(np.clip(np.percentile(r2, 92), 0.14 * L, 0.32 * L))
                b2 = ((np.arctan2(vv, uu) + np.pi) / (2 * np.pi) * NB).astype(int) % NB
                prof_w = np.full(NB, np.nan)
                for b_ in range(NB):
                    s_w = r2[b2 == b_]
                    if len(s_w) >= 3: prof_w[b_] = np.percentile(s_w, 70)
                print(f'handswap {side}: wrist layer (sleeve bins {gapbins}, off centre {np.linalg.norm(off):.3f}, radius {R_:.3f}) -> girth {girth:.3f}')
    # v2.6 where the sleeve / bracer really ends (along the forearm, from the wrist joint): the cuff only widens to the
    # sleeve's girth behind this point, so no wide ring of glove shows past the end of an arm guard (#1555)
    shell = (armw > 0.5) & ~(((handw > 0.5) & (tt > -0.004)) | ((armw > 0.5) & (tt > 0.012) & (rr < 0.9 * L))) & (rr > 0.5 * girth) & (tt > -0.08) & (tt < 0.03)
    bend = float(np.percentile(tt[shell], 98)) if shell.sum() > 10 else 0.0
    col = np.array([0.05, 0.05, 0.06])
    if IMG is not None and uvl is not None:
        idx = set(np.nonzero(own)[0].tolist()); samp = []
        for p in me.polygons:
            for li in p.loop_indices:
                if me.loops[li].vertex_index in idx:
                    u, v = uvl.data[li].uv; hh, ww = IMG.shape[:2]
                    samp.append(IMG[int(np.clip(v, 0, 0.9999) * hh), int(np.clip(u, 0, 0.9999) * ww)])
        if samp: col = np.median(np.array(samp), 0)
    # v2.6 the cuff takes the colour of the sleeve / arm guard it tucks into, the hand keeps the glove (or skin) colour.
    # A skin-coloured cuff as wide as an arm guard read as a fat wrist ring on bare-handed Rebels (#1555).
    ccol = col
    if IMG is not None and uvl is not None:
        ridx = set(np.nonzero(shell & (tt > -0.03))[0].tolist()); samp = []
        for p in me.polygons:
            for li in p.loop_indices:
                if me.loops[li].vertex_index in ridx:
                    u, v = uvl.data[li].uv; hh, ww = IMG.shape[:2]
                    samp.append(IMG[int(np.clip(v, 0, 0.9999) * hh), int(np.clip(u, 0, 0.9999) * ww)])
        if len(samp) > 10: ccol = np.median(np.array(samp), 0)
    # v2.7 the cuff follows the real cross-section of the sleeve / arm guard (per angle around the forearm), just inside
    # it, so the band that shows past the guard is exactly as wide as the guard (#1555: a round cuff stood proud)
    prof = np.full(NB, np.nan)
    pm = (armw > 0.5) & ~rm & (tt > -0.035) & (tt < 0.005) & (rr < 1.8 * girth) & (rr > 0.3 * girth)
    if pm.sum() > 40:
        th = np.arctan2(rel[pm] @ z, rel[pm] @ y); bi = ((th + np.pi) / (2 * np.pi) * NB).astype(int) % NB
        for b_ in range(NB):
            sel = rr[pm][bi == b_]
            if len(sel) >= 3: prof[b_] = np.percentile(sel, 70)
    if fixw: prof = prof_w
    if np.isnan(prof).all(): prof[:] = girth
    ok_ = ~np.isnan(prof); idx_ = np.arange(NB)
    prof = np.interp(idx_, np.concatenate([idx_[ok_] - NB, idx_[ok_], idx_[ok_] + NB]), np.tile(prof[ok_], 3))
    prof = np.clip((np.roll(prof, 1) + 2 * prof + np.roll(prof, -1)) / 4, 0.12 * L, 0.34 * L)
    print(f'handswap {side} cuff shape {prof.max() / np.median(prof):.2f}')   # v2.10 QA: a flared cuff reads as a lump at the wrist
    # v2.81 a round wrist (FORGE_ROUND_WRIST = how far the hand comes in, m; the Keeper's wide sleeves): the sculpted wrist
    # goes all the way into the sleeve, and the glove runs on into it as one smooth round arm in its own colour
    if ROUNDW:
        # only the wrist: it faces outward and has the sleeve round it, or its colour is the hand's (never the sleeve or its edge)
        d_ = (co - W) @ x; ra = co - W - np.outer(d_, x); q_ = np.linalg.norm(ra, axis=1); near_ = np.nonzero((armw > 0.5) & (d_ > -0.085) & (d_ < 0.03) & (q_ < 0.075))[0]
        tr_ = mu.bvhtree.BVHTree.FromPolygons(co.tolist(), [tuple(p_.vertices) for p_ in me.polygons]); N3 = np.array(Bw.to_3x3()); cv = {}
        if IMG is not None and uvl is not None:
            nr_ = set(near_.tolist()); hh, ww = IMG.shape[:2]
            for p_ in me.polygons:
                for li in p_.loop_indices:
                    vi_ = me.loops[li].vertex_index
                    if vi_ in nr_: u, v = uvl.data[li].uv; cv.setdefault(vi_, []).append(IMG[int(np.clip(v, 0, 0.9999) * hh), int(np.clip(u, 0, 0.9999) * ww)])
        stub = np.zeros(nv, bool)
        for i_ in near_:
            u_ = ra[i_] / max(q_[i_], 1e-9); n_ = N3 @ np.array(me.vertices[i_].normal[:]); n_ /= max(np.linalg.norm(n_), 1e-9)
            dc = np.linalg.norm(np.median(cv[i_], 0) - col) if i_ in cv else 9; skin = dc < 0.13
            hit = tr_.ray_cast(mu.Vector((co[i_] + u_ * 0.002).tolist()), mu.Vector(u_.tolist()), 0.12)[0] is not None
            stub[i_] = hit and q_[i_] < 0.062 and (skin or n_ @ u_ > 0.2) or (not hit and (skin and d_[i_] > -0.022 or dc < 0.09 and d_[i_] > -0.045))
        rm = rm | stub
        prof[:] = 0.150 * L; print(f'handswap {side} round wrist: sculpted wrist off {int(stub.sum())}')
    cut |= rm
    f_ = FIT.get(side) or {}
    fit = np.clip([float(f_.get(k, 0) or 0) for k in ('along', 'thumb', 'back')], -0.6, 0.6) * L
    # v2.46 every size from 0.01 to 2 (Miguel: "all the way down to 1% and up to 200%")
    size = float(np.clip(float(f_.get('size', 1) or 1), 0.01, 2.0))
    # v2.20 the cuff's own width (where it sits in the sleeve) and length (from the wrist back into the sleeve)
    # v2.34 the width goes down to 0.1 (Rebel Forge: a slim cuff inside the guard)
    cuffw = float(np.clip(float(f_.get('cuffSize', 1) or 1), 0.01, 2.0)); cuffl = float(np.clip(float(f_.get('cuffLen', 1) or 1), 0.01, 2.0))
    # v2.49 Rebels with the glove on the forearm line (ALIGN): the cuff stays inside the sleeve whatever its width (2.46), so a
    # cuff slimmer than its own width only left a thin rod inside the sleeve, seen through a notch in it (#262's right
    # bracer, its cuff at 10 % from the wrist-joint gloves): the cuff keeps at least its own width, held inside the wall
    if ALIGN and cuffw < 1.0: print(f'handswap {side}: cuff width x{cuffw:.2f} -> x1.00 (the glove is on the forearm line)'); cuffw = 1.0
    if ROUNDW: cuffl *= 2.6; ccol = col; off_in = -ROUNDW * x
    else: off_in = 0.0
    thumb_ax = -y if side == 'Left' else y     # the left glove is mirrored: its thumb is on -y
    if f_: print(f'handswap {side} hand fit: along {fit[0]:+.3f} thumb {fit[1]:+.3f} back {fit[2]:+.3f} size x{size:.2f} cuff x{cuffw:.2f} cuff length x{cuffl:.2f}')
    plan[side] = dict(W=W + off_in + off[0] * y + off[1] * z + fit[0] * x + fit[1] * thumb_ax + fit[2] * z, x=x, y=y, z=z, L=L * size, girth=girth, bend=bend, col=col, ccol=ccol, prof=prof, mirror=(side == 'Left'), cuffw=cuffw, cuffl=cuffl,
                      W0=W + off[0] * y + off[1] * z, L0=L)
    print(f'handswap {side}: hand length {L:.3f} (reach {reach:.3f}, forearm {fore:.3f}) wrist girth {girth:.3f} (raw {girth_raw:.3f}) '
          f'sleeve end {bend:+.3f} verts removed {int(rm.sum())} glove colour {np.round(col, 3).tolist()}')

# ---- remove the generated hands ----
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
OWNH = os.environ.get('FORGE_OWN_HAND') == '1'; oldb_ = bm.edges.layers.int.new('oldb') if OWNH else None
if OWNH:
    for e in bm.edges: e[oldb_] = int(e.is_boundary)
bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.nonzero(cut)[0]], context='VERTS')
# v2.8 remove the crumbs of the old hand the cut leaves behind (fingertip shards floating next to the new glove, #4 V2):
# small loose pieces out past the wrist
bm.verts.ensure_lookup_table(); seen = set(); crumbs = []
for v0 in bm.verts:
    if v0.index in seen: continue
    comp = [v0]; stack = [v0]; seen.add(v0.index)
    while stack and len(comp) < 400:
        a_ = stack.pop()
        for e in a_.link_edges:
            b_ = e.other_vert(a_)
            if b_.index not in seen: seen.add(b_.index); comp.append(b_); stack.append(b_)
    if len(comp) >= 400 or stack: continue
    c = np.mean([np.array((Bw @ v.co)[:]) for v in comp], 0)
    for pl in plan.values():
        rel_ = c - pl['W0']; t_ = rel_ @ pl['x']
        if -0.01 < t_ < 1.6 * pl['L0'] and np.linalg.norm(rel_ - t_ * pl['x']) < 0.8 * pl['L0']:
            crumbs += comp; break
if crumbs: bmesh.ops.delete(bm, geom=list(set(crumbs)), context='VERTS')
print('handswap hand crumbs removed', len(set(crumbs)))
# v2.6 close the openings the cut leaves at the end of the sleeve / arm guard: from outside, an open end showed the
# dark inside of the shell around a bare wrist (#1555). The caps take the rim's material and texture.
_cap_px = {}
def _cap_pixels(mi):
    # the base colour texture of a material as a float array (rows from the bottom, as Blender's UVs), or None
    if mi in _cap_px: return _cap_px[mi]
    arr = None
    try:
        m_ = me.materials[mi]
        for n_ in m_.node_tree.nodes:
            if n_.type == 'BSDF_PRINCIPLED':
                ln_ = n_.inputs['Base Color'].links
                if ln_ and ln_[0].from_node.type == 'TEX_IMAGE' and ln_[0].from_node.image is not None:
                    im_ = ln_[0].from_node.image; w_, h_ = im_.size
                    if w_ and h_:
                        arr = np.empty(w_ * h_ * im_.channels, np.float32); im_.pixels.foreach_get(arr)
                        arr = arr.reshape(h_, w_, im_.channels)[:, :, :3]
                break
    except Exception as e_:
        print('handswap cap texture not read', e_); arr = None
    _cap_px[mi] = arr; return arr
uvL = bm.loops.layers.uv.active
edges = []
for e in bm.edges:
    if not e.is_boundary: continue
    c = np.array((Bw @ e.verts[0].co)[:])
    if any(np.linalg.norm(c - pl['W0']) < 0.9 * pl['L0'] for pl in plan.values()): edges.append(e)
if OWNH:
    # v2.62 the new villagers: only the openings the cut made are closed. The other open edges here are texture seams, and
    # closing those laid slivers over the sleeve (Flint's forearm, Corwin's cuff: the longer hand reaches further up it)
    left = set(edges); keep_ = []
    while left:
        e0 = left.pop(); grp = [e0]; st = [e0]
        while st:
            for v_ in st.pop().verts:
                for e2 in v_.link_edges:
                    if e2 in left: left.discard(e2); grp.append(e2); st.append(e2)
        if any(not e_[oldb_] for e_ in grp): keep_ += grp
    print(f'handswap openings: {len(keep_)} of {len(edges)} open edges are the cut\'s'); edges = keep_
n0 = len(bm.faces)
# v2.49 ALIGN: the glove sits inside the guard, so an open end shows round it; a sleeve end of more than 64 edges stayed
# open (#262's right bracer in the worker's run, its cut a little longer there than in a local run)
res = bmesh.ops.holes_fill(bm, edges=edges, sides=256 if ALIGN else 64) if edges else {'faces': []}
for f in res['faces']:
    nb = [l.link_loop_radial_next.face for l in f.loops if l.link_loop_radial_next.face is not f]
    if nb: f.material_index = max(set(x.material_index for x in nb), key=[x.material_index for x in nb].count); f.smooth = True
    if uvL is not None:
        for l in f.loops:
            other = [ol for ol in l.vert.link_loops if ol.face is not f]
            if other: l[uvL].uv = other[0][uvL].uv
        # v2.35 Chumpz / Saints: the rim's UVs come from several texture islands, so across the cap the texture ran
        # through the atlas (orange / blue shards in the cuff once the wrist moved to the narrow forearm, Pengu): the
        # whole cap takes one rim point's UV (the one nearest the rim's middle UV), one colour of the rim
        # v2.47 Rebels with the glove on the forearm line (ALIGN) too: the glove sits inside the guard now, so the cap's
        # ring between the glove and the guard is in sight (#898: red / blue shards from below in the flip kick)
        if (SPECIES or ALIGN) and len(f.loops) > 2:
            uvs = np.array([l[uvL].uv[:] for l in f.loops]); k = int(np.argmin(np.linalg.norm(uvs - np.median(uvs, 0), axis=1)))
            # v2.48 Rebels: the rim's middle UV can sit on another part of the texture (#262's right bracer: a lilac
            # ring round the glove, from the front). The cap is the inside of the sleeve's end: it takes a dark colour of
            # the rim itself (the rim point at the darkest tenth of the rim's colours), like the shade inside an opening
            if ALIGN:
                px = _cap_pixels(f.material_index)
                if px is not None:
                    hh_, ww_ = px.shape[:2]
                    tx = px[np.clip((uvs[:, 1] % 1.0 * hh_).astype(int), 0, hh_ - 1), np.clip((uvs[:, 0] % 1.0 * ww_).astype(int), 0, ww_ - 1)]
                    lum = tx[:, 0] * 0.2126 + tx[:, 1] * 0.7152 + tx[:, 2] * 0.0722
                    k = int(np.argsort(lum)[int(0.1 * (len(lum) - 1))])
            for l in f.loops: l[uvL].uv = uvs[k]
print('handswap sleeve-end caps', len(res['faces']), 'from boundary edges', len(edges))
bm.to_mesh(me); bm.free(); me.update()
# v2.21 NPCs: what is left of the arm at the wrist (sleeve / arm guard end) rides the forearm only. Its leftover hand
# weights twisted it with the hand (~100 deg in talking): the rim pinched in and the cuff showed outside it. v2.46 Rebels too.
if CUFFB:
    moved = 0
    for side in ('Left', 'Right'):
        hg_ = {g.index for g in body.vertex_groups if g.name == P + side + 'Hand' or g.name.startswith(P + side + 'Hand') and g.name[len(P + side + 'Hand'):][:1].isupper()}
        fg_ = body.vertex_groups.get(P + side + 'ForeArm') or body.vertex_groups.new(name=P + side + 'ForeArm')
        add = {}
        for v in me.vertices:
            w = sum(g.weight for g in v.groups if g.group in hg_)
            if w > 0: add[v.index] = w
        for gi in hg_: body.vertex_groups[gi].remove(list(add))
        for vi, w in add.items(): fg_.add([vi], w, 'ADD')
        moved += len(add)
    print('handswap NPC: sleeve verts off the hand onto the forearm', moved)
# v2.46 Rebels: no part of the glove inside the sleeve / arm guard stands outside its surface, in any move. The cuff
# followed the guard's cross-section at the wrist (70 % of its points per angle), so where the guard dips in (quilting, a
# plate's edge) it came through in patches; 2.45 hid them by giving the cuff the guard's colour (#898: up to 18 mm proud,
# ~100 points, in every move). On the forearm's line a flap showed dark on #898's right guard, and the cuff turns with the
# hand's twist inside a sleeve that does not. Inside the sleeve every glove point now keeps within a circle round the
# glove's own axis 2.5 mm smaller than the nearest arm wall at its depth (36 rays a mm): round, so no twist brings it out.
CUFF_IN = None
if ALIGN:
    from mathutils.bvhtree import BVHTree
    B3 = Bw.to_3x3(); wv = [Bw @ v.co for v in me.vertices]; polys = []
    for p_ in me.polygons:
        c_ = np.array((Bw @ p_.center)[:]); n_ = np.array((B3 @ p_.normal)[:]); nn = float(np.linalg.norm(n_))
        for pl in plan.values():
            if np.linalg.norm(c_ - pl['W0']) < 0.16 and (nn < 1e-9 or abs(n_ @ pl['x']) / nn < 0.7):   # not the end caps
                polys.append(list(p_.vertices)); break
    if polys: CUFF_IN = BVHTree.FromPolygons(wv, polys)
    print('handswap glove kept inside the sleeve: arm faces', len(polys))

# ---- one glove per side ----
gme, J = glove.build()
GW = glove.weights(gme, J)
G = np.array([v.co[:] for v in gme.vertices])
mat = bpy.data.materials.new('Glove'); mat.use_nodes = True
bsdf = mat.node_tree.nodes['Principled BSDF']
col = np.mean([plan[s]['col'] for s in plan], 0)            # both hands the same colour
import os as _hos
if _hos.environ.get('FORGE_GLOVE_RGB'): col = np.array([float(v) for v in _hos.environ['FORGE_GLOVE_RGB'].split(',')])   # NPC override (sRGB 0-1)
lin = srgb2lin(col)
bsdf.inputs['Base Color'].default_value = (*lin.tolist(), 1.0); bsdf.inputs['Roughness'].default_value = 0.62
bsdf.inputs['Metallic'].default_value = 0.0
me.materials.append(mat); gmi = len(me.materials) - 1
cmat = bpy.data.materials.new('GloveCuff'); cmat.use_nodes = True
cb_ = cmat.node_tree.nodes['Principled BSDF']
ccol = np.mean([plan[s]['ccol'] for s in plan], 0)
if ROUNDW: ccol = col                             # v2.81 one arm, one colour (a glove colour picked in the Hands panel too)
if _hos.environ.get('FORGE_CUFF_RGB'): ccol = np.array([float(v) for v in _hos.environ['FORGE_CUFF_RGB'].split(',')])
cb_.inputs['Base Color'].default_value = (*srgb2lin(ccol).tolist(), 1.0); cb_.inputs['Roughness'].default_value = 0.62 if ROUNDW else 0.7
me.materials.append(cmat); cmi = len(me.materials) - 1
print('handswap cuff colour', np.round(ccol, 3).tolist())

HAND_FIX = {}   # v2.27 species: side -> the hand bone's rest turn before it was put on the glove's axis
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
eb = arm.data.edit_bones; Ai = Aw.inverted()
for side, pl in plan.items():
    s = pl['L'] / 0.95; M = np.stack([pl['x'], pl['y'], pl['z']], 1)
    def world(p, pl=pl, s=s, M=M):
        p = np.array(p, float).copy()
        if pl['mirror']: p[1] = -p[1]
        return pl['W'] + M @ (p * s)
    pl['world'] = world
    for f, (pts, r) in J.items():
        for i in range(1, 5):
            b = eb.get(P + side + 'Hand' + f + str(i))
            if b is None: continue
            b.use_connect = False
            hd = world(pts[i - 1]); tl = world(pts[i]) if i < 4 else world(pts[3]) + (world(pts[3]) - world(pts[2])) * 0.35
            b.head = Ai @ mu.Vector(hd.tolist()); b.tail = Ai @ mu.Vector(tl.tolist())
            b.align_roll(Ai.to_3x3() @ mu.Vector(pl['z'].tolist()))
    # v2.21 NPCs: the hand turns about the middle of its own glove, not the generated wrist joint (up to 4 cm off it on
    # the Shogun: the glove and cuff swung round the joint when the hand twisted, ~100 deg in talking), and a cuff bone at
    # the same point under the forearm carries the cuff: it follows only the hand's twist (cufftwist.py), never its bend
    if CUFFB:   # v2.46 Rebels too
        hb_ = eb[P + side + 'Hand']; hb_.use_connect = False
        sh_ = Ai @ mu.Vector(pl['W'].tolist()) - hb_.head; hb_.head += sh_; hb_.tail += sh_
        cb_ = eb.get(P + side + 'ForeArmCuff') or eb.new(P + side + 'ForeArmCuff')   # along the sleeve (the glove's x), not the hand bone (9-13 deg off it)
        cb_.head = hb_.head.copy(); cb_.tail = hb_.head + (Ai.to_3x3() @ mu.Vector(pl['x'].tolist())).normalized() * (0.5 * hb_.length)
        cb_.align_roll(Ai.to_3x3() @ mu.Vector(pl['z'].tolist()))
        cb_.parent = eb[P + side + 'ForeArm']; cb_.use_connect = False; cb_.use_deform = True
        print(f'handswap {side}: hand pivot moved {sh_.length * 100:.1f} cm to the glove, cuff bone added')
        # v2.27 Chumpz / Saints: their hand bone came from the sculpted hand, which hangs 18-23 deg toward the palm (and
        # 6-16 to a side). The clips line that bone up with the actor's hand, so the glove, built along the forearm, came
        # out bent back by as much (palms to the floor). The hand bone is turned onto the glove's axis here (the shortest
        # turn, so its roll comes along) and every clip re-keyed below to keep its pose: the glove points where the
        # sculpted hand did. Rebel villagers' hand bones already run along the glove (0-2 deg).
        if SPECIES:
            R0 = hb_.matrix.to_3x3().normalized(); h0 = hb_.y_axis.normalized(); z0 = hb_.z_axis.normalized(); ln = hb_.length
            xa = (Ai.to_3x3() @ mu.Vector(pl['x'].tolist())).normalized(); D3 = h0.rotation_difference(xa)
            hb_.tail = hb_.head + xa * ln; hb_.align_roll(D3 @ z0)
            HAND_FIX[side] = R0
            print(f'handswap {side}: hand bone turned {math.degrees(h0.angle(xa)):.1f} deg onto the glove axis')
bpy.ops.object.mode_set(mode='OBJECT')

bm = bmesh.new(); bm.from_mesh(me)
dl = bm.verts.layers.deform.verify()
for side, pl in plan.items():
    gb = bmesh.new(); gb.from_mesh(gme)
    if pl['mirror']: bmesh.ops.reverse_faces(gb, faces=list(gb.faces))
    base = len(bm.verts)
    vmap = {}
    s_ = pl['L'] / 0.95; tgt = 1.0 * pl['girth']; n_in = 0
    rim_ = float(pl['bend'] - (pl['W'] - pl['W0']) @ pl['x']); wall_c = {}; ring_c = {}
    def ring(kb, pl=pl, ring_c=ring_c):
        # the arm wall's distance from the glove's axis at this depth (1 mm steps) in 36 directions, None where none
        if kb not in ring_c:
            o = mu.Vector((pl['W'] + (kb / 1000.0) * pl['x']).tolist()); r = []
            for j in range(36):
                th_ = 2 * math.pi * j / 36; d3 = math.cos(th_) * pl['y'] + math.sin(th_) * pl['z']
                h_ = CUFF_IN.ray_cast(o, mu.Vector(d3.tolist()), 0.12)
                r.append(h_[3] if h_[0] is not None else None)
            ring_c[kb] = r
        return ring_c[kb]
    def wall_at(t_, wall_c=wall_c):
        # the nearest arm wall round the glove's axis at this depth (1 mm steps, 36 directions); None where the sleeve has
        # ended on more than a third of the way round (past the rim)
        kb = int(round(t_ * 1000))
        if kb not in wall_c:
            hits = [h for h in ring(kb) if h is not None]
            wall_c[kb] = min(hits) if len(hits) >= 24 else None
        return wall_c[kb]
    # the wall just inside the sleeve's end: the cuff past the end stays this narrow (a loose / short sleeve ending before
    # the wrist, #4's left bandage: the cuff stood out of it as a lip)
    rimw = None
    if CUFF_IN is not None:
        for k_ in range(1, 9):
            rimw = wall_at(rim_ - 0.001 * k_)
            if rimw is not None: break
    # v2.48 a ring with the wall a little under two thirds of the way round between full rings (#262's right bracer: a
    # notch at 3 mm, full rings either side, in the worker's run only; 23 directions of 36): the glove stood out at full
    # width in that one ring, a spike in the notch with a ragged lip below. Such a ring keeps the glove within the nearer
    # full wall either side (or a nearer wall it still meets)
    hole = {}
    if CUFF_IN is not None:
        kr_ = int(round((rim_ + 0.004) * 1000)); full_ = [q for q in range(kr_ - 60, kr_) if wall_at(q / 1000.0) is not None]
        for q in range(full_[0] + 1, full_[-1]) if full_ else ():
            if wall_at(q / 1000.0) is None:
                # v2.49 the wall it has (the nearest of its own hits); only a ring with almost none takes the full ring before
                # it (toward the elbow). 2.48 took the tighter of the full rings either side, and the ring past the gap can be a
                # stub of the sculpted wrist inside the end (#262's right bracer: 17.6 mm against the bracer's 24): the glove
                # pinched there in a narrow neck
                own_ = [h for h in ring(q) if h is not None]; lo_ = max(z for z in full_ if z < q)
                hole[q] = min(own_) if len(own_) >= 4 else wall_at(lo_ / 1000.0)
        if hole: print(f'handswap {side}: wall gaps between full rings at {sorted(hole)} mm (rim {rim_ * 1000:.1f})')
    # v2.48 and when such a gap is at the sleeve's end, the end is ragged (teeth): from that first ring to the last tooth
    # the glove keeps within the nearest wall it meets (it was free under the teeth past the gap), stepping down no
    # steeper than 45 deg, then takes its own width back past the last tooth: at once when that is a small step (up to
    # 5 mm, hidden by the sleeve's end as at a clean rim), else over 10 mm (#262: 14 -> 33 mm), so no shelf shows
    rag = None
    kr0_ = int(round(rim_ * 1000))
    if CUFF_IN is not None and any(kr0_ - 12 <= q <= kr0_ + 4 for q in hole):
        full = lambda k: sum(h is not None for h in ring(k)) >= 24
        k = kr0_ - 12
        while k > kr0_ - 30 and not full(k): k -= 1
        if full(k):
            while k < kr0_ + 15 and full(k + 1): k += 1
            ka = k + 1; ref = ring(k); hs = [h for h in ref if h is not None]; A0 = min(hs); far = max(hs)
            limj = [(h if h is not None else far) * 1.5 + 0.005 for h in ref]   # the same sleeve, not a cape or a hip
            Araw = {}; kb_ = k; gap = 0; q = ka
            while q <= kr0_ + 15:
                # v2.49 a tooth is the sleeve's own end: hits well inside the last full ring's wall are something inside the
                # opening (a stub of the sculpted wrist, #262), not a tooth, and narrowed the glove to it (a pinched neck)
                cons = [h for j, h in enumerate(ring(q)) if h is not None and A0 - 0.002 <= h <= limj[j]]
                if len(cons) >= 4: kb_ = q; gap = 0; Araw[q] = min(A0, min(cons))
                else:
                    gap += 1
                    if gap >= 2: break
                q += 1
            if kb_ - ka >= 1:
                A = {z: wall_at(z / 1000.0) for z in range(k - 25, ka)}
                for z in range(ka, kb_ + 1):
                    vs = [Araw[y] for y in (z - 1, z, z + 1) if y in Araw]
                    A[z] = min(vs) if vs else A0
                As = {}
                for z in A:
                    As[z] = None if A[z] is None else min(A[y] + abs(z - y) / 1000.0 for y in A if A[y] is not None)
                r0_ = 0.158 * s_; lb_ = As[kb_] - 0.0025
                gb_ = (lb_ + 0.005) / r0_ if r0_ - lb_ > 0.005 else None
                rag = dict(ka=ka, kb=kb_, A=As, gb=gb_)
                print(f'handswap {side}: ragged sleeve end {ka}..{kb_} mm (rim {rim_ * 1000:.1f}): glove within {lb_ * 1000:.1f} mm at the last tooth' + (f', grows back from {gb_:.2f} of its width' if gb_ else ''))
    tw = {}
    for v in gb.verts:
        p = np.array(v.co[:], float); cuffpt = p[0] < 0
        if p[0] < 0:   # the cuff: round, and as wide as the Rebel's own wrist, so no gap shows when the wrist bends
            rad = np.linalg.norm(p[1:]) * s_
            k = float(np.clip(-p[0] / 0.07, 0, 1))
            a1 = -p[1] if pl['mirror'] else p[1]
            b_ = int((np.arctan2(p[2], a1) + np.pi) / (2 * np.pi) * len(pl['prof'])) % len(pl['prof'])
            tg = 0.97 * pl['prof'][b_] * pl['cuffw']
            if rad > 1e-6: p[1:] *= (1 - k) + k * (tg / rad)
            p[0] *= pl['cuffl']
        wp = pl['world'](p)
        if ALIGN: tw[v.index] = float((wp - pl['W']) @ pl['x'])
        if CUFF_IN is not None and rag is not None:
            # v2.48 the ragged end (above): within the wall through the teeth, then the glove's own width back
            t_ = float((wp - pl['W']) @ pl['x']); kq = int(round(t_ * 1000)); tb = rag['kb'] / 1000.0
            ca = pl['W'] + t_ * pl['x']; d_ = wp - ca; r_ = float(np.linalg.norm(d_))
            if kq <= rag['kb']:
                rt = rag['A'][kq] if kq in rag['A'] else wall_at(t_)
                if rt is None and cuffpt: rt = rimw
                if rt is not None:
                    lim = rt - 0.0025
                    if r_ > lim and r_ > 1e-6: wp = ca + d_ / r_ * max(0.35 * r_, lim); n_in += 1
            elif rag['gb'] is not None and t_ < tb + 0.010:
                # the glove's own cross-section, scaled from its width at the last tooth back to its own (smoothstep), so
                # it neither steps out under a tooth nor squeezes the palm
                u_ = (t_ - tb) / 0.010; u_ = u_ * u_ * (3 - 2 * u_); wp = ca + d_ * (rag['gb'] + (1 - rag['gb']) * u_); n_in += 1
            elif cuffpt and rimw is not None:
                lim = rimw - 0.0025
                if r_ > lim and r_ > 1e-6: wp = ca + d_ / r_ * max(0.35 * r_, lim); n_in += 1
        elif CUFF_IN is not None:
            # round about the glove's own axis (the cuff bone turns about it with the hand's twist) and no wider than the
            # nearest wall at its depth, so no twist brings any of it through the sleeve
            t_ = float((wp - pl['W']) @ pl['x'])
            if t_ < rim_ + 0.004 or (cuffpt and rimw is not None):
                rt = (hole.get(int(round(t_ * 1000))) or wall_at(t_)) if t_ < rim_ + 0.004 else rimw
                # where the sleeve's ragged end leaves no wall round more than a third of the way (the last mm or so before
                # and after the end), the cuff keeps the wall just inside the end: #4's left bandage left a row of cuff
                # points at full width there, a thin ring 1-6 mm proud of the bandage
                if rt is None and cuffpt: rt = rimw
                if rt is not None:
                    ca = pl['W'] + t_ * pl['x']; d_ = wp - ca; r_ = float(np.linalg.norm(d_)); lim = rt - 0.0025
                    if r_ > lim and r_ > 1e-6: wp = ca + d_ / r_ * max(0.35 * r_, lim); n_in += 1
        nvv = bm.verts.new(Bi @ mu.Vector(wp.tolist())); vmap[v.index] = nvv
    if CUFF_IN is not None: print(f'handswap {side}: glove points pulled inside the sleeve {n_in}')
    bm.verts.index_update()
    for f in gb.faces:
        # the cuff's colour (the sleeve's) only inside the sleeve: where the sleeve ends before the cuff's seam (#4's left
        # bandage, 9 mm short of the wrist) the glove's own colour starts at the sleeve's end, not a pale ring past it
        cf = np.mean([G[v.index, 0] for v in f.verts]) < -0.012 and (not ALIGN or np.mean([tw[v.index] for v in f.verts]) < rim_ - 0.002)
        try: nf = bm.faces.new([vmap[v.index] for v in f.verts]); nf.material_index = cmi if cf else gmi; nf.smooth = True
        except ValueError: pass
    gb.free()
    gid = {}
    for k in GW:
        n = P + side + ('Hand' if k == 'Hand' else 'Hand' + k)
        g = body.vertex_groups.get(n) or body.vertex_groups.new(name=n); gid[k] = g.index
    fore = (body.vertex_groups.get(P + side + 'ForeArm') or body.vertex_groups.new(name=P + side + 'ForeArm')).index
    cuffg = (body.vertex_groups.get(P + side + 'ForeArmCuff') or body.vertex_groups.new(name=P + side + 'ForeArmCuff')).index if CUFFB else None
    # v2.46 Rebels: the blend into the hand starts 2 mm before the sleeve's end (it started 2 mm behind the wrist joint,
    # 6-7 mm inside #898's guards, so that much of the glove swung out through the guard as the wrist bent), at most 7 mm
    # further out than before (a glove moved up into the sleeve keeps bending at its wrist, not mid-palm)
    g0 = -0.01
    if ALIGN: g0 = float(np.clip((pl['bend'] - (pl['W'] - pl['W0']) @ pl['x']) / s_ - 0.01, -0.01, 0.02))
    for i, v in vmap.items():
        for k, w in GW.items():
            if w[i] > 0.01: v[dl][gid[k]] = float(w[i])
        gx = G[i, 0]
        if CUFFB:
            # v2.21 the cuff rides its bone alone (no hand, no thumb share: it moved up to 10 cm against the sleeve in
            # talking); the glove's wrist blends from it into the hand over the first ~1.5 cm
            tc = float(np.clip((gx - g0) / 0.07, 0, 1)); c = 1 - tc * tc * (3 - 2 * tc)
            if c > 0:
                d_ = v[dl]
                if gx < 0:
                    fs = 0.0
                    for k in GW:
                        if k != 'Hand' and gid[k] in d_: fs += d_[gid[k]]; del d_[gid[k]]
                    d_[gid['Hand']] = d_.get(gid['Hand'], 0.0) + fs
                for g_ in list(d_.keys()): d_[g_] = d_[g_] * (1 - c)
                d_[cuffg] = c
        elif gx < 0:                    # the cuff blends into the forearm so it stays in the sleeve when the wrist bends
            t = float(np.clip(-gx / 0.14, 0, 0.85)); hw = v[dl].get(gid['Hand'], 0.0)
            if hw > 0: v[dl][gid['Hand']] = hw * (1 - t); v[dl][fore] = hw * t
bm.to_mesh(me); bm.free(); me.update()
print('handswap gloves added, verts', len(me.vertices))

# ---- hand poses in every clip ----
FIST = {'jab', 'cross_punch', 'hook_punch', 'elbow_punch', 'punch_combo', 'front_kick', 'side_kick', 'roundhouse_kick',
        'crescent_kick', 'hurricane_kick', 'flip_kick', 'spin_flip_kick', 'fight_idle', 'hit_reaction', 'jump_run'}
OPEN = {'cartwheel', 'get_up', 'knockdown', 'backflip', 'front_flip'}
# NPC gestures (village villagers): open palms for waves / claps / calls, a talking hand for speech, the index out to point
OPEN |= {'waving', 'wave_short', 'clapping', 'rallying', 'bow'}
if os.environ.get('FORGE_NPC'): FIST |= {'run'}   # v2.71 NPCs run with closed hands (Miguel)
TALK = {'talking', 'talking2', 'yelling', 'shake_no', 'nod_yes', 'look_around', 'idle_looking'}
POSE = {   # degrees about the finger's own X axis (negative closes toward the palm): [seg1, seg2, seg3]
    'fist':    {'Index': (-88, -95, -50), 'Middle': (-90, -95, -50), 'Ring': (-90, -95, -50), 'Pinky': (-90, -95, -50), 'Thumb': (None, -25, -30)},
    'relaxed': {'Index': (-14, -22, -14), 'Middle': (-18, -26, -16), 'Ring': (-22, -30, -18), 'Pinky': (-26, -34, -20), 'Thumb': (None, -10, -10)},
    'open':    {'Index': (-4, -6, -4), 'Middle': (-4, -6, -4), 'Ring': (-4, -6, -4), 'Pinky': (-4, -6, -4), 'Thumb': (None, -4, -4)},
    'talk':    {'Index': (-8, -12, -8), 'Middle': (-11, -15, -9), 'Ring': (-14, -18, -11), 'Pinky': (-17, -21, -12), 'Thumb': (None, -6, -6)},
    'point':   {'Index': (0, -2, -2), 'Middle': (-88, -95, -50), 'Ring': (-90, -95, -50), 'Pinky': (-90, -95, -50), 'Thumb': (None, -25, -30)},
    # v2.11 weapon moves: a hand closed round a hilt / bow grip (a fist with room for the handle)
    'grip':    {'Index': (-62, -78, -40), 'Middle': (-68, -80, -42), 'Ring': (-72, -82, -42), 'Pinky': (-76, -84, -42), 'Thumb': (None, -20, -24)},
}
# the thumb's base swings across the curled fingers (solved so the tip rests on the index/middle middle joints);
# right-hand XYZ euler degrees, the left hand mirrors Y and Z
THUMB1 = {'fist': (-8, -8, -37), 'relaxed': (-3, -2, -10), 'open': (0, 0, 0), 'grip': (-6, -6, -30), 'talk': (-2, -1, -6), 'point': (-8, -8, -37)}


def hand_pose(clip, side):
    # weapon moves (v2.11): swords are held in both hands; the bow in the left hand (the right draws the string)
    if clip.startswith('sword_') or clip.startswith('twin_'): return 'grip'
    if clip.startswith('bow_'): return 'grip' if side == 'Left' or clip in ('bow_draw', 'bow_sheathe') else 'relaxed'
    # v2.24 games pack (anim/clips_games.json): both hands round the rod / shovel / axe; the throwing hand holds the ball
    if clip in ('game_cast', 'game_reel', 'game_fish_wait', 'game_dig', 'game_chop'): return 'grip'
    if clip in ('game_throw', 'game_throw_far'): return 'grip' if side == 'Right' else 'relaxed'
    if clip in ('game_push', 'game_push_walk') or clip.startswith('dance_'): return 'open'
    if clip == 'game_cheer': return 'fist'
    # v2.30 the second set: both hands open on the ball (jump shot) and in the strokes, the dribbling hand open, a hand
    # round the bowling ball / the hammer, fists up to block, both round the rope and the sword hilt + shield handle
    if clip in ('game_shoot', 'game_swim'): return 'open'
    if clip == 'game_dribble': return 'open' if side == 'Right' else 'relaxed'
    if clip in ('game_bowl', 'game_hammer_up', 'game_hammer'): return 'grip' if side == 'Right' else 'relaxed'
    if clip == 'game_block': return 'fist'
    if clip == 'game_rope_pull' or clip.startswith('game_shield_'): return 'grip'
    if clip == 'pointing': return 'point' if side == 'Right' else 'relaxed'
    if clip in TALK: return 'talk'
    return 'fist' if clip in FIST else 'open' if clip in OPEN else 'relaxed'


def quat(pose, side, f, i):
    if f == 'Thumb' and i == 1:
        x, y, z = THUMB1[pose]
        if side == 'Left': y, z = -y, -z
        return mu.Euler((math.radians(x), math.radians(y), math.radians(z)), 'XYZ').to_quaternion()
    return mu.Quaternion((1, 0, 0), math.radians(POSE[pose][f][i - 1]))


def bags(act):
    for L in act.layers:
        for st in L.strips:
            for cb in st.channelbags: yield cb


# NPC gestures: per frame, how far the actor's index finger is curled (degrees over its three joints, 0 = straight).
# The pack's Mixamo sources carry the thumb and index only, so every finger follows the index: open -> relaxed -> fist,
# matched on the index's total bend. In 'pointing' the hand that points gets the point pose while its index is out.
CURL = [(14, 'open'), (50, 'relaxed'), (233, 'fist')]      # our poses' total index bend
OPEN_RAISED = {'wave_short'}   # v2.16: the raised (waving) hand is open, whatever the actor's fingers did
NPC_HANDS = {}
if os.environ.get('FORGE_NPC'):
    import json
    from scipy.spatial.transform import Rotation as Rot
    for c in json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'anim', 'clips_npc.json'))):
        src_ = os.path.join(os.environ.get('FORGE_PACK', '.'), c['file'])
        if c.get('airborne') or not src_.endswith('.npz') or not os.path.exists(src_): continue
        z = np.load(src_); nm = [str(n) for n in z['names']]; Q = z['Q']; hands = {}
        if 't0' in c or 't1' in c:   # v2.29 a window of the source (the dances): the frames the retarget took, at 30 a second
            dt_ = float(z['dt']); Q = Q[np.arange(int(c.get('t0', 0) / dt_), min(int(c.get('t1', 1e9) / dt_), len(Q) - 1) + 1, max(1, int(round(1 / (30 * dt_)))))]
        up_ = int(np.argmax(np.abs(z['rest'][nm.index('Head')] - z['rest'][nm.index('Hips')]))) if 'Head' in nm and 'Hips' in nm else 1
        for side in ('Left', 'Right'):
            ch = [side + 'Hand', side + 'HandIndex1', side + 'HandIndex2', side + 'HandIndex3']
            if not all(n in nm for n in ch): break
            R = [Rot.from_quat(Q[:, nm.index(n)]) for n in ch]
            curl = sum(np.degrees((R[k].inv() * R[k + 1]).magnitude()) for k in range(3))
            curl = np.convolve(np.pad(curl, 2, mode='edge'), np.ones(5) / 5, mode='valid')
            point = np.clip((22 - curl) / 10, 0, 1) if c['name'] == 'pointing' else np.zeros(len(curl))
            if np.ptp(curl) < 25 and not point.any(): curl = np.full(2, np.median(curl)); point = np.zeros(2)   # a steady hand: one pose (2 keys)
            if c['name'] in OPEN_RAISED and side + 'Arm' in nm and np.mean(z['P'][:, nm.index(side + 'Hand'), up_]) > np.mean(z['P'][:, nm.index(side + 'Arm'), up_]) + 0.05:
                curl = np.full(2, float(CURL[0][0])); point = np.zeros(2)
            hands[side] = (curl, point)
        else:
            NPC_HANDS[c['name']] = hands


def blend(curl, point):
    # pose weights for an index bend (piecewise between the CURL anchors), then the point pose on top
    w = {}
    if curl <= CURL[0][0]: w[CURL[0][1]] = 1.0
    elif curl >= CURL[-1][0]: w[CURL[-1][1]] = 1.0
    else:
        for (c0, p0), (c1, p1) in zip(CURL, CURL[1:]):
            if c0 <= curl <= c1: t = (curl - c0) / (c1 - c0); w[p0] = 1 - t; w[p1] = t; break
    w = {k: round(v * (1 - point) * 64) / 64 for k, v in w.items()}
    if point > 0: w['point'] = 1 - sum(w.values())
    return w


def quat_mix(w, side, f, i):
    if f == 'Thumb' and i == 1:
        e = sum(np.array(THUMB1[p_]) * v for p_, v in w.items())
        if side == 'Left': e[1], e[2] = -e[1], -e[2]
        return mu.Euler(tuple(math.radians(x) for x in e), 'XYZ').to_quaternion()
    return mu.Quaternion((1, 0, 0), math.radians(sum(POSE[p_][f][i - 1] * v for p_, v in w.items())))


n_act = n_live = 0
for act in bpy.data.actions:
    f0, f1 = act.frame_range
    live = NPC_HANDS.get(act.name)
    for cb in bags(act):
        for fc in list(cb.fcurves):
            if any(('Hand' + f) in fc.data_path for f in FING): cb.fcurves.remove(fc)
        for side in ('Left', 'Right'):
            if live and side in live:
                curl, point = live[side]; nf = int(f1 - f0) + 1
                if len(curl) == 2: ws = {0: blend(float(curl[0]), 0.0)}; ws[nf - 1] = ws[0]; keep = [0, nf - 1]
                else:
                    ws = [blend(float(curl[min(k, len(curl) - 1)]), float(point[min(k, len(point) - 1)])) for k in range(nf)]
                    keep = [k for k in range(nf) if k in (0, nf - 1) or ws[k] != ws[k - 1] or ws[k] != ws[k + 1]]
            for f in FING:
                for i in range(1, 4):
                    bn = P + side + 'Hand' + f + str(i)
                    if bn not in arm.pose.bones: continue
                    fcs = [cb.fcurves.new(f'pose.bones["{bn}"].rotation_quaternion', index=ci, group_name=bn) for ci in range(4)]
                    if live and side in live:
                        qs = [quat_mix(ws[k], side, f, i) for k in keep]
                        for ci in range(4):
                            fcs[ci].keyframe_points.add(len(keep)); fcs[ci].keyframe_points.foreach_set('co', np.c_[np.array(keep, float) + f0, [q[ci] for q in qs]].ravel())
                            for kp in fcs[ci].keyframe_points: kp.interpolation = 'LINEAR'
                        continue
                    q = quat(hand_pose(act.name, side), side, f, i)
                    for ci in range(4):
                        fcs[ci].keyframe_points.add(2); fcs[ci].keyframe_points.foreach_set('co', [f0, q[ci], f1, q[ci]])
        n_act += 1; n_live += bool(live)
for pb in arm.pose.bones:
    if any(('Hand' + f) in pb.name for f in FING): pb.rotation_mode = 'QUATERNION'
print('handswap hand poses written to clips', n_act, '| following the mocap fingers', n_live)
# v2.27 species: the turned hand bones keep every clip's hand pose (rest' @ basis' = rest @ basis, so basis' = K @ basis;
# a quaternion product is linear in the keys, so the frames between keys are unchanged too)
for side, R0 in HAND_FIX.items():
    bn = P + side + 'Hand'; K = (arm.data.bones[bn].matrix_local.to_3x3().normalized().inverted() @ R0).to_quaternion(); nk = 0
    for act in bpy.data.actions:
        for cb in bags(act):
            fcs = [cb.fcurves.find(f'pose.bones["{bn}"].rotation_quaternion', index=i) for i in range(4)]
            if not all(fcs): continue
            frames = sorted({round(kp.co[0], 4) for fc in fcs for kp in fc.keyframe_points}); vals = []
            for fr in frames:
                q = K @ mu.Quaternion([fc.evaluate(fr) for fc in fcs])
                if vals and vals[-1].dot(q) < 0: q.negate()
                vals.append(q)
            for fc in fcs: cb.fcurves.remove(fc)
            for i in range(4):
                fc = cb.fcurves.new(f'pose.bones["{bn}"].rotation_quaternion', index=i, group_name=bn)
                fc.keyframe_points.add(len(frames)); fc.keyframe_points.foreach_set('co', [x for fr, q in zip(frames, vals) for x in (fr, q[i])])
                for kp in fc.keyframe_points: kp.interpolation = 'LINEAR'
                fc.update()
            nk += 1
    print(f'handswap {side}: hand keys kept on the turned bone in {nk} clips (K {math.degrees(K.angle):.1f} deg)')
if CUFFB:
    import cufftwist   # v2.21 the cuff bones' twist keys (baked again after the NPC arm steps)
    print('handswap cuff twist keys', cufftwist.bake(arm))
bpy.ops.wm.save_as_mainfile(filepath=dst)
