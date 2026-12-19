// Ant-Thony's guide, sent by itself (Dec 17, Miguel: "it should send it automatically"). What he knows about Universe is
// docs/anthony-universe-guide.txt (tools/gen-anthony-guide.mjs), deployed with the functions that read it (vercel.json
// includeFiles). The Rebel Economy keeps one copy per app key (POST /api/anthony/knowledge { text }), so each site
// (rebeluniverse.io with the Production key, the dev preview with the Preview key) sends its own.
// ensureGuide(): when the copy this site last sent (Redis anthony:guide:sent:v1:<site>) is not this deploy's guide, send
// it. Called before Ant-Thony answers (api/anthony-talk.mjs) and when the Admin Hub's Ant-Thony card reads (so the first
// player to talk to him after an update, or an admin opening the card, sends it). One sender at a time (a lock), and
// after a failed send the next try waits 10 minutes (a talk never hammers the economy). Once an instance has seen the
// guide current it keeps that in memory (no Redis read per talk).
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { econCall, redis } from './_econ.mjs';
import { SITE } from './_anthony.mjs';

export const SENT = `anthony:guide:sent:v1:${SITE}`;
const LOCK = `anthony:guide:lock:v1:${SITE}`, WAIT = `anthony:guide:wait:v1:${SITE}`;
const WAIT_S = 600, LOCK_S = 60;
const FILE = new URL('../docs/anthony-universe-guide.txt', import.meta.url);   // (beside the functions: includeFiles)

let mem = null, current = '';
// the deploy's guide. The economy keeps the text trimmed (its route trims it), so it is sent, counted and compared
// trimmed; shas[1] = the untrimmed file's, which sends recorded before Nov 2 carry
export async function guide() {
  if (mem) return mem;
  const raw = await fs.readFile(FILE, 'utf8');
  const text = raw.trim(), h = (t) => crypto.createHash('sha256').update(t).digest('hex').slice(0, 16);
  mem = { text, chars: text.length, sha: h(text), shas: [h(text), h(raw)] };
  return mem;
}

const parse = (v) => { try { return v ? JSON.parse(v) : null; } catch (e) { return null; } };
export async function readSent() { const r = await redis([['GET', SENT]]); return parse(r?.[0]?.result); }

// send this deploy's guide now -> { ok, sha, chars, at, auto } or { ok: false, status, error }
export async function sendGuide({ auto = false, ms = 20000 } = {}) {
  const g = await guide();
  let r;
  try { r = await econCall('/api/anthony/knowledge', { text: g.text }, 'POST', ms); }
  catch (e) { r = { ok: false, status: e.status || 502, data: { error: e.message } }; }
  if (!r.ok || !r.data?.ok) return { ok: false, status: r.status === 403 ? 403 : 502, error: r.data?.error || r.data?.message || `The economy answered ${r.status}` };
  const sent = { sha: g.sha, chars: Number(r.data.chars) || g.chars, at: r.data.at || new Date().toISOString(), ...(auto ? { auto: true } : {}) };
  try { await redis([['SET', SENT, JSON.stringify(sent)], ['DEL', WAIT]]); } catch (e) {}
  current = g.sha;
  return { ok: true, ...sent };
}

// -> { state: 'current' | 'sent' | 'busy' | 'waiting' | 'failed', ... }; never throws
export async function ensureGuide({ force = false } = {}) {
  try {
    const g = await guide();
    if (!force && current === g.sha) return { state: 'current' };
    const r = await redis([['GET', SENT], ['GET', WAIT]]);
    const sent = parse(r?.[0]?.result);
    if (!force && sent && g.shas.includes(sent.sha)) { current = g.sha; return { state: 'current', sent }; }
    if (r?.[1]?.result) return { state: 'waiting' };
    const lock = await redis([['SET', LOCK, '1', 'NX', 'EX', LOCK_S]]);
    if (lock?.[0]?.result !== 'OK') return { state: 'busy' };
    try {
      const s = await sendGuide({ auto: true });
      if (s.ok) { console.log(`[anthony] guide sent by itself: ${s.chars} characters (${SITE})`); return { state: 'sent', sent: s }; }
      console.warn(`[anthony] guide not sent (${SITE}): ${s.error}; next try in ${WAIT_S / 60} minutes`);
      try { await redis([['SET', WAIT, String(s.status || 1), 'EX', WAIT_S]]); } catch (e) {}
      return { state: 'failed', error: s.error };
    } finally { try { await redis([['DEL', LOCK]]); } catch (e) {} }
  } catch (e) { return { state: 'failed', error: e.message }; }
}
