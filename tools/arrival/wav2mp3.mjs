// node wav2mp3.mjs in.wav out.mp3 [kbps]: a 16-bit stereo WAV as an MP3, with the site's own copy of lamejs (no ffmpeg needed)
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
const [, , src, out, kbps = '160'] = process.argv, root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const code = fs.readFileSync(path.join(root, 'assets/vendor/lamejs/1.2.1/lame.min.js'), 'utf8'), box = vm.createContext({ console }); vm.runInContext(code + ';this.lamejs = lamejs;', box);
const b = fs.readFileSync(src), ch = b.readUInt16LE(22), sr = b.readUInt32LE(24), at = b.indexOf('data') + 8, n = Math.floor((b.length - at) / 2 / ch);
const part = Array.from({ length: 2 }, (_, c) => { const a = new Int16Array(n); for (let i = 0; i < n; i++) a[i] = b.readInt16LE(at + (i * ch + Math.min(c, ch - 1)) * 2); return a; });
const enc = new box.lamejs.Mp3Encoder(2, sr, +kbps), bits = [];
for (let i = 0; i < n; i += 1152) bits.push(Buffer.from(enc.encodeBuffer(part[0].subarray(i, i + 1152), part[1].subarray(i, i + 1152))));
bits.push(Buffer.from(enc.flush())); fs.writeFileSync(out, Buffer.concat(bits)); console.log(out, fs.statSync(out).size, 'bytes', (n / sr).toFixed(2) + ' s');
