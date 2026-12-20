# The Hub's opening (Dec 16): an original cinematic cue, synced to assets/village-opening.js's timeline (T in that file).
# 25 s, stereo, 48 kHz (Dec 20: the two lines last longer, so the close-ups do: D 12.4-16.8, E 16.8-20.55, F 20.55). Taiko, a low "braam", strings (supersaw pads and tremolo), a shakuhachi-like flute, koto plucks,
# wind and birds in the opening, the tremor, the birds' wings, stone cracking and embers, all through one synthetic hall.
# Deterministic (seeded). Usage: python score.py <out.wav> (numpy, scipy), then the MP3 at -16 LUFS, two passes:
#   ffmpeg -i out.wav -af loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json -f null -   (read measured_I / TP / LRA / thresh / offset)
#   ffmpeg -i out.wav -af loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=..:measured_TP=..:measured_LRA=..:measured_thresh=..:offset=..:linear=true
#          -ar 44100 -map_metadata -1 -c:a libmp3lame -b:a 128k assets/audio/music/hub-opening.mp3
import numpy as np, sys, json
from scipy.signal import fftconvolve, butter, sosfilt

SR = 48000
DUR = 25.0
N = int(SR * DUR)
rng = np.random.default_rng(1617)
L = np.zeros(N); R = np.zeros(N)          # dry mix
RV = np.zeros((2, N))                      # reverb send

def t_(n): return np.arange(n) / SR
def at(s): return int(round(s * SR))
def lp(x, f, order=2): return sosfilt(butter(order, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, order=2): return sosfilt(butter(order, f, 'high', fs=SR, output='sos'), x)
def bp(x, lo, hi, order=2): return sosfilt(butter(order, [lo, hi], 'band', fs=SR, output='sos'), x)
def env_adsr(n, a, d, s, r, peak=1.0):
    e = np.zeros(n); A = int(a*SR); D = int(d*SR); Rr = int(r*SR); S = max(0, n - A - D - Rr)
    i = 0
    e[i:i+A] = np.linspace(0, peak, A, endpoint=False); i += A
    e[i:i+D] = np.linspace(peak, s*peak, D, endpoint=False); i += D
    e[i:i+S] = s*peak; i += S
    e[i:i+Rr] = np.linspace(s*peak, 0, max(0, min(Rr, n-i))) if i < n else []
    return e[:n]
def add(sig, start, gain=1.0, pan=0.0, rev=0.0):
    i0 = at(start); n = min(len(sig), N - i0)
    if n <= 0: return
    s = sig[:n] * gain
    gl = np.cos((pan + 1) * np.pi / 4); gr = np.sin((pan + 1) * np.pi / 4)
    L[i0:i0+n] += s * gl; R[i0:i0+n] += s * gr
    if rev: RV[0, i0:i0+n] += s * gl * rev; RV[1, i0:i0+n] += s * gr * rev
def note(name):
    names = {'C':0,'C#':1,'D':2,'D#':3,'E':4,'F':5,'F#':6,'G':7,'G#':8,'A':9,'A#':10,'Bb':10,'B':11}
    p, o = name[:-1], int(name[-1]); return 440.0 * 2 ** ((names[p] + 12*(o+1) - 69) / 12)

# ---------- instruments ----------
def taiko(big=1.0, pitch=1.0, dur=1.6):
    n = int(dur*SR); t = t_(n)
    f0 = 150*pitch; f1 = 52*pitch
    f = f1 + (f0 - f1) * np.exp(-t / 0.045)
    ph = 2*np.pi*np.cumsum(f)/SR
    body = np.sin(ph) * np.exp(-t / (0.42*big))
    mode2 = np.sin(2*np.pi*(f1*2.3)*t) * np.exp(-t/0.12) * 0.25
    stick = bp(rng.standard_normal(n), 300, 2200) * np.exp(-t/0.012) * 0.6
    skin = lp(rng.standard_normal(n), 400) * np.exp(-t/0.09) * 0.5
    x = body + mode2 + stick + skin
    return np.tanh(1.6*x) * 0.8
def shime(pitch=1.0):
    n = int(0.35*SR); t = t_(n)
    f = 330*pitch + 120*np.exp(-t/0.01)
    x = np.sin(2*np.pi*np.cumsum(f)/SR) * np.exp(-t/0.06) + bp(rng.standard_normal(n), 1500, 6000)*np.exp(-t/0.008)*0.7
    return x * 0.5
def boom(dur=4.0):
    n = int(dur*SR); t = t_(n)
    f = 28 + 42*np.exp(-t/0.25)
    x = np.sin(2*np.pi*np.cumsum(f)/SR) * np.exp(-t/1.1)
    x += lp(rng.standard_normal(n), 160) * np.exp(-t/0.35) * 1.4
    x += bp(rng.standard_normal(n), 800, 5000) * np.exp(-t/0.05) * 0.5
    return np.tanh(1.3*x)
def saw(f, n, detune=0.0, phase=None):
    t = t_(n); ph = phase if phase is not None else rng.random()
    return 2*((f*(1+detune)*t + ph) % 1.0) - 1
def supersaw(freqs, dur, a=1.2, r=1.5, cutoff=1800, voices=5, spread=0.012, trem=0.0, trem_rate=11.0):
    n = int(dur*SR); x = np.zeros(n)
    for f in freqs:
        for v in range(voices):
            d = spread * (v - (voices-1)/2) / ((voices-1)/2 or 1)
            x += saw(f, n, d)
    x /= (len(freqs)*voices)
    x = lp(x, cutoff, 2)
    e = env_adsr(n, a, 0.2, 0.85, r)
    if trem: x *= 1 - trem*(0.5+0.5*np.sin(2*np.pi*trem_rate*t_(n)))
    return x * e
def braam(dur=3.5, root='D1'):
    n = int(dur*SR); t = t_(n)
    fs = [note(root), note(root)*2, note(root)*3, note(root)*2*1.498]
    x = sum(saw(f, n, d) for f in fs for d in (-0.004, 0.0, 0.005)) / 12
    cut = 180 + 1400*np.clip(t/0.5, 0, 1)*np.exp(-t/1.8)
    # time-varying lowpass: process in blocks
    y = np.zeros(n); B = 1024
    for i in range(0, n, B):
        c = float(np.clip(cut[i], 60, 8000)); y[i:i+B] = lp(x[i:i+B], c, 2)
    y = np.tanh(2.2*y) * env_adsr(n, 0.04, 0.6, 0.55, 1.6)
    return y
def flute(seq, base_t=0.0):
    # seq: list of (start, dur, note, gain)
    out = np.zeros(N)
    for st, du, nm, g in seq:
        n = int(du*SR); t = t_(n); f = note(nm)
        bend = 1 - 0.035*np.exp(-t/0.08)                           # a breathy scoop into the note
        vib = 1 + 0.006*np.sin(2*np.pi*5.2*t) * np.clip((t-0.25)/0.4, 0, 1)
        ph = 2*np.pi*np.cumsum(f*bend*vib)/SR
        tone = np.sin(ph) + 0.18*np.sin(2*ph) + 0.06*np.sin(3*ph)
        breath = bp(rng.standard_normal(n), f*0.8, min(f*3.5, 20000)) * 0.35
        e = env_adsr(n, 0.12, 0.2, 0.75, min(0.5, du*0.45))
        sig = (tone*0.75 + breath*(0.4 + 0.6*np.exp(-t/0.15))) * e * g
        i0 = at(base_t + st); m = min(n, N-i0); out[i0:i0+m] += sig[:m]
    return out
def koto(nm, dur=2.5, bright=0.6):
    # Karplus-Strong
    f = note(nm); n = int(dur*SR); P = int(SR / f)
    buf = rng.uniform(-1, 1, P) * np.hanning(P) ** 0.3
    y = np.zeros(n)
    for i in range(n):
        y[i] = buf[i % P]
        buf[i % P] = 0.996 * (bright * buf[i % P] + (1 - bright) * 0.5 * (buf[i % P] + buf[(i+1) % P]))
    return y * np.exp(-t_(n)/1.4) * 0.6
def wind(dur, gain=0.2):
    n = int(dur*SR); t = t_(n)
    x = rng.standard_normal(n)
    m = 0.55 + 0.45*np.sin(2*np.pi*0.21*t + 1.3) * np.sin(2*np.pi*0.07*t)
    y = np.zeros(n); B = 2048
    for i in range(0, n, B):
        c = 380 + 500*m[i]; y[i:i+B] = bp(x[i:i+B], c*0.5, c*1.8)
    return y * m * gain
def chirp(f0, f1, d, g=0.15):
    n = int(d*SR); t = t_(n); f = f0 + (f1-f0)*(t/d)**0.7
    return np.sin(2*np.pi*np.cumsum(f)/SR) * np.sin(np.pi*t/d)**2 * g
def rumble(dur, gain=0.6):
    n = int(dur*SR); x = lp(rng.standard_normal(n), 70, 4) * 6
    return x * gain
def riser(dur, gain=0.35):
    n = int(dur*SR); t = t_(n); x = rng.standard_normal(n); y = np.zeros(n); B = 1024
    for i in range(0, n, B):
        u = i / n; y[i:i+B] = bp(x[i:i+B], 300 + 5000*u**2, 900 + 9000*u**2)
    return y * (t/dur)**2.4 * gain
def wings(dur, gain=0.4):
    n = int(dur*SR); t = t_(n); x = np.zeros(n)
    for k in range(14):                                            # a flock taking off: many flutters, staggered
        st = rng.uniform(0, dur*0.5); f = rng.uniform(9, 16); i0 = int(st*SR); m = n - i0
        tt = t_(m); amp = np.clip(np.sin(2*np.pi*f*tt), 0, 1)**3 * np.exp(-tt/rng.uniform(0.6, 1.2))
        x[i0:] += bp(rng.standard_normal(m), 600, 4000) * amp * rng.uniform(0.5, 1)
    return x * gain / 4
def crack(gain=1.0):
    n = int(0.5*SR); t = t_(n)
    x = hp(rng.standard_normal(n), 700) * np.exp(-t/0.004) * 1.2           # the snap
    x += bp(rng.standard_normal(n), 200, 1600) * np.exp(-t/0.05) * 0.6      # grit
    x += np.sin(2*np.pi*90*t) * np.exp(-t/0.08) * 0.5                        # stone thud
    for k in range(6):                                                         # a few small after-cracks
        i0 = int(rng.uniform(0.01, 0.2)*SR); m = n - i0
        x[i0:] += hp(rng.standard_normal(m), 1200) * np.exp(-t_(m)/0.003) * rng.uniform(0.2, 0.6)
    return x * gain
def sizzle(dur, gain=0.12):
    n = int(dur*SR); x = np.zeros(n)
    for k in range(int(dur*90)):                                             # embers ticking
        i0 = rng.integers(0, n-400); m = 300
        x[i0:i0+m] += hp(rng.standard_normal(m), 3000) * np.exp(-t_(m)/0.0015) * rng.uniform(0.2, 1)
    x += hp(rng.standard_normal(n), 5000) * 0.05
    return x * gain

# ---------- the cue (times: assets/village-opening.js T) ----------
# 0-4: the village at golden hour: wind, birds, koto, a soft pad; the ground starts to stir
add(wind(9.0, 0.5), 0.0, 1, 0, 0.2)
for st, f0, f1, d, pan in [(0.5,3200,4200,.12,-.6),(0.75,3600,3000,.1,-.55),(1.3,4100,5200,.09,.5),(1.45,4600,3900,.1,.52),(2.1,3000,3800,.14,-.2),(2.3,3500,2900,.1,-.25),(2.9,4300,5100,.08,.7)]:
    add(chirp(f0, f1, d, 0.22), st, 1, pan, 0.35)
for st, nm, g, pan in [(0.35,'D4',1.0,-.2),(0.95,'A4',.8,.1),(1.45,'F4',.85,-.1),(1.95,'G4',.75,.15),(2.5,'A4',.9,0),(3.05,'D5',.7,.2)]:
    add(koto(nm, 2.6), st, 1.3*g, pan, 0.45)
add(supersaw([note('D3'), note('A3'), note('F4')], 4.6, a=1.6, r=1.0, cutoff=1400), 0.2, 0.8, 0, 0.5)
add(supersaw([note('D2')], 4.2, a=2.0, r=0.6, cutoff=500, voices=3), 1.8, 0.8, 0, 0.3)   # a low drone rises
add(rumble(3.0, 0.35) * np.linspace(0, 1, at(3.0)), 1.6, 1, 0, 0.1)                       # the ground stirs
add(riser(1.45, 0.42), 2.55, 1, 0, 0.4)
add(shime(1.0), 2.9, 0.5, -0.3, 0.4); add(shime(1.05), 3.25, 0.55, 0.3, 0.4); add(shime(1.1), 3.55, 0.6, -0.2, 0.4); add(shime(1.15), 3.8, 0.65, 0.2, 0.4)
# 4.0: the shake hits, birds burst from the crown
add(taiko(1.4, 0.92), 4.0, 1.0, 0, 0.6); add(boom(4.5), 4.0, 0.9, 0, 0.7)
add(wings(2.4, 0.9), 4.05, 1, 0.3, 0.3)
add(supersaw([note('D3'), note('F3'), note('A3'), note('D4')], 2.0, a=0.05, r=0.6, cutoff=2600, trem=0.65, trem_rate=12), 4.0, 0.42, 0, 0.5)
add(rumble(5.5, 0.8), 4.0, 1, 0, 0.1)
# 5.2: the roots: cracks run out across the stones, embers rise
add(taiko(1.5, 0.85), 5.2, 1.05, 0, 0.6); add(braam(3.6, 'D1'), 5.2, 0.75, 0, 0.45)
for st, g, pan in [(5.4,1.0,-.2),(5.68,.8,.3),(5.95,.9,-.4),(6.22,.75,.45),(6.55,.85,.1),(6.9,.7,-.35),(7.3,.75,.25),(7.75,.6,-.1)]:
    add(crack(g), st, 0.55, pan, 0.25)
add(sizzle(4.3, 0.08), 5.6, 1, 0, 0.2)
for st, big in [(6.0,1.0),(6.75,0.8),(7.0,0.9),(7.5,1.1),(8.25,0.8),(8.5,0.9)]:
    add(taiko(big, 1.0), st, 0.55, 0, 0.5)
add(supersaw([note('D3'), note('F3'), note('Bb3')], 3.6, a=0.4, r=0.9, cutoff=2200, trem=0.5, trem_rate=13), 5.3, 0.36, 0, 0.5)
# 9.0-12.4: the scout runs in: a driving taiko pattern and climbing strings
beat = 0.5
for k in range(7):
    st = 9.0 + k*beat
    add(taiko(0.9, 1.05), st, 0.6 + 0.05*k, 0, 0.4)
    add(shime(1.2), st + beat/2, 0.45, 0.25 if k % 2 else -0.25, 0.35)
    if k % 2: add(shime(1.3), st + beat*0.75, 0.3, 0, 0.3)
add(supersaw([note('D3'), note('A3')], 1.8, a=0.3, r=0.4, cutoff=2400, trem=0.4), 9.0, 0.34, 0, 0.5)
add(supersaw([note('Bb2'), note('F3'), note('Bb3')], 1.8, a=0.2, r=0.4, cutoff=2600, trem=0.4), 10.7, 0.36, 0, 0.5)
add(supersaw([note('C3'), note('G3'), note('C4')], 1.3, a=0.2, r=0.5, cutoff=3000, trem=0.45), 11.9, 0.38, 0, 0.5)
add(riser(1.1, 0.28), 11.3, 1, 0, 0.4)
add(taiko(1.3, 0.9), 12.4, 0.95, 0, 0.6)
# 12.4-20.55: the scout and the Hub Guide speak: the music drops to a low pedal, a flute phrase between the lines
add(supersaw([note('D2'), note('A2')], 8.4, a=0.3, r=1.2, cutoff=420, voices=4), 12.45, 0.95, 0, 0.35)
add(rumble(8.2, 0.22), 12.5, 1, 0, 0.1)
add(supersaw([note('D3'), note('F3'), note('A3')], 3.8, a=1.6, r=1.2, cutoff=1100), 16.6, 0.45, 0, 0.5)   # a swell under the guide
add(flute([(0.0, 0.55, 'A4', .8), (0.5, 0.9, 'C5', .9), (1.35, 0.5, 'A4', .7), (1.8, 1.1, 'G4', .75)], 0), 16.35, 0.3, 0.1, 0.6)
# 20.55: the last hit as the camera comes behind the player: the colony's theme, low and wide
add(taiko(1.6, 0.85), 20.55, 1.05, 0, 0.7); add(boom(4.4), 20.55, 0.8, 0, 0.8)
add(braam(4.4, 'D1'), 20.55, 0.6, 0, 0.5)
add(supersaw([note('D3'), note('F3'), note('A3'), note('D4'), note('A4')], 4.4, a=0.08, r=2.6, cutoff=2400), 20.55, 0.36, 0, 0.6)
add(flute([(0.4, 0.7, 'D5', .9), (1.05, 0.6, 'C5', .8), (1.6, 0.6, 'A4', .8), (2.15, 1.6, 'D5', .9)], 0), 20.55, 0.2, -0.1, 0.6)
add(koto('D4', 3.0), 20.95, 0.45, -0.3, 0.5); add(koto('A4', 3.0), 21.3, 0.35, 0.3, 0.5)

# ---------- the hall ----------
irn = int(2.8*SR); it = t_(irn)
ir = np.stack([rng.standard_normal(irn) * np.exp(-it/0.75), rng.standard_normal(irn) * np.exp(-it/0.78)])
ir[:, :int(0.012*SR)] = 0                                                   # a small pre-delay
ir = np.stack([lp(ir[0], 6000), lp(ir[1], 6000)])
ir /= np.sqrt((ir**2).sum(axis=1, keepdims=True))
wet = np.stack([fftconvolve(RV[0], ir[0])[:N], fftconvolve(RV[1], ir[1])[:N]]) * 0.6
mix = np.stack([L, R]) + wet
mix = hp(mix[0], 28), hp(mix[1], 28)
mix = np.stack(mix)
# the end: decay to silence by 25 s
fade = np.ones(N); f0 = at(23.55); fade[f0:] = np.linspace(1, 0, N - f0) ** 1.5
mix *= fade
# bus glue: a slow RMS compressor (3:1 over -20 dBFS) so phone speakers carry the quiet parts too
def compress(m, thr_db=-20.0, ratio=3.0, att=0.01, rel=0.25):
    lvl = np.sqrt(lp((m**2).mean(axis=0), 8.0, 1).clip(1e-12))
    db = 20*np.log10(lvl); over = np.maximum(0, db - thr_db); gain_db = -over * (1 - 1/ratio)
    g = 10 ** (gain_db/20)
    # attack / release smoothing
    out = np.empty_like(g); a = np.exp(-1/(att*SR)); r = np.exp(-1/(rel*SR)); y = 1.0
    for i in range(len(g)):
        c = a if g[i] < y else r; y = c*y + (1-c)*g[i]; out[i] = y
    return m * out
mix /= max(1e-9, np.abs(mix).max())
mix = compress(mix)
mix /= max(1e-9, np.abs(mix).max()) / 0.89
import wave
w = wave.open(sys.argv[1] if len(sys.argv) > 1 else 'out/hub-opening.wav', 'wb')
w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((np.clip(mix.T, -1, 1) * 32767).astype('<i2').tobytes())
w.close()
print('ok', DUR)
