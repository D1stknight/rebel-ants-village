// The horses' sounds, cut from real recordings: vintage Hollywood effects digitized by Craig Smith (freesound.org/people/craigsmith),
// all Creative Commons 0 (public domain). Miguel picked them Dec 24, 2026.
// node tools/horse/cut-horse-sounds.mjs <folder with 675418.wav 437100.wav 437111.wav 479705.wav 479701.wav 479769.wav 479698.wav 479694.wav> [out dir]
// (each from https://freesound.org/s/<number>/, as 16-bit WAV: afconvert -f WAVE -d LEI16@44100 in.mp3 out.wav)
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../../', import.meta.url)), IN = process.argv[2], OUT = process.argv[3] || ROOT + 'assets/audio/horse', SR = 44100;
const dir = ROOT + 'assets/vendor/lamejs', lib = fs.readdirSync(dir, { recursive: true }).find(f => String(f).endsWith('.js')), box = { console }; box.window = box.self = box; vm.runInNewContext(fs.readFileSync(path.join(dir, String(lib)), 'utf8') + ';this.lamejs=typeof lamejs!=="undefined"?lamejs:this.lamejs;', box);
function wav(id) { const b = fs.readFileSync(`${IN}/${id}.wav`); let o = 12, ch = 1; for (;;) { const k = b.toString('latin1', o, o + 4), n = b.readUInt32LE(o + 4); if (k === 'fmt ') ch = b.readUInt16LE(o + 10); if (k === 'data') { const m = Math.floor(Math.min(n, b.length - o - 8) / 2 / ch); return Float64Array.from({ length: m }, (_, i) => { let s = 0; for (let c = 0; c < ch; c++) s += b.readInt16LE(o + 8 + (i * ch + c) * 2); return s / ch / 32768; }); } o += 8 + n + (n & 1); } }
function pass(x, kind, f, q = .707) { const w = 2 * Math.PI * f / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al, B = kind === 'low' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : [(1 + c) / 2, -(1 + c), (1 + c) / 2], y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = (B[0] * x[i] + B[1] * x1 + B[2] * x2 + 2 * c * y1 - (1 - al) * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; }
const slower = (x, k) => Float64Array.from({ length: Math.floor(x.length / k) - 1 }, (_, i) => { const p = i * k, j = Math.floor(p); return x[j] + ((x[j + 1] || 0) - x[j]) * (p - j); });
function save(name, x, db, fin, fout, kbps = 96) { // the loudest 60 ms at db, peaks under -2 dBFS
  const n = x.length, w = Math.min(n, Math.round(.06 * SR)); let s = 0, top = 0, pk = 0; for (let i = 0; i < n; i++) { s += x[i] ** 2 - (i >= w ? x[i - w] ** 2 : 0); top = Math.max(top, s); pk = Math.max(pk, Math.abs(x[i])); } const g = 10 ** (db / 20) / Math.sqrt(top / w); pk *= g;
  const y = Int16Array.from(x, (v, i) => { let q = v * g; if (pk > .8) q = .8 * Math.tanh(q / pk * 1.6) / Math.tanh(1.6); return Math.round(q * Math.min(1, i / (fin * SR)) * Math.min(1, (n - i) / (fout * SR)) ** 1.5 * 32767); }), enc = new box.lamejs.Mp3Encoder(1, SR, kbps), parts = []; for (let i = 0; i < n; i += 1152) parts.push(Buffer.from(enc.encodeBuffer(y.subarray(i, i + 1152)))); parts.push(Buffer.from(enc.flush()));
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(`${OUT}/${name}.mp3`, Buffer.concat(parts)); console.log(name.padEnd(12), (n / SR).toFixed(2) + ' s', 'peak', Math.min(.8, pk).toFixed(2));
}
const part = (id, a, b, hp = 90) => pass(pass(wav(id), 'high', hp).subarray(Math.round(a * SR), Math.round(b * SR)), 'high', 40);
[[.4, 2.06], [3.6, 5.5], [7.14, 8.8]].forEach(([a, b], i) => save('neigh-' + (i + 1), part('675418', a, b, 140), -14, .02, .12, 112));
save('nicker', pass(slower(part('437100', 6.6, 7.38), .84), 'low', 2400), -18, .04, .2);
[['437111', 2, 2.44], ['437111', 4.33, 4.78], ['437111', 6.14, 6.68], ['479705', 20.2, 20.98]].forEach(([id, a, b], i) => save('snort-' + (i + 1), part(id, a, b, 120), -18, .012, .09));
// single hoofbeats: the clearest hits with quiet before them and room after
function hits(ids, count, name, lp) {
  const all = []; for (const id of ids) { const x = pass(wav(id), 'high', 55), H = 220, e = []; for (let i = 0; i + H < x.length; i += H) { let s = 0; for (let k = 0; k < H; k++) s += x[i + k] ** 2; e.push(Math.sqrt(s / H)); }
    for (let i = 24; i < e.length - 60; i++) { const pk = Math.max(...e.slice(i, i + 8)), before = Math.max(...e.slice(i - 16, i - 1)); if (e[i] < pk * .3 || e[i - 1] > pk * .22 || pk < before * 3) continue; let end = 14; while (end < 52 && e[i + end] < pk * .42) end++; const tail = e.slice(i + end - 4, i + end).reduce((a, b) => a + b, 0) / 4; if (end < 20) { i += 6; continue; } all.push({ x, at: i * H, len: Math.min(end - 1, 46) * H, score: Math.min(6, pk / (before + 1e-6)) * Math.min(1.3, end / 30) * (1 - Math.min(.8, tail / pk)), id }); i += end; } }
  all.sort((a, b) => b.score - a.score); console.log(name, all.length, 'clear hits'); all.slice(0, count).forEach((h, k) => { let y = h.x.subarray(h.at - 180, h.at + h.len); if (lp) y = pass(y, 'low', lp); save(`${name}-${k + 1}`, y, -19, .003, Math.min(.12, y.length / SR * .6)); console.log('   ', h.id, (h.at / SR).toFixed(2) + ' s', 'score', h.score.toFixed(1)); });
}
hits(['479701', '479769'], 6, 'hoof-hard'); hits(['479698', '479694'], 5, 'hoof-soft', 5200);
