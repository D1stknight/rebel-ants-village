// Ant-Thony talks (Nov 1): POST { kind: 'greet' | 'ask' | 'wake', question?, village, home?, guestKey? }
//   greet: his once-a-day hello when a player walks up (at most once per player per UTC day; a later one answers skip)
//   ask:   a player typed a question. What was said before comes from this server's own copy of their talk (the last
//          lines, kept 30 minutes: api/_anthony.mjs convLines), never from the page: "his earlier lines" sent by a page
//          could steer his reply, and then his voice. A transcript or place a page still sends is ignored.
//   wake:  a player woke him in his house by the Hub's pond (Nov 2: he sleeps there from 2 to 7 a.m. New York time); home: true
//          = an ask while he sits up in bed there
//   fire:  he sat down by Sherwood's campfire with people (with: who is there, not: the talks this page had): a short
//          conversation from api/_anthony-fire.mjs -> { ok, id, lines: [{ w, t, a?, token? }] } (token: his voice may say it)
// -> { ok, reply, tipped?, voiceToken } (voiceToken lets /api/anthony-voice speak exactly this reply, once, for this player)
// His brain is the Rebel Economy's (POST /api/anthony/reply with this app's key): it knows Universe from the guide
// this site sends it (Admin Hub > Ant-Thony). Signed-in players are named by their economy account (member.userId,
// the id the points use) and he may tip them a few points (canTip): the economy pays that itself, with its caps; the
// page only shows it. Guests can talk too, without tips; their limits and greeting go by their address (an IPv6
// address by its /64), never by the guest key the page sends (a new key must not start them over).
import { econCall } from './_econ.mjs';
import { asker, underLimits, firstGreetToday, voiceToken, convLines, convAdd, clean, VILLAGE_NAMES, isCreator, DAD } from './_anthony.mjs';
import { limitOf } from './_limits.mjs'; // (the Admin Hub's Limits page)
import { ensureGuide } from './_anthony-guide.mjs';
import { pickFireTalk } from './_anthony-fire.mjs';

const CASINO = /\b(bets?|betting|wager(s|ing)?|odds|luck|payouts?|jackpots?|cash(ing)? ?out|gambl(e|es|ing)|casinos?)\b/i;
const HELD = "Ha, that one's not for me, buddy. Ask me about the villages, the games here, a quest, or a spot where you're stuck and I've got you.";

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  const b = typeof req.body === 'object' && req.body ? req.body : (() => { try { return JSON.parse(req.body || '{}'); } catch (e) { return {}; } })();
  const kind = ['greet', 'ask', 'wake', 'fire'].includes(b.kind) ? b.kind : null;
  if (!kind) return res.status(400).json({ ok: false, error: 'kind must be greet, ask, wake or fire' });
  const village = VILLAGE_NAMES[String(b.village || '')] ? String(b.village) : null;
  if (!village) return res.status(400).json({ ok: false, error: 'Unknown village' });
  const who = asker(req, b.guestKey);   // (a guest's limits by their address; the guest key only keeps their talk apart)
  // where he is: the village alone. No place from the page (the page never sent one; its words would go into his scene)
  const where = VILLAGE_NAMES[village];
  const name = who.signedIn ? who.name : 'a guest';
  const dad = await isCreator(who);   // (his dad: set from the Admin Hub's Ant-Thony card)
  if (kind === 'fire') {   // (written lines, no brain: only his voice costs, so it speaks a few conversations a day and is quiet after)
    if (village !== 'sherwood') return res.status(400).json({ ok: false, error: 'No campfire here' });
    if (!(await underLimits([[`fire:${who.id}:10m`, 12, 600]]))) return res.status(429).json({ ok: false, error: 'The fire is quiet for now.' });
    const few = (v, ok) => (Array.isArray(v) ? v : []).filter((x) => typeof x === 'string' && ok.test(x)).slice(0, 20);
    const t = pickFireTalk(few(b.with, /^[gckm]$/), few(b.not, /^[a-z]{2,12}$/), dad); if (!t) return res.status(200).json({ ok: true, lines: [] });
    const aloud = await underLimits([[`firev:${who.id}:d`, 5, 86400], ['firev:site:d', 120, 86400]]);
    return res.status(200).json({ ok: true, id: t.id, lines: t.l.map(([w, text, act]) => ({ w, t: text, ...(act ? { a: act } : {}), ...(w === 'a' && aloud ? { token: voiceToken(clean(text, 900), who) } : {}) })) });
  }
  // in his house (woken from his sleep, sitting up in bed) or out on his rounds
  const home = kind === 'wake' || b.home === true;
  const at = home ? `in your little house by the pond in the Hub of Rebel Universe, the Rebel Ants' 3D world, sitting up in bed in the middle of the night (you sleep there from 2 to 7 in the morning, New York time, and somebody just woke you up)`
    : `roaming ${where} in Rebel Universe, the Rebel Ants' 3D world, as your own 3D character`;

  let body, question = '';
  if (kind === 'greet') {
    if (!(await underLimits([[`greet:site:${new Date().toISOString().slice(0, 10)}`, await limitOf('antGreetDay'), 86400]]))) return res.status(200).json({ ok: true, skip: true, why: 'budget' });
    if (!(await firstGreetToday(who))) return res.status(200).json({ ok: true, skip: true, why: 'today' });
    body = {
      scene: dad ? `You are walking around ${where} in Rebel Universe, the Rebel Ants' 3D world, as your own 3D character. Your dad just walked up to you. ${DAD} Wave and greet him with one short line in character. No questions back needed.`
        : `You are walking around ${where} in Rebel Universe, the Rebel Ants' 3D world, as your own 3D character. ${who.signedIn ? name : 'A guest player'} just walked up to you. Wave and greet them with one short line in character, maybe a hint of something fun to do here. No questions back needed.`,
      member: who.signedIn ? { userId: who.userId, name, ...(who.discordId ? { discordId: who.discordId } : {}) } : undefined, short: true, spoken: true
    };
  } else if (kind === 'wake') {
    const ok = who.signedIn
      ? await underLimits([[`wake:${who.id}:10m`, 8, 600], [`wake:${who.id}:d`, 30, 86400], ['wake:site:d', await limitOf('antWakeDay'), 86400]])
      : await underLimits([[`wake:${who.id}:10m`, 4, 600], [`wake:${who.id}:d`, 30, 86400], ['wake:site:d', await limitOf('antWakeDay'), 86400]]);
    if (!ok) return res.status(429).json({ ok: false, error: 'Ant-Thony rolled over and went back to sleep.' });
    body = {
      scene: `You were fast asleep in your little house by the pond in the Hub of Rebel Universe, the Rebel Ants' 3D world (you sleep there from 2 to 7 in the morning, New York time). ${dad ? `Your dad just walked in and woke you up. ${DAD}` : `${who.signedIn ? name : 'A guest player'} just walked into your house and woke you up.`} Sit up and say one short, funny, sleepy line in character: groggy, a little grumpy, but glad to see them, and happy to help with Universe. No questions back needed.`,
      member: who.signedIn ? { userId: who.userId, name, ...(who.discordId ? { discordId: who.discordId } : {}) } : undefined, short: true, spoken: true
    };
  } else {
    question = clean(b.question, 300);
    if (question.length < 2) return res.status(400).json({ ok: false, error: 'Type a question first' });
    const ok = who.signedIn
      ? await underLimits([[`ask:${who.id}:10m`, 12, 600], [`ask:${who.id}:d`, 60, 86400], ['ask:site:d', await limitOf('antAskDay'), 86400]])
      : await underLimits([[`ask:${who.id}:10m`, 6, 600], [`ask:${who.id}:d`, 40, 86400], ['ask:site:d', await limitOf('antAskDay'), 86400]]);
    if (!ok) return res.status(429).json({ ok: false, error: 'Ant-Thony needs a breather: ask again in a few minutes.' });
    // the talk so far, from this server's copy (the page's own copy is for its screen only)
    const lines = (await convLines(who)).map((l) => ({ name: l.w === 'him' ? 'Ant-Thony' : (who.signedIn ? name : 'Guest'), text: clean(l.t, 400) })).filter((l) => l.text);
    lines.push({ name: who.signedIn ? name : 'Guest', text: question });
    body = {
      scene: `You are ${at}. ${dad ? `Your dad walked up to you and typed a question. ${DAD} Answer him as his son and as a guide to Universe` : `${who.signedIn ? name : 'A guest player'} walked up to you and typed a question. Answer it as their buddy and guide to Universe`}: how to play, what a game or thing is, where something is, how to fix a problem. Keep it short and clear.`,
      member: who.signedIn ? { userId: who.userId, name, ...(who.discordId ? { discordId: who.discordId } : {}) } : undefined, transcript: lines.slice(-12), spoken: true, canTip: who.signedIn
    };
  }
  // his guide to Universe goes to the economy by itself after an update (once, by the first talk that finds it older);
  // the answer waits at most 6 s for it (the send carries on meanwhile and this reply may still use the old one)
  await Promise.race([ensureGuide(), new Promise((ok) => setTimeout(ok, 6000))]);
  let r;
  try { r = await econCall('/api/anthony/reply', body, 'POST', 45000); }
  catch (e) { return res.status(e.status || 502).json({ ok: false, error: e.status === 503 ? 'Ant-Thony is not connected yet.' : 'Ant-Thony did not answer: try again.' }); }
  const d = r.data || {};
  if (!r.ok || !d.ok || !d.reply) {
    if (d.error === 'daily_cap' || r.status === 429) return res.status(429).json({ ok: false, error: 'Ant-Thony has talked all day: come back tomorrow.' });
    if (r.status === 401 || r.status === 403) return res.status(503).json({ ok: false, error: 'Ant-Thony is not connected yet.' });
    return res.status(502).json({ ok: false, error: 'Ant-Thony lost his train of thought: try again.' });
  }
  // his rules (the economy's): no casino words, points are loyalty points. A reply that slips is not shown or spoken in
  // Universe: a neutral line takes its place (the first live check: asked about slots, he said luck, jackpot, odds)
  let reply = clean(d.reply, 900);
  const slip = CASINO.exec(reply);
  if (slip) { console.warn('[anthony] reply held back:', slip[0].toLowerCase()); reply = HELD; }
  // into their talk as it was shown and said (a held reply: the line that took its place)
  await convAdd(who, kind === 'ask' ? [{ w: 'me', t: question }, { w: 'him', t: reply }] : [{ w: 'him', t: reply }]);
  return res.status(200).json({ ok: true, reply, ...(slip ? { held: true } : {}), ...(Number(d.tipped) > 0 ? { tipped: Math.round(Number(d.tipped)) } : {}), voiceToken: voiceToken(reply, who) });
}
