# Max momentary loudness (BS.1770 K-weighting, 400 ms window, 10 ms hop) and true peak (4x oversampled), per file.
import numpy as np, subprocess, sys
from scipy.signal import lfilter, resample_poly
def read(f, sr=44100):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '2', '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype='<f4').reshape(-1, 2).T.astype(float)
def kw(x, fs=44100):
    f0, G, Q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
    K = np.tan(np.pi * f0 / fs); Vh = 10 ** (G / 20); Vb = Vh ** 0.4996667741545416
    a0 = 1 + K / Q + K * K
    b = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0]
    a = [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]
    y = lfilter(b, a, x)
    f0, Q = 38.13547087602444, 0.5003270373238773
    K = np.tan(np.pi * f0 / fs); d = 1 + K / Q + K * K
    return lfilter([1, -2, 1], [1, 2 * (K * K - 1) / d, (1 - K / Q + K * K) / d], y)
def mmax(x, fs=44100):
    y = kw(x, fs) ** 2
    w = int(0.4 * fs); h = int(0.01 * fs)
    y = np.pad(y, ((0, 0), (w, w)))
    c = np.cumsum(np.sum(y, axis=0)); best = -200
    for i in range(w, len(c), h):
        ms = (c[i] - c[i - w]) / w
        if ms > 0: best = max(best, -0.691 + 10 * np.log10(ms))
    return best
def tp(x): return 20 * np.log10(np.max(np.abs(resample_poly(x, 4, 1, axis=1))) + 1e-12)
if __name__ == '__main__':
    for f in sys.argv[1:]:
        x = read(f); print('%-26s Mmax %6.1f LUFS  TP %5.1f dBTP  len %.2f s' % (f.split('/')[-1], mmax(x), tp(x), x.shape[1] / 44100))
