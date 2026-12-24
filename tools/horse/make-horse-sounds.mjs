// The horses' sounds, made from scratch: hoofbeats on hard and soft ground, snorts, a nicker, a neigh.
// node tools/horse/make-horse-sounds.mjs [out dir]   (default assets/audio/horse; the same files every time)
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../../', import.meta.url)), OUT = process.argv[2] || ROOT + 'assets/audio/horse', SR = 44100, TAU = Math.PI * 2;
const lib = fs.readdirSync(ROOT + 'assets/vendor/lamejs', { recursive: true }).find(f => String(f).endsWith('.js')), box = { console }; box.window = box.self = box; vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'assets/vendor/lamejs', String(lib)), 'utf8') + ';this.lamejs=typeof lamejs!=="undefined"?lamejs:this.lamejs;', box);
let seed = 7; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, uni = (a, b) => a + (b - a) * rnd();
const noise = n => Float64Array.from({ length: n }, () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(TAU * rnd())), gen = (n, f) => Float64Array.from({ length: n }, (_, i) => f(i / SR, i / n)), add = (a, b, g = 1, at = 0) => { for (let i = 0; i < b.length && i + at < a.length; i++) a[i + at] += b[i] * g; return a; }, mul = (a, f) => a.map((v, i) => v * f(i / SR, i / a.length));
function biquad(x, kind, f, q = .707) {
  const w = TAU * f / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al, B = kind === 'low' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : kind === 'high' ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [al, 0, -al], y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = (B[0] * x[i] + B[1] * x1 + B[2] * x2 + 2 * c * y1 - (1 - al) * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y;
}
const low = (x, f) => biquad(x, 'low', f), band = (x, a, b) => biquad(biquad(x, 'high', a), 'low', b), res = (x, f, q) => biquad(x, 'band', f, q);
const curve = (u, p) => { let i = 1; while (i < p.length - 1 && u > p[i][0]) i++; const [a, b] = [p[i - 1], p[i]]; return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (u - a[0]) / (b[0] - a[0]))); };
function save(name, x, db, kbps = 96) { // the loudest 60 ms at db, peaks under -2 dBFS
  const n = x.length, w = Math.min(n, Math.round(.06 * SR)); let s = 0, top = 0; for (let i = 0; i < n; i++) { s += x[i] ** 2 - (i >= w ? x[i - w] ** 2 : 0); top = Math.max(top, s); } const g = 10 ** (db / 20) / Math.sqrt(top / w), pk = Math.max(...Array.from({ length: Math.ceil(n / 4000) }, (_, k) => x.subarray(k * 4000, (k + 1) * 4000).reduce((m, v) => Math.max(m, Math.abs(v)), 0))) * g;
  const y = Int16Array.from(x, (v, i) => { let q = v * g; if (pk > .8) q = .8 * Math.tanh(q / pk * 1.4) / Math.tanh(1.4); return Math.round(q * Math.min(1, i / 30, (n - i) / 400) * 32767); }), enc = new box.lamejs.Mp3Encoder(1, SR, kbps), parts = []; for (let i = 0; i < n; i += 1152) parts.push(Buffer.from(enc.encodeBuffer(y.subarray(i, i + 1152)))); parts.push(Buffer.from(enc.flush()));
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(`${OUT}/${name}.mp3`, Buffer.concat(parts)); if (process.env.WAV) { const h = Buffer.alloc(44); h.write('RIFF'); h.writeUInt32LE(36 + n * 2, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n * 2, 40); fs.writeFileSync(`${process.env.WAV}/${name}.wav`, Buffer.concat([h, Buffer.from(y.buffer)])); }
  console.log(name, (n / SR).toFixed(2) + ' s', 'peak', Math.min(.8, pk).toFixed(2));
}
const ring = (n, f, d, a, ph = 0) => gen(n, t => a * Math.sin(TAU * f * t + ph) * Math.exp(-t / d)), burst = (n, a, b, d, g) => mul(band(noise(n), a, b), t => g * Math.exp(-t / d));
function hoof(hard) {
  const n = Math.round((hard ? .2 : .27) * SR), x = new Float64Array(n), v = 1 + uni(-.1, .1);
  const one = (at, a) => { const y = new Float64Array(n);
    if (hard) { for (const r of [[760 * v, .016, .9], [1240 * v, .011, .6, 1], [2150 * v, .006, .32], [430 * v, .024, .45, .5], [112, .03, .8]]) add(y, ring(n, ...r)); add(y, burst(n, 1800, 7000, .0035, .7)); add(y, burst(n, 500, 2200, .018, .3)); } // the hoof wall's hollow clop, the shoe's tick, the weight under it
    else { add(y, ring(n, 78 * v, .05, 1.2)); add(y, ring(n, 140 * v, .028, .7, .6)); add(y, mul(low(noise(n), 620), t => 2.2 * Math.exp(-t / .035))); add(y, burst(n, 700, 2600, .022, .35)); for (let k = 0; k < 9; k++) add(y, mul(band(noise(260), 900, 4500), (t, u) => Math.sin(Math.PI * u) ** 2), uni(.07, .22), Math.round(uni(.03, .2) * SR)); } // a thump into the earth, then the clods it throws
    add(x, y, a, Math.round(at * SR)); };
  one(0, .55); one(.017 + uni(0, .004), 1); return x; // the heel, then the toe
}
function voice(dur, f0, amp, breath, forms, tilt, top = 9000) {
  const n = Math.round(dur * SR), s = new Float64Array(n), j = low(noise(n), 60), nz = noise(n); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / SR, u = i / n, f = f0(u, t) * (1 + j[i] * .25); ph += TAU * f / SR; let v = 0; for (let h = 1; h < 28 && f * h < top; h++) v += Math.sin(h * ph + h * .3) / h ** tilt; s[i] = v + breath(u) * nz[i]; }
  const y = s.map(v => v * .12); for (const [f, q, g] of forms) add(y, res(s, f, q), g); return mul(y, (t, u) => amp(u, t));
}
function neigh() { // a quick rise, a held cry, then it shakes down into a low flutter; a second, whistling voice above it
  const rate = u => 9 + 3.5 * u, sh = (u, t, p = 0) => Math.sin(TAU * rate(u) * t + p), f = (u, t) => curve(u, [[0, 520], [.07, 980], [.18, 1180], [.38, 1060], [.6, 800], [.78, 560], [1, 330]]) * (1 + curve(u, [[0, .005], [.25, .03], [.5, .08], [.8, .11], [1, .1]]) * sh(u, t));
  const a = (u, t) => curve(u, [[0, 0], [.04, .7], [.15, 1], [.45, .9], [.75, .55], [.93, .22], [1, 0]]) * (1 - curve(u, [[0, 0], [.3, .15], [.6, .6], [1, .85]]) * (.5 + .5 * sh(u, t, 1.2)));
  const x = voice(1.75, f, a, u => curve(u, [[0, .5], [.1, .12], [.6, .2], [1, .8]]), [[1150, 3, 1], [2300, 4, .8], [3600, 5, .45], [620, 3, .4]], 1.05); return add(x, voice(1.75, (u, t) => f(u, t) * 1.47, a, () => 0, [[2600, 4, .8], [4200, 5, .4]], 1.6), .28);
}
const nicker = () => low(voice(.95, (u, t) => curve(u, [[0, 118], [.3, 165], [1, 96]]) * (1 + .1 * Math.sin(TAU * 11.5 * t)), (u, t) => curve(u, [[0, 0], [.08, .8], [.35, 1], [.8, .5], [1, 0]]) * (.5 + .5 * Math.sin(TAU * 11.5 * t - 1.5)) ** 1.3, () => .35, [[330, 3, 1], [820, 4, .7], [1500, 5, .35]], .8), 2600);
function snort(d) { const n = Math.round(d * SR), nz = noise(n), x = band(nz, 260, 1500); add(x, band(nz, 1500, 5200), .45); add(x, low(nz, 300), .5); let ph = 0; return mul(x, (t, u) => { ph += TAU * (34 - 15 * u) / SR; return curve(u, [[0, 0], [.05, 1], [.25, .8], [.6, .3], [1, 0]]) * (1 - curve(u, [[0, .2], [.2, .75], [1, .9]]) * (.5 + .5 * Math.sin(ph)) ** .7); }); }
for (let k = 1; k < 5; k++) { save('hoof-hard-' + k, hoof(true), -19); save('hoof-soft-' + k, hoof(false), -19); }
save('neigh', neigh(), -14, 112); save('nicker', nicker(), -17); save('snort-1', snort(.85), -18); save('snort-2', snort(.6), -18);
