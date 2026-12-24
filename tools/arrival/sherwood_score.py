# tools/arrival/sherwood_score.py: the score of Sherwood's first-visit film (assets/village-arrival.js), 15.1 s, original music
# cut to the same shots as the others (score.py): A 0-4.4 the valley under its title, B 4.4 the great oak, C 7.2 the
# captain's line (thin: a lute and a held chord), D 12.2 over the shoulder, the last chord rings past 14.2.
# The instruments are worked out here from nothing (numpy only: plucked strings, a tin whistle, a fiddle, held strings, a hand
# drum, a stone-hall echo), so it runs without fluidsynth or a soundfont.
# Usage: python3 sherwood_score.py out.wav [level]   then node wav2mp3.mjs out.wav ../../assets/audio/music/arrive-sherwood.mp3
import sys, wave
import numpy as np
SR = 44100; DUR = 15.1; N = int(SR * DUR); rng = np.random.default_rng(1193)
NN = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
def hz(s): b = NN[s[0]] + (1 if '#' in s else 0); return 440 * 2 ** ((b + 12 * (int(s[-1]) + 1) - 69) / 12)
dry = np.zeros((N + SR, 2)); wet = np.zeros((N + SR, 2))
def put(t, x, vol, pan=0., send=.3):
    i = int(t * SR); x = x[:len(dry) - i]; L = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * vol; dry[i:i + len(x)] += L; wet[i:i + len(x)] += L * send
def smooth(x, k): return np.convolve(x, np.ones(k) / k, 'same') if k > 1 else x
def pluck(f, d=1.8, bright=.5, mute=0.):  # a plucked gut string (Karplus-Strong, a period at a time, then tuned by resampling)
    P = max(8, int(SR / f)); n = int(d * SR * 1.02) + 2 * P; b = smooth(rng.uniform(-1, 1, P), 1 + int((1 - bright) * 9)); pk = int(P * .18); b = b - np.roll(b, pk); b -= b.mean(); out = []; g = .5 ** (P / SR / (.42 * (220 / f) ** .5 * (1 - .75 * mute)))
    for _ in range(n // P + 1): out.append(b); b = g * (.5 * b + .5 * np.roll(b, 1))
    y = np.concatenate(out); real = SR / (P + .5); y = np.interp(np.arange(int(d * SR)) * f / real, np.arange(len(y)), y); y *= np.minimum(1, np.linspace(d * 12, 0, len(y))); return y / (np.abs(y).max() + 1e-9)
def env(n, a, r): t = np.arange(n) / SR; return np.minimum(1, t / a) * np.minimum(1, np.maximum(0, (n / SR - t) / r))
def bowed(f, d, a=.08, r=.18, vib=.005, dark=5., det=0.):  # a bowed string: harmonics that fall off, a wooden body, a little vibrato
    n = int(d * SR); t = np.arange(n) / SR; ph = 2 * np.pi * np.cumsum(f * (1 + det) * (1 + vib * np.minimum(1, t / .35) * np.sin(2 * np.pi * 5.4 * t + rng.uniform(0, 6)))) / SR; y = np.zeros(n)
    for k in range(1, 26):
        fk = f * k
        if fk > 9000: break
        body = 1 + 1.3 * np.exp(-((fk - 480) / 160) ** 2) + 1.1 * np.exp(-((fk - 1150) / 300) ** 2) + .8 * np.exp(-((fk - 2700) / 700) ** 2); y += np.sin(k * ph + rng.uniform(0, 6)) * body / k * np.exp(-k / dark)
    return y / (np.abs(y).max() + 1e-9) * env(n, a, r)
def held(f, d, a=.7, r=1.): return sum(bowed(f, d, a, r, .003, 3.2, q) for q in (-.0032, -.0008, .0014, .0035)) / 4
def whistle(f, d, grace=None):  # a tin whistle, with a tongued start
    n = int(d * SR); t = np.arange(n) / SR; ff = np.full(n, f)
    if grace: ff[:int(.055 * SR)] = grace; ff = smooth(ff, 500); ff[:300] = grace; ff[-600:] = f
    ph = 2 * np.pi * np.cumsum(ff * (1 + .006 * np.clip((t - .22) / .3, 0, 1) * np.sin(2 * np.pi * 5.1 * t))) / SR; br = rng.normal(0, 1, n); br = smooth(br, 4) - smooth(br, 16)
    return (np.sin(ph) + .16 * np.sin(2 * ph) + .05 * np.sin(3 * ph) + .1 * br * (1 + 4 * np.exp(-t / .02))) * env(n, .025, .07)
def drum(low=82, d=.55, snap=.5): t = np.arange(int(d * SR)) / SR; return np.sin(2 * np.pi * (low * t + 2.2 * (1 - np.exp(-t / .028)))) * np.exp(-t / (.16 * d / .55)) + snap * smooth(rng.normal(0, 1, len(t)), 6) * np.exp(-t / .018)
def shake(d=.09): t = np.arange(int(d * SR)) / SR; x = rng.normal(0, 1, len(t)); return (x - smooth(x, 5)) * np.exp(-t / .03)
def strum(t, chord, vol, up=False, step=.017, d=2.4):
    for i, c in enumerate(chord[::-1] if up else chord): put(t + i * step, pluck(hz(c), d, .62), vol, -.25 + .08 * i, .35)
D, C, G, A = ['D3', 'A3', 'D4', 'F#4', 'A4', 'D5'], ['C3', 'G3', 'C4', 'E4', 'G4', 'C5'], ['G2', 'D3', 'G3', 'B3', 'D4', 'G4'], ['A2', 'E3', 'A3', 'C#4', 'E4', 'A4']
# A: morning over the valley. A held fifth, a lute climbing, the whistle's call
for f, v in (('D2', .16), ('D3', .13), ('A3', .1)): put(0, held(hz(f), 4.9, 1.1, .7), v, rng.uniform(-.4, .4), .5)
put(2.2, held(hz('F#4'), 2.6, .9, .6), .07, .3, .6)
for i, c in enumerate(['D3', 'A3', 'D4', 'E4', 'F#4', 'A4', 'D5', 'A4', 'C3', 'G3', 'C4', 'E4', 'G4', 'C5', 'E5', 'G4']): put(.15 + i * .2625, pluck(hz(c), 2.2, .5), .17 + .004 * i, -.3 + .04 * i, .4)
for t, c, d, g in ((.7, 'A4', .5, None), (1.2, 'D5', .92, 'C5'), (2.12, 'E5', .26, None), (2.38, 'F#5', .52, 'E5'), (2.9, 'E5', .26, None), (3.16, 'C5', .5, 'D5'), (3.66, 'D5', .72, 'E5')): put(t, whistle(hz(c), d, hz(g) if g else None), .2, .18, .7)
for i in range(7): put(3.78 + i * .09, drum(96, .25, .7), .06 + .03 * i, 0, .3)
# B: the great oak. The band comes in: a jig, two bars of six at the cut
q = 1.4 / 6
for b, ch in enumerate((D, G)):
    t = 4.4 + b * 1.4; strum(t, ch, .26); strum(t + 3 * q, ch[2:], .17, True); strum(t + 5 * q, ch[2:], .13); put(t, drum(70, .7, .5), .6, 0, .3); put(t + 3 * q, drum(84, .5, .4), .42, .1, .3)
    for i in range(6): put(t + i * q, shake(), .05 + (.05 if i % 3 == 0 else 0), .5, .2)
    for i in (2, 5): put(t + i * q, drum(120, .22, .8), .2, -.1, .25)
for i, c in enumerate(['D5', 'F#5', 'A5', 'F#5', 'D5', 'A4', 'B4', 'D5', 'G5', 'F#5', 'E5', 'D5']): put(4.4 + i * q, bowed(hz(c), q * 1.12, .018, .05, .003, 7), .15 + (.05 if i % 3 == 0 else 0), -.35, .4)
for f in ('D3', 'F#3', 'A3'): put(4.4, held(hz(f), 1.6, .12, .3), .07, .2, .5)
for f in ('G2', 'D3', 'B3'): put(5.8, held(hz(f), 1.7, .12, .5), .07, .2, .5)
# C: the captain speaks. A lute alone over a soft chord
for t, ch in ((7.2, ['A2', 'E3', 'A3', 'C#4']), (9.7, ['D3', 'A3', 'D4', 'F#4'])):
    for f in ch[:3]: put(t, held(hz(f), 2.9, .5, .9), .1, rng.uniform(-.5, .5), .6)
    for i, k in enumerate((0, 2, 3, 1, 3, 2)): put(t + .05 + i * .4, pluck(hz(ch[k]), 1.8, .4), .26, -.2, .45)
put(11.2, held(hz('E4'), 1.2, .8, .15), .1, .3, .6); put(11.45, held(hz('A4'), .95, .6, .12), .09, -.3, .6)
for i in range(5): put(11.75 + i * .09, drum(92, .25, .6), .05 + .04 * i, 0, .3)
# D: off you go. One bar of the tune, then home
q = 1.3 / 6; put(12.2, drum(66, .8, .6), .75, 0, .35); strum(12.2, D, .3); strum(12.2 + 3 * q, G[1:], .24); put(12.2 + 3 * q, drum(80, .5, .4), .5, 0, .3)
for i in range(6): put(12.2 + i * q, shake(), .08, .5, .2)
for i, c in enumerate(['A5', 'F#5', 'D5', 'G5', 'E5', 'C5']): put(12.2 + i * q, whistle(hz(c), q * 1.05), .2, .2, .55); put(12.2 + i * q, bowed(hz(c) / 2, q * 1.1, .018, .05, .003, 7), .13, -.35, .4)
strum(13.5, A, .22); put(13.5, whistle(hz('E5'), .36, hz('F#5')), .2, .2, .6)
put(13.86, drum(62, .9, .5), .8, 0, .4); strum(13.86, D, .34, step=.026, d=1.3); put(13.86, whistle(hz('D5'), .95, hz('E5')), .17, .2, .8)
for f, v in (('D2', .15), ('A2', .1), ('D3', .1), ('F#3', .07), ('A3', .07)): put(13.8, held(hz(f), 1.3, .08, .8), v, rng.uniform(-.4, .4), .6)
# the echo: two seconds of a wide hall
L = int(1.9 * SR); ir = np.stack([smooth(rng.normal(0, 1, L), 5) * np.exp(-np.arange(L) / SR / .42) for _ in range(2)], 1); ir[:int(.012 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum(0)); M = 1 << int(np.ceil(np.log2(len(wet) + L)))
rev = np.stack([np.fft.irfft(np.fft.rfft(wet[:, c], M) * np.fft.rfft(ir[:, c], M), M)[:len(wet)] for c in (0, 1)], 1)
y = (dry + .55 * rev)[:N]; y -= smooth(y[:, 0], 2205)[:, None] * 0; y[-int(.45 * SR):] *= np.linspace(1, 0, int(.45 * SR))[:, None] ** 1.5
rms = np.sqrt((y ** 2).mean()); y *= float(sys.argv[2] if len(sys.argv) > 2 else .09) / rms; y = np.where(np.abs(y) > .6, np.sign(y) * (.6 + .24 * np.tanh((np.abs(y) - .6) / .24)), y)
w = wave.open(sys.argv[1], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype('<i2').tobytes()); w.close()
s = [round(float(20 * np.log10(np.sqrt((y[int(a * SR):int(b * SR)] ** 2).mean()) + 1e-9)), 1) for a, b in ((0, 2.2), (2.2, 4.4), (4.4, 7.2), (7.4, 9.7), (9.7, 12), (12.2, 14.2), (14.6, 15.1))]; print('dB per part', s, 'peak', round(float(np.abs(y).max()), 3))
