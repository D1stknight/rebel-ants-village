// Forge allowance (Phase 2) and price (Oct 20: a forge costs FORGE_PRICE Rebel Points, api/_forge-charge.mjs).
//   GET  ?tokenId=N[&collectionKey=][&quote=1] -> { wallet, owner (live ownerOf), isOwner, used, limit, left, open, price,
//                                        econ: { configured, signedIn }, lastCharge, chargeId (quote=1: holder + signed in) }
//   POST {tokenId, collectionKey?, chargeId} -> holder only (owner, or its delegate.xyz delegate), signed in to the Rebel
//                                        Economy: takes the price, then uses one of the Rebel's forges (counted on the
//                                        owner) and opens a 24 h forge window; a retried chargeId never charges twice
//   POST {action:'reset', tokenId}    -> admin: gives the Rebel all of its forges back
// resting: true while Meshy credits are low or OpenAI refuses the account (api/_forge-rest.mjs): no quote, a new forge is
// refused (code forge_resting, nothing charged) and a holder reading or starting is noted as waiting.
// redo: { note, at } = an admin gave this holder a free redo (api/_forge-redo.mjs): POST { redo: true } starts it, no points,
// no Rebel Economy sign-in and none of the Rebel's forges.
// Admin forges are free and never use a Rebel's allowance; asPlayer=1 (GET) / asPlayer: true (POST) = an admin forges
// like a holder, price included. FORGE_PRICE_POINTS=0 = free forges (the old flow).
import { isAdminRequest } from './_admin-auth.mjs';
import { enforceRateLimit } from './_guard.mjs';
import { walletOf, ownerOf, holderOf, forgeStatus, openForge, openFreeForge, resetForges, FORGE_LIMIT, TOKEN_ID } from './_wallet.mjs';
import { econReady, econSessionOf } from './_econ.mjs';
import { FORGE_PRICE, newQuote, lastCharge, startPaidForge, settleDue } from './_forge-charge.mjs';
import { RESTING_TEXT, forgeRest, noteWaiting } from './_forge-rest.mjs';
import { readyRedo, startRedo } from './_forge-redo.mjs';
import { bump } from './_site-stats.mjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const body = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch (e) { return {}; } })() : (req.body || {});
  const tokenId = String(req.query?.tokenId || body.tokenId || '');
  const col = String(req.query?.collectionKey || body.collectionKey || 'battle_for_colony');
  if (!TOKEN_ID.test(tokenId) || !/^[a-z0-9_]{1,60}$/.test(col)) return res.status(400).json({ ok: false, error: 'Missing Rebel token' });
  // Oct 21: an admin can try a paid forge as a player (the Forge's "Pay as a player"): every check and the price then
  // apply as for any holder
  const asPlayer = req.query?.asPlayer === '1' || body.asPlayer === true;
  const admin = isAdminRequest(req) && !asPlayer;
  const wallet = walletOf(req);
  try {
    if (req.method === 'GET') {
      // (Dec 18) each read asks the chain for the holder: 300 an hour per address (the Forge page reads it a few times a
      // visit); admins have no limit
      if (!(await enforceRateLimit(req, res, 'forge-status', 300, 3600, 'forge checks'))) return;
      const h = await holderOf(col, tokenId, wallet, { fresh: true }); const owner = h.owner;
      // a paid forge whose window ended without a character gives its points (and the forge) back here too
      if (FORGE_PRICE > 0) { try { await settleDue({ col, tok: tokenId }); } catch (e) { console.warn('[forge-start] settle', e.message); } }
      const st = await forgeStatus(col, tokenId, owner);
      const s = econSessionOf(req), pay = { price: FORGE_PRICE, econ: { configured: econReady(), signedIn: !!s } };
      // (Dec 19) the Forge rests while Meshy credits are low: a holder who comes to forge then is noted as waiting
      const rest = await forgeRest().catch(() => null);
      pay.resting = !!rest?.resting;
      if (h.holder && wallet && !admin) pay.redo = await readyRedo(col, tokenId, owner).catch(() => null);
      if (pay.resting && h.holder && wallet && !admin && !st.open) await noteWaiting({ wallet, col, tok: tokenId });
      if (FORGE_PRICE > 0 && wallet) pay.lastCharge = await lastCharge(col, tokenId, wallet).catch(() => null);
      if (FORGE_PRICE > 0 && req.query?.quote === '1' && h.holder && s && econReady() && !admin && !pay.resting) Object.assign(pay, await newQuote({ wallet, u: s.u, col, tok: tokenId }));
      return res.status(200).json({ ok: true, wallet, owner, isOwner: h.holder, delegate: h.via === 'delegate', admin, ...st, open: st.open ? { mine: !!wallet && st.open.wallet === wallet, startedAt: st.open.startedAt, n: st.open.n } : null, ...pay });
    }
    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });
    if (body.action === 'reset') {
      if (!admin) return res.status(401).json({ ok: false, error: 'Admin only' });
      await resetForges(col, tokenId, await ownerOf(col, tokenId));
      return res.status(200).json({ ok: true, used: 0, limit: FORGE_LIMIT, left: FORGE_LIMIT });
    }
    if (!(await enforceRateLimit(req, res, 'forge-start', 10, 86400, 'forge starts today'))) return;
    if (admin) { await bump({ 'forges:admin': 1 }); return res.status(200).json({ ok: true, admin: true, used: 0, limit: FORGE_LIMIT, left: FORGE_LIMIT }); }   // admin forges never use a Rebel's allowance
    if (!wallet) return res.status(401).json({ ok: false, error: 'Sign in with your wallet to forge', code: 'wallet_required' });
    if (body.redo === true) {
      const h = await holderOf(col, tokenId, wallet, { fresh: true });
      if (!h.owner) return res.status(502).json({ ok: false, error: 'Could not read the owner of this Rebel, try again', code: 'owner_unknown' });
      if (!h.holder) return res.status(403).json({ ok: false, error: 'Only the wallet that holds this Rebel (or its delegate.xyz delegate) can forge it', code: 'not_owner' });
      const st = await forgeStatus(col, tokenId, h.owner), allow = { used: st.used, limit: st.limit, left: st.left };
      if (st.open && st.open.wallet === wallet) return res.status(200).json({ ok: true, already: true, charged: 0, ...allow });   // a forge still open carries on; the redo waits
      if ((await forgeRest({ openai: 'charge' }).catch(() => null))?.resting) {
        await noteWaiting({ wallet, col, tok: tokenId });
        return res.status(503).json({ ok: false, error: RESTING_TEXT, code: 'forge_resting', resting: true });
      }
      const r = await startRedo({ col, tok: tokenId, owner: h.owner, wallet, open: () => openFreeForge(col, tokenId, wallet) });
      if (!r) return res.status(409).json({ ok: false, error: 'There is no free redo for this one now', code: 'no_redo' });
      if (!r.ok) return res.status(409).json({ ok: false, error: 'This forge is already starting', code: 'busy' });
      await bump({ 'forges:redo': 1 });
      return res.status(200).json({ ok: true, redo: true, charged: 0, ...allow });
    }
    const s = FORGE_PRICE > 0 ? econSessionOf(req) : null;
    if (FORGE_PRICE > 0 && !econReady()) return res.status(503).json({ ok: false, error: 'Forging opens once the Rebel Economy link is set up', code: 'econ_unavailable', price: FORGE_PRICE });
    if (FORGE_PRICE > 0 && !s) return res.status(401).json({ ok: false, error: `A forge takes ${FORGE_PRICE.toLocaleString('en-US')} Rebel Points: sign in to your Rebel Ants account (Discord, or a name and PIN) first`, code: 'econ_required', price: FORGE_PRICE });
    const h = await holderOf(col, tokenId, wallet, { fresh: true }); const owner = h.owner;
    if (!owner) return res.status(502).json({ ok: false, error: 'Could not read the owner of this Rebel, try again', code: 'owner_unknown' });
    if (!h.holder) return res.status(403).json({ ok: false, error: 'Only the wallet that holds this Rebel (or its delegate.xyz delegate) can forge it', code: 'not_owner' });
    if (FORGE_PRICE > 0) {
      const p = await startPaidForge({ chargeId: body.chargeId, wallet, owner, u: s.u, col, tok: tokenId });
      if (p.status === 200 && p.body?.ok && !p.body.already && p.body.charged > 0) await bump({ forges: 1, 'forge:pts': p.body.charged }); // (the dashboard)
      return res.status(p.status).json(p.body);
    }
    const st0 = await forgeStatus(col, tokenId, owner);                 // (an open forge carries on; a new one waits while the Forge rests)
    if (!(st0.open && st0.open.wallet === wallet) && (await forgeRest({ openai: 'charge' }).catch(() => null))?.resting) {
      await noteWaiting({ wallet, col, tok: tokenId });
      return res.status(503).json({ ok: false, error: RESTING_TEXT, code: 'forge_resting', resting: true });
    }
    const r = await openForge(col, tokenId, wallet, owner);
    if (!r.ok) {
      const error = r.reason === 'daily' ? 'This wallet has started enough forges for today. Come back tomorrow.'
        : r.reason === 'lifetime' ? 'This Rebel has been forged the most times it can be.'
        : `You have used all ${r.limit} of your forges for this Rebel`;
      return res.status(429).json({ ok: false, error, code: r.reason === 'daily' ? 'wallet_daily' : 'no_forges_left', used: r.used, limit: r.limit, left: r.left });
    }
    await bump({ forges: 1 });
    return res.status(200).json({ ok: true, used: r.used, limit: r.limit, left: r.left });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message || 'Forge start failed' });
  }
}
