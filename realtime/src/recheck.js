// Players let in while the control desk did not answer in time. Joining a room copy, a group or an event's hall asks the
// desk whether the account is banned or muted (CHECK_MS at most); a slow or busy desk must not lock everyone out, so a
// player it doesn't answer for comes in all the same, marked unchecked (p.unk, kept in the socket's attachment): they
// walk, emote, read and listen to the room as anyone, but what a ban or a mute would stop (the chat, voice, reports,
// invites, finding players, an event's hands, stage and show) waits until the desk has answered for them. Such an
// action asks the desk again then (CHECK_MS, one ask at a time for a player); while it still doesn't answer the action is
// refused with 'retry' (try again). In the background the object also asks for all its unchecked players at once
// (/checks) RECHECK_MS after a join, then twice as long each time the desk doesn't answer (RECHECK_MAX_MS at most): a ban
// found then sends the player away (closed, 4003), a mute is applied and told.
import { withTimeout } from './control.js';

export const CHECK_MS = 2500, RECHECK_MS = 5000, RECHECK_MAX_MS = 60000;

export class Unchecked {
  // host = { control() (the desk's stub), room() (this object's name at the desk), socks() -> [[ws, p]], has(ws),
  //          apply(ws, p, { ban, mute }) (clears p.unk, or sends the player away), settings(desk answer) (cfg, say) }
  constructor(host, env) {
    this.h = host; this.t = null;
    this.first = Math.max(100, +env.RECHECK_MS || RECHECK_MS); this.gap = this.first;
  }
  async ask(path, body) { const r = await withTimeout(this.h.control().fetch('https://control' + path, { method: 'POST', body: JSON.stringify(body) }), CHECK_MS); return r.json(); }
  // the player's action waits for the desk's answer: true once they are checked (and still here)
  async now(ws, p) {
    if (!p.unk) return true;
    if (!p.ckP) {
      const ck = this.ask('/check', { room: this.h.room(), sub: p.sub }).then(d => { if (!d || typeof d !== 'object') return null; this.h.settings(d); return { ban: +d.ban || 0, mute: +d.mute || 0 }; }).catch(() => null);
      p.ckP = ck; ck.finally(() => { if (p.ckP === ck) p.ckP = null; });
    }
    const chk = await p.ckP;
    if (chk && p.unk && this.h.has(ws)) this.h.apply(ws, p, chk);
    return !p.unk && this.h.has(ws);
  }
  // the background ask for every unchecked player here (one timer at a time; it keeps the object awake only meanwhile)
  soon() { if (!this.t) this.t = setTimeout(() => { this.t = null; this.run().catch(() => {}); }, this.gap); }
  async run() {
    const list = this.h.socks().filter(([, p]) => p.unk);
    if (!list.length) { this.gap = this.first; return; }
    let d = null;
    try { d = await this.ask('/checks', { room: this.h.room(), subs: [...new Set(list.map(([, p]) => p.sub))] }); } catch (e) {}
    if (!d || !d.mods || typeof d.mods !== 'object') { this.gap = Math.min(RECHECK_MAX_MS, this.gap * 2); return this.soon(); }
    this.h.settings(d); this.gap = this.first;
    for (const [w, p] of list) if (p.unk && this.h.has(w)) { const m = d.mods[p.sub] || {}; this.h.apply(w, p, { ban: +m.ban || 0, mute: +m.mute || 0 }); }
    if (this.h.socks().some(([, p]) => p.unk)) this.soon(); // (some came in unchecked meanwhile)
  }
}
// what each kind of action is told while its player is still unchecked (the desk didn't answer: try again)
export const retryVoice = m => (m.t === 'vp' ? { t: 'vp', no: 'retry' } : { t: 'vs', subs: [], no: 'retry' });
