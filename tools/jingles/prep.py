# Rendered jingles: trim to the first sound, cut the reverb tail at -50 dB (slot max length), fade, level to the slot's old sound
# (max momentary loudness), peaks under -1.5 dBTP, MP3 160k. Usage: python prep.py <dir> (it reads <dir>/meta.json and
# <dir>/wav/<id>.wav from compose.py + fluidsynth, writes <dir>/mp3/<id>.mp3 and mp3/z.json).
import numpy as np, wave, os, sys, subprocess, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from loud import read, mmax, tp
from scipy.ndimage import maximum_filter1d
TARGET = {'quest': -13.1, 'progress': -11.6}; CEIL = 10 ** (-1.6 / 20); MAXLEN = {'quest': 2.9, 'progress': 1.7}
def limit(x, ceil, la=64, rel=0.9995):
    a = np.max(np.abs(x), axis=0)
    need = np.minimum(1.0, ceil / np.maximum(maximum_filter1d(a, 2 * la + 1), 1e-9))
    g = np.empty_like(need); cur = 1.0
    for i in range(len(need)):
        cur = min(need[i], 1 - (1 - cur) * rel); g[i] = cur
    return x * g
D = sys.argv[1]; meta = json.load(open(D + '/meta.json')); os.makedirs(D + '/mp3', exist_ok=True); sr = 44100
res = []
for oid, m in meta.items():
    slot = m['slot']; x = read(D + '/wav/' + oid + '.wav')
    a = np.max(np.abs(x), axis=0); env = maximum_filter1d(a, 441)
    start = max(0, int(np.argmax(env > env.max() * 10 ** (-40 / 20)) - 0.004 * sr))
    x = x[:, start:]; f = int(0.003 * sr); x[:, :f] *= np.linspace(0, 1, f)
    a = np.max(np.abs(x), axis=0); env = maximum_filter1d(a, 2205)
    nz = np.where(env > env.max() * 10 ** (-50 / 20))[0]; end = min(nz[-1] + int(.02 * sr), int(MAXLEN[slot] * sr))
    x = x[:, :end]; f = min(int(0.35 * x.shape[1]), int(.30 * sr)); x[:, -f:] *= np.linspace(1, 0, f) ** 2
    y = x * 10 ** ((TARGET[slot] - mmax(x)) / 20); lim = bool(np.max(np.abs(y)) > CEIL)
    if lim: y = limit(y, CEIL)
    for _ in range(3):
        d = TARGET[slot] - mmax(y)
        if abs(d) < 0.15: break
        y = y * 10 ** (d / 20)
        if np.max(np.abs(y)) > CEIL: y = limit(y, CEIL)
    tmp = D + '/mp3/' + oid + '.lev.wav'; mp3 = D + '/mp3/' + oid + '.mp3'
    for _ in range(3):  # the encoder's lowpass lowers the K-weighted level a little: measure the MP3 and nudge
        w = wave.open(tmp, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((np.clip(y, -1, 1).T * 32767).astype('<i2').tobytes()); w.close()
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '160k', '-ar', '44100', mp3], check=True)
        z = read(mp3); d = TARGET[slot] - mmax(z)
        if abs(d) < 0.15: break
        y = y * 10 ** (d / 20)
        if np.max(np.abs(y)) > CEIL: y = limit(y, CEIL); lim = True
    r = dict(slot=slot, id=oid, label=m['label'], desc=m['desc'], trimmed=round(start / sr, 3), limited=lim, mmax=round(mmax(z), 1), tp=round(tp(z), 1), len=round(z.shape[1] / sr, 2), kb=round(os.path.getsize(mp3) / 1024))
    res.append(r); print('%-16s %-8s start %.3f lim %-5s Mmax %5.1f TP %5.1f len %.2f %3d KB' % (oid, slot, r['trimmed'], lim, r['mmax'], r['tp'], r['len'], r['kb']))
json.dump(res, open(D + '/mp3/z.json', 'w'), indent=1)
