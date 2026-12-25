# tools/arrival/sherwood_score.py: the score of Sherwood's first-visit film (assets/village-arrival.js FILMS.sherwood), 38.2 s
# of suspense cut to the heist (Miguel, Dec 24: "it should be a suspenseful music", then "more suspenseful"): no tune, no
# major chord; two notes a half step apart that keep coming closer.
#   0 the castle (sub, a cluster that swells) · 4 on the wall (a clock, a heart, D-Eb closing in, strings sliding up without end)
#   8.5 everything stops · 8.86 THE COIN · 9.05 he turns (stabs) · 10 the Sheriff (a wall of low brass)
#   11.9 the chase (sixteenths climbing a half step at a time) · 17.1 the ferns: the heart, a held breath, boots going by
#   20 home, still looking back · 23 the captain (low, unresolved) · 28.45 one long rise with the sun · 31.4 the title · 36.8 the walk
# The deep drums are cut from the site's own Hub opening score (assets/audio/music/hub-opening.mp3, made with recorded
# instruments); the rest is worked out here with numpy. Another film timing needs this again: keep the two together.
# Usage: afconvert -f WAVE -d LEI16@44100 ../../assets/audio/music/hub-opening.mp3 hub.wav
#        python3 sherwood_score.py out.wav hub.wav [level]   then node wav2mp3.mjs out.wav ../../assets/audio/music/arrive-sherwood.mp3 192
# (numpy: this Mac's is Blender's, /Applications/Blender.app/Contents/Resources/5.1/python/bin/python3.13)
import sys, wave
import numpy as np
SR = 44100; DUR = 38.2; N = int(SR * DUR); rng = np.random.default_rng(1193); TAU = 2 * np.pi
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
def fade(d, a, r): t = T(d); return np.minimum(1, t / a) * np.minimum(1, np.maximum(0, d - t) / r)
def low(t, f, d, v, trem=0): put(t, section(hz(f), d, fade(d, .05, .1) * v, 8, .002, trem=trem, noise=.05), 1, 0, .3)
def stab(t, v, hi=0): # the whole section, bows down hard, half steps on top of each other
    for f in ('Eb5', 'E5', 'Bb5', 'B5', 'F6')[hi:]: d = .34; put(t, section(hz(f), d, np.minimum(1, T(d) / .004) * np.exp(-T(d) / .13) * v, 14, .001, players=5, noise=.22), 1, float(rng.uniform(-.5, .5)), .8)
def braam(t, d, v):
    for f, a in (('D1', .9), ('D2', 1), ('A2', .6), ('Eb3', .55), ('D3', .6)): put(t, brass(hz(f), d, v * a, .02, d * .55, 13), 1, float(rng.uniform(-.4, .4)), .7)
    boom(t, v * 1.1)
def climb(t0, d, f, octs, v, trem=14): # strings that slide up and up: three octaves at once, the top fading as the bottom comes in
    t = T(d); u = t / d
    for k in range(3): g = np.clip((k + u) / 3, 0, 1); put(t0, section(hz(f) * 2 ** k, d, np.sin(np.pi * g) ** 1.5 * v * (.25 + .75 * u) * np.minimum(1, (d - t) / .015), 5, .003, slide=hz(f) * 2 ** (k + octs * u), trem=trem, noise=.08), 1, 0, .5)
# ── 0: the castle ──
put(0, section(hz('D1') * 1.0, 8.5, curve(8.5, [(0, 0), (1.6, .5), (4, .42), (8.2, .75), (8.44, .6), (8.5, 0)]), 11, .002, noise=.03), .7, 0, .2)
put(0, air(8.5, [(0, 0), (2.4, .05), (4, .02), (8.3, .06), (8.5, 0)], 120, 700), 1, 0, .4)
for f, a in (('D3', .15), ('Eb3', .13), ('A3', .07), ('Bb3', .07)): put(.4, section(hz(f), 3.6, curve(3.6, [(0, 0), (1.5, a * .5), (3.35, a * 2.3), (3.6, 0)]), 4, .002, trem=9, noise=.05), 1, 0, .7)
put(1.05, bell(hz('D2') * 1.02, 5), .16, -.2, 1.2); put(1.05, bell(hz('Ab3'), 3), .05, .3, 1.3)
put(3.1, rise(.88, .22), 1, 0, .4)
# ── 4: on the wall ──
boom(4.0, .5)
t = 4.0; gap = .5
while t < 8.4: put(t, tick(), .16 + .05 * (t - 4), .4 * (-1) ** int(t * 7), .3); t += gap; gap = max(.125, gap * .925) # (a clock that runs faster and faster)
t = 4.05; gap = .92
while t < 8.35: put(t, heart(), .55 + .09 * (t - 4), 0, .05); t += gap; gap *= .9
t = 4.5; gap = .95; k = 0
while t < 8.2: f = 'Eb2' if k % 2 else 'D2'; low(t, f, min(.42, gap * .8), .5 + .08 * (t - 4)); put(t, HIT, .10 + .04 * (t - 4), 0, .5); t += gap; gap *= .84; k += 1
climb(4.3, 4.16, 'D3', .75, .34, 12)
for f, a in (('A5', .05), ('Bb5', .05), ('Eb6', .03)): put(4.2, section(hz(f), 4.3, curve(4.3, [(0, 0), (2, a), (4.2, a * 3.2), (4.3, 0)]), 2.2, .002, trem=15, noise=.1), .8, 0, .7)
stab(6.9, .1, 2)
# ── 8.5: nothing. The coin lands at 8.86, bounces at 9.28 and 9.70, rattles down ──
put(8.86, coin(.42), 1, .1, .7); put(9.279, coin(.22), 1, .02, .6); put(9.698, coin(.12, .8), 1, -.03, .5)
for i in range(7): put(9.86 + .055 * i * (1 - .05 * i), coin(.05 * .8 ** i, .3), 1, -.05, .4)
for i, v in ((0, .5), (1, .36), (2, .42), (3, .5)): stab(9.06 + i * .22, v) # (he has heard it)
d = .92; u = T(d) / d; put(9.07, section(hz('D2'), d, u ** 2 * .7 * np.minimum(1, (d - T(d)) / .02), 9, .002, slide=hz('D2') * 2 ** (u * 7 / 12), trem=17), 1, 0, .3); put(9.1, rise(.9, .4), 1, 0, .3)
# ── 10: the Sheriff ──
braam(10.0, 1.7, .8); stab(10.0, .4); put(10.0, HIT, .8, 0, .5)
for i in range(6): put(10.75 + i * (.2 - .008 * i), HIT, .2 + .09 * i, 0, .3)
put(10.9, rise(1., .5), 1, 0, .3); climb(10.6, 1.3, 'D3', .6, .5, 17)
# ── 11.9: the chase, 160 beats a minute; it climbs a half step at a time ──
s16 = 60 / 160 / 4; n = int(round((17.1 - 11.9) / s16)); boom(11.9, 1.1); step = n / 4
cell = (0, 0, 1, 0, 12, 0, 1, 0, 0, 0, 1, 0, 6, 0, 13, 12)
for i in range(n):
    t = 11.9 + i * s16; k = int(i // step); f = hz('D2') * 2 ** ((cell[i % 16] + k) / 12); acc = 1. if i % 4 == 0 or cell[i % 16] > 5 else .6; up = .7 + .3 * i / n
    put(t, spic(f, .09, acc), .66 * acc * up, -.15, .18); put(t, spic(f * 2, .08, acc), .34 * acc * up, .3, .22)
    if i % 2 == 0: put(t, tick(), .13 + .1 * i / n, .5 * (-1) ** (i // 2), .2)
    if i % 16 in (0, 3, 6, 10, 12, 14) and i: put(t, HIT, (.62 if i % 16 in (0, 6, 12) else .4) * up, .15 * (-1) ** i, .25)
    if i % 16 == 0 and i: boom(t, .5)
for k in range(4): t = 11.9 + k * step * s16; braam(t, 1.1, .3 + .07 * k) if k else None; stab(t + s16 * 6, .2 + .07 * k, 1); stab(t + s16 * 9, .16 + .07 * k, 1)
climb(12.2, 4.85, 'D4', 1.2, .5, 16); put(16.1, rise(.98, .5), 1, 0, .3)
# ── 17.1: down in the ferns. The heart, a held breath, boots from the left to the right ──
put(17.1, HIT, .55, 0, 1.)
t = 17.3; gap = .5
while t < 19.9: put(t, heart(), .95, 0, .04); t += gap; gap *= 1.1
for f, a in (('B5', .045), ('C6', .045), ('F6', .02)): put(17.15, section(hz(f), 2.8, curve(2.8, [(0, 0), (.4, a), (1.3, a * 2.6), (2.0, a * 1.4), (2.8, 0)]), 2, .0015, trem=13, noise=.12), 1, 0, .8)
put(17.2, section(hz('D1'), 2.8, curve(2.8, [(0, 0), (.4, .5), (1.4, .8), (2.8, .2)]), 10, .002, noise=.02), .6, 0, .2)
put(17.5, section(hz('Eb2'), 2.0, curve(2., [(0, 0), (.9, .3), (2., 0)]), 5, .002, slide=hz('Eb2') * 2 ** (-T(2.) / 2 / 12), noise=.04), 1, 0, .4)
def boot(): t = T(.16); return np.sin(TAU * (72 * t + .9 * (1 - np.exp(-t / .012)))) * np.exp(-t / .035) + .35 * band(rng.normal(0, 1, len(t)), 500, 2600) * np.exp(-t / .014)
for k in range(3):
    for i in range(14): t = 17.25 + k * .13 + i * .19; near = np.exp(-((t - 18.35 - k * .35) / .6) ** 2); put(t, boot(), .34 * near + .02, float(np.clip((t - 18.4 - k * .35) * 1.1, -.9, .9)), .35)
# ── 20: home, still looking back ──
for i in range(30): t = 20.0 + i * .1; q = 1 - i / 34; put(t, spic(hz('D2') if i % 8 not in (3, 6) else hz('Eb2'), .1, .8), .42 * q, -.1, .3); put(t, tick(), .1 * q, .4 * (-1) ** i, .3) if i % 2 == 0 else None
for t, v in ((20.0, .45), (20.8, .32), (21.6, .24), (22.4, .16)): put(t, HIT, v, 0, .5)
# ── 23: the captain. Low and unresolved, room for the words ──
put(22.8, section(hz('D2'), 6.0, curve(6., [(0, 0), (.8, .26), (4.6, .24), (6., .36)]), 4.5, .002, noise=.02), 1, 0, .4)
for t, f, d, v in ((23.1, 'A2', 1.7, .2), (24.7, 'Bb2', 1.8, .22), (26.4, 'A2', 1.3, .22), (27.6, 'G#2', 1.1, .26)): put(t, section(hz(f), d, fade(d, .25, .35) * v, 4.5, .005, players=5, noise=.03), 1, -.1, .6)
for t in (23.3, 24.7, 26.1, 27.5): put(t, heart(), .36, 0, .1)
for t in (24.0, 26.9): put(t, bell(hz('D3') * 1.01, 3), .045, .3, 1.3)
# ── 28.45: one long rise with the sun ──
R0, R1 = 28.4, 31.3; d = R1 - R0
for f, a in (('D2', .5), ('A2', .34), ('D3', .3), ('F3', .22), ('E4', .16), ('A4', .14)): put(R0, section(hz(f), d, (T(d) / d) ** 1.7 * a * np.minimum(1, (d - T(d)) / .03), 6, trem=10), 1, 0, .6)
climb(R0 + .4, d - .42, 'D3', 1., .4, 15); put(R1 - 1.3, rise(1.28, .5), 1, 0, .4)
t = R0 + .3; gap = .42
while t < R1 - .05: u = (t - R0) / d; put(t, HIT, .1 + .55 * u ** 1.5, .2 * (-1) ** int(t * 11), .4); t += gap; gap = max(.09, gap * .87)
# ── 31.35: the title. Dark and wide ──
braam(31.35, 2.6, .85); boom(31.35, 1.); put(31.35, HIT, .8, 0, .6)
for f, a in (('D3', .3), ('A3', .3), ('F4', .28), ('A4', .22), ('E5', .16)): put(31.35, section(hz(f), 2.7, fade(2.7, .04, .5) * a, 7, trem=0), 1, 0, .7)
for f, a in (('Bb1', .6), ('Bb2', .4), ('F3', .32), ('A3', .3), ('D4', .28), ('E4', .2)): put(33.9, section(hz(f), 2.5, fade(2.5, .1, .5) * a, 6), 1, 0, .7)
boom(33.9, .6)
for i in range(24): put(31.35 + i * .1875, spic(hz('D2') if i < 14 else hz('Bb1'), .12, 1. if i % 4 == 0 else .6), .4 * (1 - i / 40), -.1, .3)
put(35.1, rise(1.1, .2), 1, 0, .4)
# ── 36.2: over his shoulder ──
boom(36.2, .95)
for f, a in (('D2', .5), ('A2', .36), ('D3', .3), ('G3', .22), ('A3', .22)): put(36.2, section(hz(f), 2.0, fade(2., .03, 1.4) * a, 5), 1, 0, .7)
put(36.2, bell(hz('D3') * 1.01, 3), .08, .1, 1.2)
# ── the hall, then the level ──
L = int(2.4 * SR); ir = np.stack([band(rng.normal(0, 1, L), 90, 5200) * np.exp(-T(2.4)[:L] / .55) for _ in range(2)], 1); ir[:int(.018 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum(0)); M = 1 << int(np.ceil(np.log2(len(wet) + L)))
rev = np.stack([np.fft.irfft(np.fft.rfft(wet[:, c], M) * np.fft.rfft(ir[:, c], M), M)[:len(wet)] for c in (0, 1)], 1)
a, b = int(8.42 * SR), int(8.86 * SR); gate = np.ones(len(rev)); gate[a:b] = np.linspace(1, .12, b - a); gate[b:int(9.2 * SR)] = np.linspace(.12, 1, int(9.2 * SR) - b); y = ((dry + .5 * rev * gate[:, None])[:N]); y = band(y, 28, 15000)
y[-int(.7 * SR):] *= np.linspace(1, 0, int(.7 * SR))[:, None] ** 1.4; y *= float(sys.argv[3] if len(sys.argv) > 3 else .74); y = np.where(np.abs(y) > .55, np.sign(y) * (.55 + .27 * np.tanh((np.abs(y) - .55) / .27)), y)
w = wave.open(sys.argv[1], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype('<i2').tobytes()); w.close()
for p, q in ((0, 4), (4, 6.5), (6.5, 8.45), (8.55, 8.84), (8.86, 9.05), (9.05, 10), (10, 11.9), (11.9, 14.5), (14.5, 17), (17.2, 20), (20, 22.8), (23, 28.3), (28.4, 31.3), (31.35, 33.8), (33.9, 36), (36.2, 38)): z = y[int(p * SR):int(q * SR)]; print(p, 'dB', round(float(20 * np.log10(np.sqrt((z ** 2).mean()) + 1e-9)), 1), 'peak', round(float(np.abs(z).max()), 2))
