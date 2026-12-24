# tools/arrival/sherwood_score.py: the score of Sherwood's first-visit film (assets/village-arrival.js FILMS.sherwood), 30.4 s
# of suspense cut to the heist (Miguel, Dec 24: "it should be a suspenseful music ... very cinematic"):
#   0 the castle at night (a far bell, a low drone) · 4 on the wall (ticking, a heartbeat, a cello creeping by half steps)
#   7.6 his face · 8.5 everything stops · 8.86 THE COIN on the stones, its bounces · 9.2 the strings slide up
#   10 the chase (drums, low strings in sixteenths, brass) · 15.6 down in the ferns: only the heart, a thread of strings, boots going by
#   18.2 the title · 22 the morning after (a lute, a warm chord under the captain's line) · 27.1 into the walk
# The deep drums are cut from the site's own Hub opening score (assets/audio/music/hub-opening.mp3, made with recorded
# instruments); the rest is worked out here with numpy. Another film timing needs this again: keep the two together.
# Usage: afconvert -f WAVE -d LEI16@44100 ../../assets/audio/music/hub-opening.mp3 hub.wav
#        python3 sherwood_score.py out.wav hub.wav [level]   then node wav2mp3.mjs out.wav ../../assets/audio/music/arrive-sherwood.mp3 192
# (numpy: this Mac's is Blender's, /Applications/Blender.app/Contents/Resources/5.1/python/bin/python3.13)
import sys, wave
import numpy as np
SR = 44100; DUR = 30.4; N = int(SR * DUR); rng = np.random.default_rng(1193); TAU = 2 * np.pi
NN = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
def hz(s): b = NN[s[0]] + (1 if '#' in s else -1 if 'b' in s else 0); return 440 * 2 ** ((b + 12 * (int(s[-1]) + 1) - 69) / 12)
dry = np.zeros((N + 3 * SR, 2)); wet = np.zeros((N + 3 * SR, 2))
def put(t, x, vol=1., pan=0., send=.3):
    i = int(round(t * SR)); x = np.asarray(x)[:len(dry) - i]
    L = x * vol if x.ndim == 2 else np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * vol
    dry[i:i + len(L)] += L; wet[i:i + len(L)] += L * send
def T(d): return np.arange(int(d * SR)) / SR
def band(x, lo, hi): F = np.fft.rfft(x, axis=0); q = np.fft.rfftfreq(len(x), 1 / SR); g = 1 / (1 + (q / hi) ** 6) * (1 - 1 / (1 + (q / max(lo, 1)) ** 6)); return np.fft.irfft(F * (g if x.ndim == 1 else g[:, None]), len(x), axis=0)
def curve(d, pts): return np.interp(T(d), [p[0] for p in pts], [p[1] for p in pts])
# ── instruments ──
def section(f, d, vol, bright=5., vib=.0045, slide=None, trem=0., noise=.03, players=7):
    """a string section in stereo: players each a little out of tune and time, bow noise; vol, bright: numbers or curves over d"""
    t = T(d); n = len(t); out = np.zeros((n, 2)); V = vol if np.ndim(vol) else np.full(n, float(vol)); Br = bright if np.ndim(bright) else np.full(n, float(bright)); bed = band(rng.normal(0, 1, n), 1500, 6500)
    for p in range(players):
        det = 1 + rng.normal(0, .0022); wob = np.interp(t, np.linspace(0, d, max(3, int(d * 3))), rng.normal(0, .0011, max(3, int(d * 3)))); fr = (np.full(n, f) if slide is None else slide) * det * (1 + wob + vib * np.sin(TAU * rng.uniform(4.7, 5.9) * t + rng.uniform(0, 6)))
        ph = TAU * np.cumsum(fr) / SR; y = np.zeros(n)
        for k in range(1, 30):
            fk = f * k
            if fk > 7500: break
            body = .7 + .9 * np.exp(-((fk - 300) / 130) ** 2) + .8 * np.exp(-((fk - 700) / 240) ** 2) + .6 * np.exp(-((fk - 2500) / 800) ** 2); y += np.sin(k * ph + rng.uniform(0, 6)) * body / k * np.exp(-k / Br)
        if trem: r = trem * rng.uniform(.93, 1.07); y *= .45 + .55 * np.abs(np.sin(np.pi * r * t + rng.uniform(0, 3))) ** .7
        a = (p / (players - 1) - .5) * 1.5; out += np.stack([y * np.cos((a + 1) * np.pi / 4), y * np.sin((a + 1) * np.pi / 4)], 1)
    out = out / players / 1.6 + (bed * noise)[:, None]; return out * V[:, None]
def spic(f, d=.13, hard=1.):  # one short, off-the-string stroke of the low strings
    t = T(d + .12); y = section(f, d + .12, np.minimum(1, t / .006) * np.exp(-np.maximum(0, t - .03) / (d * .42)), 5 + 5 * hard, .001, players=4, noise=.10 * hard); return y
def brass(f, d, vol=1., a=.05, r=.2, top=9.):  # low brass: it opens as it swells
    t = T(d); e = np.minimum(1, t / a) * np.minimum(1, np.maximum(0, (d - t) / r)); Br = 1.2 + top * e * (.45 + .55 * np.exp(-t / .5)); out = np.zeros(len(t))
    for p in range(4):
        ph = TAU * np.cumsum(f * (1 + rng.normal(0, .0018)) * (1 + .003 * np.sin(TAU * 4.6 * t + p) * np.minimum(1, t))) / SR
        for k in range(1, 24):
            if f * k > 6000: break
            out += np.sin(k * ph + rng.uniform(0, .6)) / k ** .7 * np.exp(-k / Br)
    return out / 9 * e * vol
def pluck(f, d=2., bright=.45):
    P = max(8, int(SR / f)); n = int(d * SR * 1.02) + 2 * P; b = rng.uniform(-1, 1, P); k = 1 + int((1 - bright) * 9); b = np.convolve(np.tile(b, 3), np.ones(k) / k, 'same')[P:2 * P]; b = b - np.roll(b, int(P * .18)); b -= b.mean(); out = []; g = .5 ** (P / SR / (.45 * (220 / f) ** .5))
    for _ in range(n // P + 1): out.append(b); b = g * (.5 * b + .5 * np.roll(b, 1))
    y = np.concatenate(out); y = np.interp(np.arange(int(d * SR)) * f / (SR / (P + .5)), np.arange(len(y)), y); return y / (np.abs(y).max() + 1e-9) * np.minimum(1, np.linspace(d * 8, 0, len(y)))
def heart(v=1.): t = T(.5); s = lambda t0, a, f: np.where(t >= t0, np.sin(TAU * (f * (t - t0) + 1.3 * (1 - np.exp(-np.maximum(0, t - t0) / .03)))) * np.exp(-np.maximum(0, t - t0) / .075) * a, 0); return v * (s(0, 1, 46) + s(.19, .72, 41))
def tick(v=1.): t = T(.07); return v * (band(rng.normal(0, 1, len(t)), 1800, 5200) * np.exp(-t / .006) * 2 + .5 * np.sin(TAU * 1180 * t) * np.exp(-t / .012))
def bell(f, d): t = T(d); return sum(a * np.sin(TAU * f * r * t + r) * np.exp(-t / (d * q)) for r, a, q in ((.5, .5, .42), (1, .8, .32), (1.19, .55, .26), (1.5, .3, .2), (2, .6, .2), (2.74, .32, .12), (3.76, .22, .08), (5.4, .12, .05))) * np.minimum(1, t / .004)
def coin(v, d=1.5): t = T(d); return v * sum(a * np.sin(TAU * f * t + f) * np.exp(-t / q) for f, a, q in ((2093, .28, .16), (3140, .8, .42), (4870, 1, .36), (6910, .7, .24), (9230, .45, .14), (11800, .25, .08))) * np.minimum(1, t / .0006)
def air(d, pts, lo, hi): return np.stack([band(rng.normal(0, 1, int(d * SR)), lo, hi) for _ in range(2)], 1) * curve(d, pts)[:, None]
def rise(d, v): t = T(d); u = t / d; x = rng.normal(0, 1, len(t)); return sum(band(x, 300 * 2 ** k, 600 * 2 ** k) * np.exp(-((u * 4.2 - k) / 1.1) ** 2) for k in range(5)) * u ** 2.2 * v
w = wave.open(sys.argv[2]); hub = np.frombuffer(w.readframes(w.getnframes()), '<i2').reshape(-1, 2) / 32768.
def onset(at):  # the drum's exact start near a second of the Hub score
    a = int((at - .12) * SR); x = np.abs(hub[a:a + int(.3 * SR)]).max(1); return a + int(np.argmax(x > .35 * x.max())) - 60
def cut(at, d, speed=1.): i = onset(at); y = hub[i:i + int(d * speed * SR) + 2]; m = int(d * SR); q = np.arange(m) * speed; y = np.stack([np.interp(q, np.arange(len(y)), y[:, c]) for c in (0, 1)], 1); y = y / np.abs(y).max(); y[:40] *= np.linspace(0, 1, 40)[:, None]; return y * np.exp(-T(d) / (d * .38))[:, None]
BOOM, HIT = cut(4.0, 2.2, .8), cut(12.4, .7, 1.); LOW = lambda v=1.: v * np.sin(TAU * (34 * T(2.2) + 3.2 * (1 - np.exp(-T(2.2) / .06)))) * np.exp(-T(2.2) / .7)
def boom(t, v): put(t, BOOM, v, 0, .5); put(t, LOW(), v * .55, 0, .15)
# ── 0: the castle ──
put(0, air(8.6, [(0, 0), (2, .035), (6, .025), (8.35, .05), (8.5, 0), (8.6, 0)], 180, 900), 1, 0, .4)
put(0, section(hz('D2') / 2, 8.5, curve(8.5, [(0, 0), (1.4, .5), (7.4, .42), (8.2, .62), (8.42, .5), (8.5, 0)]), 7, .002, noise=.02), .62, 0, .25)
put(.6, section(hz('D3'), 7.9, curve(7.9, [(0, 0), (2.2, .16), (3.4, .1), (6.6, .16), (7.7, .34), (7.9, 0)]), 3.2, noise=.02), .6, 0, .5)
put(.95, bell(hz('D4') * .98, 4.2), .13, -.25, 1.1); put(2.75, bell(hz('D4') * .98, 3.6), .085, -.25, 1.2); boom(.05, .34)
for f, v in (('A5', .06), ('A#5', .05)): put(2.2, section(hz(f), 6.3, curve(6.3, [(0, 0), (1.7, v), (3.8, v * .8), (5.3, v * 1.7), (6.2, v * 3), (6.3, 0)]), 2.6, .003, trem=13, noise=.08), .8, 0, .7)
# ── 4: on the wall ──
boom(4.0, .3)
for i in range(18): put(4 + i * .25, tick(), .10 + .008 * i + (.07 if i % 4 == 0 else 0), .35 * (-1) ** i, .35)
for t in (4.0, 5.0, 6.0, 6.85, 7.6, 8.2): put(t, heart(), .5 + .05 * (t - 4), 0, .06)
for t, f, d, v in ((4.45, 'D3', .8, .3), (5.2, 'Eb3', .85, .36), (6.0, 'D3', .5, .3), (6.45, 'C#3', .95, .4), (7.35, 'D3', .4, .36), (7.7, 'Eb3', .78, .5)): put(t, section(hz(f), d, np.minimum(1, T(d) / .12) * np.minimum(1, (d - T(d)) / .14) * v, 5, players=4, noise=.05), 1, 0, .45)
put(6.9, brass(hz('Ab2'), .7, .16, .3, .3, 4), 1, .1, .5) # (the guard turns his back)
# ── 8.5: nothing. Then the coin: it lands at 8.86, bounces at 9.28, 9.70, rattles down ──
put(8.86, coin(.36), 1, .1, .55); put(9.279, coin(.2), 1, .02, .5); put(9.698, coin(.11, .8), 1, -.03, .5)
for i in range(7): put(9.86 + .055 * i * (1 - .05 * i), coin(.05 * .8 ** i, .3), 1, -.05, .4)
put(8.9, section(hz('D6'), 1.1, curve(1.1, [(0, 0), (.3, .05), (1.02, .16), (1.1, 0)]), 2.2, .002, trem=15, noise=.1), .7, 0, .6)
for f, g in (('D3', 'D4'), ('Ab3', 'Ab4'), ('Eb4', 'Eb5')): d = .82; u = T(d) / d; put(9.18, section(hz(f), d, u ** 1.8 * .42 * np.minimum(1, (d - T(d)) / .02), 7, .004, slide=hz(f) * (hz(g) / hz(f)) ** (u ** 1.5), trem=16, noise=.08), 1, 0, .4) # (he has heard it)
put(9.1, rise(.9, .3), 1, 0, .3)
# ── 10: the chase, 150 beats a minute ──
s16 = .1; boom(10, 1.)
line = [('D2', 'D2', 'D3', 'D2', 'F2', 'D2', 'Ab2', 'D2'), ('D2', 'D2', 'D3', 'D2', 'G2', 'D2', 'Ab2', 'A2'), ('D2', 'D2', 'D3', 'D2', 'F2', 'D2', 'Ab2', 'D2'), ('Bb1', 'Bb1', 'Bb2', 'Bb1', 'D2', 'Bb1', 'F2', 'E2')]
for i in range(55):
    t = 10 + i * s16; f = line[(i // 8) % 4][i % 8]; up = .75 + .25 * min(1, i / 40); acc = 1. if i % 4 == 0 else .62
    put(t, spic(hz(f), .11, acc), .62 * acc * up, -.1, .22); put(t, spic(hz(f) * 2, .09, acc), .26 * acc * up, .25, .25)
    if i % 2 == 0: put(t, tick(), .11, .5 * (-1) ** (i // 2), .2)
for bar in range(7):
    t = 10 + bar * .8
    for o, v, sp in ((0, .85, 0), (.3, .4, 1), (.4, .62, 0), (.6, .36, 1), (.7, .5, 1)):
        if t + o < 15.5 and not (bar == 0 and o == 0): put(t + o, HIT if sp == 0 else HIT[::1][:int(.4 * SR)], v * .62, -.2 if sp else .1, .3)
boom(12.8, .8); boom(14.4, .55)
for t, f, d, v in ((10.8, 'D3', .35, .4), (11.2, 'F3', .35, .42), (11.6, 'Ab3', 1.1, .55), (12.8, 'D3', .3, .5), (13.2, 'F3', .3, .5), (13.6, 'A3', .3, .55), (14.0, 'Bb3', .7, .62), (14.8, 'A3', .72, .66)): put(t, brass(hz(f), d, v, .03, .12, 10), 1, -.15, .4); put(t, brass(hz(f) / 2, d, v * .7, .03, .12, 7), 1, .15, .3)
for f in ('D5', 'Eb5'): put(12.8, section(hz(f), 2.75, curve(2.75, [(0, .04), (2.6, .2), (2.75, 0)]), 4, .004, trem=14, noise=.08), .8, 0, .5)
put(14.6, rise(.95, .28), 1, 0, .3)
# ── 15.6: down in the ferns. The heart; a thread of strings; boots from the left to the right ──
put(15.56, HIT, .5, 0, .8)
for t in (15.75, 16.4, 17.0, 17.55): put(t, heart(), .82, 0, .05)
for f, v in (('A5', .05), ('Bb5', .045), ('E6', .02)): put(15.7, section(hz(f), 2.5, curve(2.5, [(0, 0), (.5, v), (1.7, v * 1.2), (2.42, v * 3.2), (2.5, 0)]), 2.2, .002, trem=12, noise=.1), .9, 0, .7)
put(15.7, section(hz('D2') / 2, 2.5, curve(2.5, [(0, 0), (.5, .3), (2.4, .5), (2.5, 0)]), 6, .002, noise=.02), .5, 0, .2)
def boot(): t = T(.16); return np.sin(TAU * (72 * t + .9 * (1 - np.exp(-t / .012)))) * np.exp(-t / .035) + .35 * band(rng.normal(0, 1, len(t)), 500, 2600) * np.exp(-t / .014)
for k in range(3):
    for i in range(12): t = 15.85 + k * .13 + i * .19; near = np.exp(-((t - 16.75 - k * .28) / .55) ** 2); put(t, boot(), .3 * near + .02, float(np.clip((t - 16.8 - k * .28) * 1.1, -.9, .9)), .35)
put(17.2, rise(1., .42), 1, 0, .35); d = 1.; u = T(d); put(17.2, section(hz('D3'), d, u ** 2 * .4 * np.minimum(1, (d - u) / .015), 6, slide=hz('A2') * 2 ** (u * 5 / 12), trem=15), 1, 0, .4)
# ── 18.2: Sherwood ──
boom(18.2, 1.25); put(18.2, HIT, .7, 0, .5)
for f, v in (('D2', .62), ('A2', .5), ('D3', .55), ('F3', .4), ('A3', .36)): put(18.2, brass(hz(f), 1.75, v, .03, .35, 9), 1, rng.uniform(-.4, .4), .55)
for f, v in (('Bb1', .55), ('F2', .42), ('Bb2', .45), ('D3', .42), ('F3', .36)): put(19.85, brass(hz(f), 1.0, v, .05, .2, 7), 1, rng.uniform(-.4, .4), .55)
for f, v in (('C2', .55), ('G2', .42), ('C3', .45), ('E3', .4), ('G3', .34)): put(20.75, brass(hz(f), 1.05, v, .05, .5, 7), 1, rng.uniform(-.4, .4), .6)
for t, f, d, v in ((18.2, 'D4', .84, .42), (19.0, 'A4', .85, .5), (19.8, 'Bb4', .5, .5), (20.25, 'A4', .52, .46), (20.72, 'G4', .5, .44), (21.18, 'E4', .95, .4)): put(t, section(hz(f), d, np.minimum(1, T(d) / .06) * np.minimum(1, (d - T(d)) / .1) * v, 7, players=8), 1, 0, .6); put(t, section(hz(f) * 2, d, np.minimum(1, T(d) / .08) * np.minimum(1, (d - T(d)) / .1) * v * .5, 4.5), 1, 0, .6)
boom(19.85, .62); boom(20.75, .55)
for i in range(16): put(18.2 + i * .2, spic(hz('D2') if i < 8 else hz('Bb1') if i < 12 else hz('C2'), .12, .7), .34, -.1, .3)
# ── 22: the morning after. A lute, a warm low chord, room for the words ──
for t, ch in ((22.1, ('D2', 'A2', 'F#3')), (24.6, ('G2', 'D3', 'B3'))):
    for f in ch: put(t, section(hz(f), 2.9, curve(2.9, [(0, 0), (.7, .13), (2.1, .12), (2.9, 0)]), 3, players=6, noise=.02), 1.35, 0, .5)
for i, f in enumerate(('D3', 'A3', 'D4', 'F#4', 'E4', 'A3', 'G2', 'D3', 'B3', 'D4', 'A3', 'D4')): put(22.2 + i * .4, pluck(hz(f), 2.2), .3, -.25 + .05 * (i % 6), .5)
put(26.2, rise(.9, .12), 1, 0, .4); put(26.2, section(hz('A3'), .9, curve(.9, [(0, 0), (.85, .3), (.9, 0)]), 5, trem=14), .8, 0, .5)
# ── 27.1: over his shoulder ──
boom(27.1, .7)
for i in range(10): put(27.1 + i * .13, spic(hz(('D2', 'D2', 'A2', 'D2', 'D3', 'D2', 'A2', 'D2', 'C3', 'D2')[i]), .11, 1. if i % 4 == 0 else .6), .42, -.1, .25)
for t, f, d, v in ((27.1, 'D4', .4, .36), (27.5, 'A4', .4, .42), (27.9, 'C5', .5, .44), (28.4, 'D5', 1.7, .46)): e = np.minimum(1, T(d) / .05) * np.minimum(1, (d - T(d)) / (.9 if d > 1 else .1)); put(t, section(hz(f), d, e * v, 6), 1, 0, .6); put(t, section(hz(f) / 2, d, e * v * .7, 6), 1, 0, .5)
boom(28.4, .8)
for f, v in (('D2', .42), ('A2', .32), ('D3', .34), ('A3', .2)): put(28.4, brass(hz(f), 1.6, v, .05, 1.1, 6), 1, rng.uniform(-.4, .4), .6)
# ── the hall, then the level ──
L = int(2.4 * SR); ir = np.stack([band(rng.normal(0, 1, L), 90, 5200) * np.exp(-T(2.4)[:L] / .55) for _ in range(2)], 1); ir[:int(.018 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum(0)); M = 1 << int(np.ceil(np.log2(len(wet) + L)))
rev = np.stack([np.fft.irfft(np.fft.rfft(wet[:, c], M) * np.fft.rfft(ir[:, c], M), M)[:len(wet)] for c in (0, 1)], 1)
a, b = int(8.42 * SR), int(8.86 * SR); gate = np.ones(len(rev)); gate[a:b] = np.linspace(1, .12, b - a); gate[b:int(9.2 * SR)] = np.linspace(.12, 1, int(9.2 * SR) - b); y = ((dry + .5 * rev * gate[:, None])[:N]); y = band(y, 28, 15000)
y[-int(.7 * SR):] *= np.linspace(1, 0, int(.7 * SR))[:, None] ** 1.4; y *= float(sys.argv[3] if len(sys.argv) > 3 else .74); y = np.where(np.abs(y) > .55, np.sign(y) * (.55 + .27 * np.tanh((np.abs(y) - .55) / .27)), y)
w = wave.open(sys.argv[1], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype('<i2').tobytes()); w.close()
for p, q in ((0, 4), (4, 7.6), (7.6, 8.45), (8.55, 8.84), (8.86, 9.2), (9.2, 10), (10, 12.8), (12.8, 15.5), (15.7, 17.2), (17.2, 18.2), (18.2, 20), (20, 21.8), (22.2, 27), (27.1, 29.3)): z = y[int(p * SR):int(q * SR)]; print(p, 'dB', round(float(20 * np.log10(np.sqrt((z ** 2).mean()) + 1e-9)), 1), 'peak', round(float(np.abs(z).max()), 2))
