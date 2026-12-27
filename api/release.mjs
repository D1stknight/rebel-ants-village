// Admin Hub "Go live" page (Dec 26, Miguel: doing it without Claude): dev -> the live site, and back to an earlier live version.
// GET  (admin) -> { ok, live { sha, at, title, build, wentBack }, dev { sha, at, title, build, ahead }, changes [{ sha, at, title }],
//                   check { status, conclusion, at, url } | null (the robot's start-up check of exactly this dev version), versions [{ sha, at, title }] }
// POST (admin) { action: 'check' }                         -> starts the start-up check of dev (.github/workflows/site-check.yml)
//              { action: 'live', sha, confirm? }           -> dev, exactly at sha, becomes the live site (merge into main). Needs its Vercel
//                                                             build to be done; without a passed check it answers needsConfirm first
//              { action: 'back', sha, live }               -> main gets the files of an earlier live version as a new commit (nothing is erased,
//                                                             dev keeps everything; players' saves, points and forges are not files and stay)
import { isAdminRequest } from './_admin-auth.mjs';

const REPO = '/repos/D1stknight/rebel-ants-village', WORKFLOW = 'site-check.yml', SHA = /^[0-9a-f]{40}$/, BACK = 'Go back to ';

async function gh(path, opts = {}) {
  const token = process.env.GITHUB_TOKEN || '';
  const r = await fetch('https://api.github.com' + REPO + path, { ...opts, headers: { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'rebel-ants-village', ...(opts.body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) } });
  const t = await r.text(); let body = null; try { body = t ? JSON.parse(t) : null; } catch (e) {}
  return { status: r.status, ok: r.ok, body };
}
async function need(path, opts) { const r = await gh(path, opts); if (!r.ok) throw new Error(`GitHub answered ${r.status}${r.body?.message ? ': ' + r.body.message : ''}`); return r.body; }
const post = (path, body, method = 'POST') => gh(path, { method, body: JSON.stringify(body) });
const brief = (c) => ({ sha: c.sha, at: c.commit.committer?.date || c.commit.author?.date || null, title: String(c.commit.message || '').split('\n')[0].slice(0, 160) });
const build = async (sha) => { const s = (await need(`/commits/${sha}/status`)).statuses?.find((x) => x.context === 'Vercel'); return s ? (s.state === 'success' ? 'ready' : s.state === 'pending' ? 'building' : 'failed') : 'building'; };
const checkOf = async (sha) => {
  const r = await gh(`/actions/workflows/${WORKFLOW}/runs?head_sha=${sha}&per_page=1`); if (!r.ok) return null;
  const w = r.body?.workflow_runs?.[0]; return w ? { status: w.status, conclusion: w.conclusion, at: w.run_started_at || w.created_at, url: w.html_url } : null;
};
// the live versions, newest first: main's own line of commits (a merge = one version). A merge's title says little: its second line is the PR's
async function versions(n = 12) {
  const out = []; const list = await need(`/commits?sha=main&per_page=100`), by = new Map(list.map((c) => [c.sha, c]));
  for (let c = list[0]; c && out.length < n; c = by.get(c.parents?.[0]?.sha)) {
    const l = String(c.commit.message || '').split('\n').map((x) => x.trim()).filter(Boolean); out.push({ ...brief(c), title: (/^Merge /.test(l[0] || '') && l[1] ? l[1] : l[0] || '').slice(0, 160) });
  }
  return out;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!isAdminRequest(req)) return res.status(401).json({ ok: false, error: 'Admin only' });
  const no = (error, more = {}, code = 409) => res.status(code).json({ ok: false, error, ...more });
  try {
    if (req.method === 'GET') {
      const [cmp, main, dev, vs] = await Promise.all([need('/compare/main...dev?per_page=100'), need('/commits/main'), need('/commits/dev'), versions()]);
      const [liveBuild, devBuild, check] = await Promise.all([build(main.sha), build(dev.sha), checkOf(dev.sha)]);
      const wentBack = String(main.commit.message || '').startsWith(BACK);
      return res.status(200).json({ ok: true, live: { ...brief(main), title: vs[0]?.title, build: liveBuild, wentBack }, dev: { ...brief(dev), build: devBuild, ahead: cmp.ahead_by },
        changes: (cmp.commits || []).filter((c) => c.parents.length < 2).reverse().slice(0, 40).map(brief), check, versions: vs.slice(1) });
    }
    if (req.method !== 'POST') return no('GET or POST', {}, 405);
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    if (b.action === 'check') {
      const r = await post(`/actions/workflows/${WORKFLOW}/dispatches`, { ref: 'dev' });
      if (r.status === 204 || r.status === 200) return res.status(200).json({ ok: true });
      return no(r.status === 404 ? 'The check is not on the live site yet: it works after the next time dev goes live.' : `The check did not start (GitHub ${r.status}).`);
    }
    if (b.action === 'live') {
      const sha = String(b.sha || ''); if (!SHA.test(sha)) return no('Which version?', {}, 400);
      const [dev, main] = await Promise.all([need('/commits/dev'), need('/commits/main')]);
      if (dev.sha !== sha) return no('Dev has changed since you opened this page. Press Look again first.');
      const wentBack = String(main.commit.message || '').startsWith(BACK);
      if (!wentBack && (await need('/compare/main...dev?per_page=1')).ahead_by === 0) return no('The live site already has everything from dev.');
      const bs = await build(sha); if (bs !== 'ready') return no(bs === 'failed' ? 'Dev did not build, so it cannot go live. Ask Claude to look.' : 'Dev is still building. Try again in a minute or two.');
      const ck = await checkOf(sha);
      if (ck?.conclusion !== 'success' && b.confirm !== true) return no(ck?.status && ck.status !== 'completed' ? 'The check is still running.' : ck ? 'The check found a problem on this version.' : 'This version has not been checked.', { needsConfirm: true });
      const message = `Go live: dev ${sha.slice(0, 7)} (Admin Hub)\n\n${brief(dev).title}`;
      let merged;
      if (wentBack) { // after a Go back a plain merge would keep the old files (main undid them): the live site takes dev's files as they are
        const c = await post('/git/commits', { message, tree: dev.commit.tree.sha, parents: [main.sha, sha] }); if (!c.ok) throw new Error(`GitHub answered ${c.status}: ${c.body?.message || ''}`);
        const u = await post('/git/refs/heads/main', { sha: c.body.sha, force: false }, 'PATCH'); if (!u.ok) return no('The live site changed at the same moment. Press Look again.'); merged = c.body.sha;
      } else {
        const m = await post('/merges', { base: 'main', head: sha, commit_message: message });
        if (m.status === 409) return no('Dev and the live site changed the same lines. Ask Claude to sort it out.');
        if (!m.ok) return no(`GitHub did not do it (${m.status}): ${m.body?.message || ''}`); merged = m.body?.sha || null;
      }
      console.log('[release] live', sha, '->', merged); return res.status(200).json({ ok: true, sha: merged });
    }
    if (b.action === 'back') {
      const sha = String(b.sha || ''), [main, vs] = await Promise.all([need('/commits/main'), versions(20)]);
      if (main.sha !== b.live) return no('The live site has changed since you opened this page. Press Look again first.');
      const v = vs.slice(1).find((x) => x.sha === sha); if (!v) return no('That is not one of the earlier live versions.', {}, 400);
      const old = await need('/commits/' + sha); if (old.commit.tree.sha === main.commit.tree.sha) return no('The live site already looks exactly like that version.');
      const c = await post('/git/commits', { message: `${BACK}${sha.slice(0, 7)} (Admin Hub)\n\n${v.title}`, tree: old.commit.tree.sha, parents: [main.sha] }); if (!c.ok) throw new Error(`GitHub answered ${c.status}: ${c.body?.message || ''}`);
      const u = await post('/git/refs/heads/main', { sha: c.body.sha, force: false }, 'PATCH'); if (!u.ok) return no('The live site changed at the same moment. Press Look again.');
      console.log('[release] back', sha, '->', c.body.sha); return res.status(200).json({ ok: true, sha: c.body.sha });
    }
    return no('Unknown action', {}, 400);
  } catch (e) { return no(String(e.message || e).slice(0, 220), {}, 502); }
}
