// Ant-Thony's voice (Nov 1): POST { text, token } -> audio/wav, his saved voice from the Rebel Economy (POST
// /api/anthony/voice with this app's key, paid: the economy allows 600 lines a day for all its apps together). Only a line
// his brain just gave to this player (/api/anthony-talk's voiceToken: for exactly that text and that player, their
// account or a guest's address), once, within 10 minutes, so nobody can make him say anything else or say a line again.
// Limits per player (a guest: per address) and per site.
import { asker, underLimits, voiceTokenOk, claimVoiceToken, econVoice, clean } from './_anthony.mjs';
import { limitOf } from './_limits.mjs'; // (the Admin Hub's Limits page)

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  const b = typeof req.body === 'object' && req.body ? req.body : (() => { try { return JSON.parse(req.body || '{}'); } catch (e) { return {}; } })();
  const text = clean(b.text, 900);
  const who = asker(req);   // (a guest by their address: never by the guest key the page sends)
  const exp = text ? voiceTokenOk(text, b.token, who) : 0;
  if (!exp) return res.status(403).json({ ok: false, error: 'Not a line of his' });
  // once: claimed before anything else (two calls with one token at once: one is said, the other refused)
  let first;
  try { first = await claimVoiceToken(b.token, exp); }
  catch (e) { return res.status(503).json({ ok: false, error: 'His voice needs a rest' }); }
  if (!first) return res.status(409).json({ ok: false, error: 'He said that line already' });
  const ok = who.signedIn
    ? await underLimits([[`voice:${who.id}:10m`, 20, 600], [`voice:${who.id}:d`, 80, 86400], ['voice:site:d', await limitOf('antVoiceDay'), 86400]])
    : await underLimits([[`voice:${who.id}:10m`, 10, 600], [`voice:${who.id}:d`, 60, 86400], ['voice:site:d', await limitOf('antVoiceDay'), 86400]]);
  if (!ok) return res.status(429).json({ ok: false, error: 'His voice needs a rest' });
  const v = await econVoice(text);
  if (!v.ok) return res.status(v.status).json({ ok: false, error: v.error });
  res.setHeader('Content-Type', 'audio/wav');
  if (v.ms) res.setHeader('X-Voice-Ms', v.ms);
  return res.status(200).send(v.wav);
}
