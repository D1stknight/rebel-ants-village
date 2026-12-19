// The chat's text rules (see index.js): what a message may hold, and the filter every message goes through on the room
// server before anyone sees it. Swear words and slurs are starred out (obscenity's English list, which also reads
// leetspeak, look-alike letters, stretched letters and spaced-out letters, plus the admins' own words); links are taken
// out unless the admins allow them (Rebel Ants' own sites always stay): fake mint and wallet links are the usual scam.
import { RegExpMatcher, TextCensor, englishDataset, englishRecommendedTransformers, parseRawPattern, asteriskCensorStrategy, keepStartCensorStrategy } from 'obscenity';

export const MAX_CHARS = 280;
const built = englishDataset.build();
// telling someone to hurt themselves, and a slur the list lacks ('|' = the edge of a word)
const EXTRA = ['|kys|', '|kill yourself', '|kill urself', '|kill your self', '|neck yourself', '|spic|', '|spics|'];
const matcher = new RegExpMatcher({
  blacklistedTerms: [...built.blacklistedTerms, ...EXTRA.map((p, k) => ({ id: 100000 + k, pattern: parseRawPattern(p) }))],
  whitelistedTerms: [...built.whitelistedTerms, 'shiitake', 'dick grayson', 'moby dick', 'penistone'],
  ...englishRecommendedTransformers
});
const censor = new TextCensor().setStrategy(keepStartCensorStrategy(asteriskCensorStrategy()));
const stars = w => { const c = [...w]; return c[0] + '*'.repeat(Math.max(1, c.length - 1)); };

// what is left of a message once invisible and control characters are gone: one line, single spaces
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\uffa0\ufff0-\ufffb]/g;
export function cleanText(v) {
  let s = typeof v === 'string' ? v.slice(0, 2000) : '';
  s = s.normalize('NFKC').replace(INVISIBLE, ' ');
  s = s.replace(/(\p{M}{2})\p{M}+/gu, '$1'); // stacked accents (the "zalgo" look): two at most on a letter
  return s.replace(/\s+/g, ' ').trim();
}
export const charCount = s => [...s].length;

// links: whole addresses, and bare names with a usual ending (discord.gg/abc, free-mint.xyz)
const TLD = 'com|net|org|io|xyz|gg|app|me|co|ly|link|site|online|club|live|art|ai|dev|fun|top|pro|shop|store|info|biz|us|uk|ca|de|ru|cn|tk|ml|ga|cf|gq|eth|nft|sol|lol|vip|win|bet|cc|tv|to|sh|is|so|in|au|nl|fr|es|it|pl|ch|se|jp|kr|vn|ph|sg|nz|ie|claims?|gift|money|network|finance|exchange|wallet|zone|space|tech|world|today|click|page|icu|cyou|rest|bond';
const END = String.raw`[^\s.,!?;:)\]'"]`; // (a link never ends on the punctuation after it)
const LINK = new RegExp(String.raw`(?:https?:\/\/|www\.)(?:[^\s]*${END})?|(?<![\p{L}\p{N}@.-])(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.)+(?:${TLD})(?![\p{L}\p{N}-])(?::\d{1,5})?(?:[\/?#](?:[^\s]*${END})?)?`, 'giu');
const OURS = /^(?:https?:\/\/)?(?:[a-z0-9-]+\.)*(?:rebelants\.io|rebeluniverse\.io)(?:[:\/?#]|$)/i;
// spaced-out letters ("f u c k", "s.h.i.t"): the run read as one word
const SPACED = /(?<![\p{L}\p{N}])(?:[\p{L}\p{N}][ ._*~-]){2,}[\p{L}\p{N}](?![\p{L}\p{N}])/gu;

function ownWords(list) {
  const words = (Array.isArray(list) ? list : []).map(w => cleanText(String(w)).toLowerCase()).filter(w => w.length >= 2 && w.length <= 40);
  if (!words.length) return null;
  const esc = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.map(esc).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
}
let ownCache = { key: '', re: null };

// swear words and slurs starred (spaced-out letters read as one word first): the chat's filter, and the names'
function starWords(text) {
  let s = text, hits = 0;
  s = s.replace(SPACED, run => { const w = run.replace(/[ ._*~-]/g, ''); return matcher.hasMatch(w) ? (hits++, stars(w)) : run; });
  const found = matcher.getAllMatches(s, true);
  if (found.length) { hits += found.length; s = censor.applyTo(s, found); }
  return { text: s, hits };
}

// cfg: { filter (on unless false), links (allowed when true), words (the admins' own) } -> { text, hits }
export function filterText(text, cfg = {}) {
  let s = text, hits = 0;
  if (!cfg.links) s = s.replace(LINK, m => (OURS.test(m) ? m : (hits++, '[link]')));
  if (cfg.filter !== false) { const r = starWords(s); s = r.text; hits += r.hits; }
  const key = JSON.stringify(cfg.words || []);
  if (ownCache.key !== key) ownCache = { key, re: ownWords(cfg.words) };
  if (ownCache.re) s = s.replace(ownCache.re, w => (hits++, stars(w)));
  return { text: s, hits };
}

// A player's name as everyone sees it (the ticket's: a Discord name or a name account's, which Universe signs but does not
// choose). One line of NAME_MAX characters: no control, invisible or direction characters (they turn the text round or
// hide letters), at most two marks on a letter (the chat's rule), nothing that reads as markup (a tag goes, a lone < or >
// becomes ‹ ›), swear words and slurs starred (the chat's filter, always on for names; links stay: ENS names end in .eth).
// A name that passes for the team becomes 'Rebel ' + the first 4 characters of the account's own code (u); nothing left:
// 'Rebel'. Passing for the team, with look-alike letters (Cyrillic, Greek, small capitals, 4dm1n, St@ff) read as plain
// ones: a word of the name is admin, mod, moderator, staff or official (or their plurals; digits at a word's ends left
// out; words are split at spaces, punctuation and camelCase, and single letters in a row read as one word: A d m i n),
// or the letters and digits together hold rebelantsteam, teamrebelants, rebelantsadmin / staff / official / mod or
// antthony. Words that only hold one of those (Badminton, Staffordshire, Unofficial, Modding) stay.
export const NAME_MAX = 40;
const NAME_DROP = /[\p{Cf}\p{Cs}\u034f\u115f\u1160\u17b4\u17b5\u2060-\u206f\u2800\u3164\uffa0\ufff0-\ufffb]/gu; // (format and invisible characters, blank-looking fillers)
const STAFF_WORDS = new Set(['admin', 'admins', 'administrator', 'administrators', 'mod', 'mods', 'moderator', 'moderators', 'staff', 'staffer', 'official', 'officials']);
const STAFF_PHRASES = ['rebelantsteam', 'teamrebelants', 'rebelantsadmin', 'rebelantsstaff', 'rebelantsofficial', 'rebelantsmod', 'antthony'];
const fold = (from, to) => new Map([...from].map((c, k) => [c, [...to][k]]));
const FOLD_UP = fold('ΑΒΕΖΗΙΚΜΝΟΡΤΥΧАВЕКМНОРСТУХІЈЅ', 'abezhikmnoptyxabekmhopctyxijs'); // (capitals: before lowercasing, Greek Ν is n, its ν is v)
const FOLD = fold('аеёкмнорстухіїјѕԁԛԝӏһүαβγεηικμνορτυχωᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘʀꜱᴛᴜᴠᴡʏᴢıɩɡɑ', 'aeekmhopctyxiijsdqwlhyabyenikuvoptuxwabcdefghijklmnoprstuvwyziiga');
const LEET = fold('034578@$', 'oeastbas');
// the words of one reading of a name: split at anything not a letter or digit, single letters in a row joined (A d m i n),
// digits at a word's ends left out (Admin2)
function nameWords(v) {
  const out = [];
  for (const w of v.split(/[^\p{L}\p{N}]+/u).filter(Boolean)) {
    if ([...w].length === 1 && out.length && out[out.length - 1].single) out[out.length - 1].w += w;
    else out.push({ w, single: [...w].length === 1 });
  }
  return out.map(o => o.w.replace(/^\p{N}+|\p{N}+$/gu, '')).filter(Boolean);
}
export function impersonates(name) {
  const n = String(name).normalize('NFKC').replace(NAME_DROP, '')
    .replace(/(\p{Ll})(?=\p{Lu})/gu, '$1 ').replace(/(\p{Lu})(?=\p{Lu}\p{Ll})/gu, '$1 '); // (camelCase: AdminBob, xXAdminXx)
  const t = [...n].map(c => FOLD_UP.get(c) || c).join('').toLowerCase();
  const plain = [...t].map(c => FOLD.get(c) || c).join(''), leet = [...plain].map(c => LEET.get(c) || c).join('');
  return [plain, leet.replace(/[1|!]/g, 'i'), leet.replace(/[1|!]/g, 'l')].some(v => {
    const words = nameWords(v);
    if (words.some(w => STAFF_WORDS.has(w))) return true;
    const all = v.replace(/[^\p{L}\p{N}]/gu, '');
    return STAFF_PHRASES.some(p => all.includes(p));
  });
}
const nameMemo = new Map();
export function cleanName(v, u = '') {
  const raw = typeof v === 'string' ? v.slice(0, 400) : '', key = raw + '\u0000' + u;
  const hit = nameMemo.get(key); if (hit !== undefined) return hit;
  let s = raw.normalize('NFKC').replace(/\p{Cc}/gu, ' ').replace(NAME_DROP, '');
  s = s.replace(/<\/?[A-Za-z!?][^<>]*>/g, ' ').replace(/</g, '\u2039').replace(/>/g, '\u203a');
  s = s.replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/(^|\s)\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim();
  let out = [...starWords(s).text].slice(0, NAME_MAX).join('').trim();
  if (impersonates(s) || impersonates(out)) out = starWords('Rebel ' + (String(u).slice(0, 4) || 'Ant')).text;
  if (!out) out = 'Rebel';
  if (nameMemo.size > 2000) nameMemo.clear();
  nameMemo.set(key, out);
  return out;
}
