// The quests' words changed in the Village Builder (Dec 26): POST (admin) { id, words { title?, description?, offer?[], steps? { <step>: { objective?, say?[] } } } }
// joins them into assets/quest-words.json on dev, as a Hard Save does a layout; players get them with the next Go live. Only
// words: which quests and steps there are, and what they ask for, stays in village.html.
import { isAdminRequest } from './_admin-auth.mjs';
const FILE = 'assets/quest-words.json', URL_ = 'https://api.github.com/repos/D1stknight/rebel-ants-village/contents/' + FILE, ID = /^[a-z0-9-]{1,80}$/i;
const line = (v, n = 600) => { const s = typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim() : ''; return s && s.length <= n ? s : null; };
const list = (v) => (Array.isArray(v) && v.length && v.length <= 24 && v.every((x) => line(x)) ? v.map((x) => line(x)) : null);
export function cleanWords(w) {
  const o = {}; if (!w || typeof w !== 'object') return null;
  if ('title' in w) { if (!(o.title = line(w.title, 90))) return null; } if ('description' in w) { if (!(o.description = line(w.description))) return null; } if ('offer' in w) { if (!(o.offer = list(w.offer))) return null; }
  for (const [k, s] of Object.entries(w.steps || {})) { if (!ID.test(k) || !s || typeof s !== 'object') return null; const t = {}; if ('objective' in s) { if (!(t.objective = line(s.objective, 300))) return null; } if ('say' in s) { if (!(t.say = list(s.say))) return null; } if (Object.keys(t).length) (o.steps ||= {})[k] = t; }
  return Object.keys(o).length ? o : null;
}
const gh = async (url, opts = {}) => { const r = await fetch(url, { ...opts, cache: 'no-store', headers: { accept: 'application/vnd.github+json', 'user-agent': 'rebel-ants-village', authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'content-type': 'application/json' } }); return { status: r.status, ok: r.ok, body: await r.json().catch(() => null) }; };
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store'); const no = (c, error) => res.status(c).json({ ok: false, error });
  if (!isAdminRequest(req)) return no(401, 'Admin only'); if (req.method !== 'POST') return no(405, 'POST only');
  if (!process.env.GITHUB_TOKEN) return no(500, 'The site has no GITHUB_TOKEN');
  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}, id = String(b.id || ''), w = cleanWords(b.words); if (!ID.test(id)) return no(400, 'Which quest?'); if (!w) return no(400, 'A line is empty or too long (600 letters at most).');
    for (let i = 0; i < 3; i++) {
      const cur = await gh(`${URL_}?ref=dev&_=${Date.now()}`); if (!cur.ok && cur.status !== 404) return no(502, `GitHub answered ${cur.status}`);
      const all = cur.ok ? JSON.parse(Buffer.from(cur.body.content, 'base64').toString('utf8')) : {}, o = (all[id] ||= {}); const { steps, ...rest } = w; Object.assign(o, rest); for (const k in steps || {}) (o.steps ||= {})[k] = { ...o.steps[k], ...steps[k] };
      const put = await gh(URL_, { method: 'PUT', body: JSON.stringify({ message: `save: words of the quest ${id}`, branch: 'dev', content: Buffer.from(JSON.stringify(all, null, 1) + '\n').toString('base64'), ...(cur.ok ? { sha: cur.body.sha } : {}) }) });
      if (put.ok) return res.status(200).json({ ok: true }); if (put.status !== 409 && put.status !== 422) return no(502, `GitHub answered ${put.status}`);
    }
    return no(409, 'Someone else saved at the same moment. Try again.');
  } catch (e) { console.error('[quest-words]', e.message); return no(500, 'It did not save'); }
}
