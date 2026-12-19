#!/usr/bin/env node
// tools/check-weather.mjs [--from YYYY-MM] [--months 12] [--quiet]
// Runs assets/village-climate.js over a year (from the 1st of this month, UTC, by default) for every village and checks:
// - dry weather (clear, heat, cold) is at least half of every season in every village;
// - storms are short (a storm spell at most 50 minutes) and weather lasts (the average spell over an hour);
// - the weather each village's secrets need comes at least every 48 hours (NEEDS), in every season;
// - every weather a badge asks for (clear, rain, storm, snow, fog, heat, cold) is somewhere in Universe at least every
//   48 hours, in every season;
// - the same input gives the same weather (a second build from scratch matches), and a page works it out fast.
// Prints each village's season shares and exits 1 when a check fails. Run it after changing a climate.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(here, '..', 'assets', 'village-climate.js');
function load() {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(SRC, 'utf8'), ctx, { filename: SRC });
  return ctx.VillageClimate;
}
const C = load();

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const now = new Date();
const [fy, fm] = (opt('--from', `${now.getUTCFullYear()}-${now.getUTCMonth() + 1}`)).split('-').map(Number);
const MONTHS = Number(opt('--months', 12));
const QUIET = args.includes('--quiet');
const T0 = Date.UTC(fy, fm - 1, 1), T1 = Date.UTC(fy, fm - 1 + MONTHS, 1);
const MIN = 60000, HOUR = 60 * MIN;
const VILLAGES = Object.keys(C.VILLAGE_CLIMATE);
const DRY = ['clear', 'heat', 'cold'];
const BADGE = { clear: ['clear'], rain: ['light-rain', 'heavy-rain'], storm: ['storm'], snow: ['snow'], fog: ['fog'], heat: ['heat'], cold: ['cold'] };
const fails = [];
const fail = (s) => fails.push(s);

// every village's spells over the range, cut to it, same weather joined across the month seams
function spells(v) {
  const out = [];
  for (let k = 0; k < MONTHS; k++) {
    const d = new Date(Date.UTC(fy, fm - 1 + k, 1)), y = d.getUTCFullYear(), m = d.getUTCMonth();
    const t1 = Date.UTC(y, m + 1, 1);
    for (const s of C.month(v, y, m)) {
      const a = Math.max(s.start, T0), b = Math.min(s.end, t1, T1);
      if (b <= a) continue;
      const last = out[out.length - 1];
      if (last && last.mode === s.mode && last.end === a) last.end = b;
      else out.push({ mode: s.mode, start: a, end: b });
    }
  }
  return out;
}
const ALL = Object.fromEntries(VILLAGES.map(v => [v, spells(v)]));

// season shares per village (by the month the time falls in)
const table = [];
for (const v of VILLAGES) {
  const per = {};
  for (const s of ALL[v]) {
    for (let x = s.start; x < s.end;) {
      const se = C.season(x), d = new Date(x), mEnd = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
      const y = Math.min(s.end, mEnd);
      (per[se] ||= { total: 0 })[s.mode] = (per[se][s.mode] || 0) + (y - x);
      per[se].total += y - x;
      x = y;
    }
  }
  for (const se of C.SEASONS) {
    const p = per[se]; if (!p) continue;
    const pct = (m) => 100 * (p[m] || 0) / p.total;
    const dry = DRY.reduce((a, m) => a + pct(m), 0);
    if (dry < 50) fail(`${v} ${se}: dry weather ${dry.toFixed(1)} % (under 50 %)`);
    table.push({ v, se, dry, row: Object.fromEntries(C.MODES.map(m => [m, pct(m)])) });
  }
  // spell lengths
  const lens = {};
  for (const s of ALL[v]) (lens[s.mode] ||= []).push((s.end - s.start) / MIN);
  const storms = lens.storm || [];
  const longStorm = Math.max(0, ...storms.filter((_, i) => true));
  if (longStorm > 50) fail(`${v}: a storm lasts ${longStorm} min (over 50)`);
  const all = ALL[v].map(s => (s.end - s.start) / MIN), mean = all.reduce((a, b) => a + b, 0) / all.length;
  if (mean < 60) fail(`${v}: weather lasts ${mean.toFixed(0)} min on average (under an hour)`);
  table.push({ v, lens: Object.fromEntries(Object.entries(lens).map(([m, l]) => [m, [l.length, Math.round(l.reduce((a, b) => a + b, 0) / l.length), Math.max(...l)]])), mean });
}

// gaps: the longest time between two qualifying spells (at least `minLen` minutes long), per season of the gap's start
function gaps(list, modes, minLen) {
  const q = list.filter(s => modes.includes(s.mode) && s.end - s.start >= minLen * MIN).sort((a, b) => a.start - b.start);
  const out = { max: 0, at: null, hoursPerWeek: 0 };
  let prevEnd = T0, total = 0;
  for (const s of q) {
    const g = s.start - prevEnd;
    if (g > out.max) { out.max = g; out.at = prevEnd; }
    prevEnd = Math.max(prevEnd, s.end); total += s.end - s.start;
  }
  if (T1 - prevEnd > out.max) { out.max = T1 - prevEnd; out.at = prevEnd; }
  out.hoursPerWeek = total / HOUR / ((T1 - T0) / (7 * 24 * HOUR));
  return out;
}
const needRows = [];
for (const [v, list] of Object.entries(C.NEEDS)) {
  for (const n of list) {
    const g = gaps(ALL[v], n.modes, 15);
    needRows.push({ v, need: n.id, maxGapH: g.max / HOUR, at: new Date(g.at).toISOString().slice(0, 16), perWeek: g.hoursPerWeek });
    if (g.max > 48 * HOUR) fail(`${v} ${n.id}: ${(g.max / HOUR).toFixed(1)} h without it (from ${new Date(g.at).toISOString()}), over 48 h`);
  }
}
// every badge weather somewhere: the union over the villages
const badgeRows = [];
for (const [b, modes] of Object.entries(BADGE)) {
  const union = VILLAGES.flatMap(v => ALL[v]).filter(s => modes.includes(s.mode));
  const g = gaps(union, modes, 10);
  badgeRows.push({ badge: b, maxGapH: g.max / HOUR, at: new Date(g.at).toISOString().slice(0, 16) });
  if (g.max > 48 * HOUR) fail(`badge weather ${b}: nowhere for ${(g.max / HOUR).toFixed(1)} h (from ${new Date(g.at).toISOString()}), over 48 h`);
}

// the same weather from scratch, and how fast a page works it out
function fingerprint(API) {
  let h = 2166136261;
  for (const v of VILLAGES) for (let k = 0; k < MONTHS; k++) {
    const d = new Date(Date.UTC(fy, fm - 1 + k, 1));
    for (const s of API.month(v, d.getUTCFullYear(), d.getUTCMonth())) {
      const str = v + s.mode + s.start + s.end;
      for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    }
  }
  return (h >>> 0).toString(16);
}
const fpA = fingerprint(C), fresh = load(), fpB = fingerprint(fresh);
if (fpA !== fpB) fail(`not repeatable: ${fpA} vs ${fpB}`);
const timeT = T0 + 17 * 24 * HOUR + 13 * HOUR + 7 * MIN;
const t0 = performance.now();
const probe = load();
for (const v of VILLAGES) probe.at(v, timeT);
const ms = performance.now() - t0;
const t1b = performance.now();
const g = probe.ground('hub', timeT);
const groundMs = performance.now() - t1b;
// each at() agrees with the spell list
for (const v of VILLAGES) {
  for (let i = 0; i < 200; i++) {
    const t = T0 + Math.floor(((i * 2654435761) >>> 0) / 4294967296 * (T1 - T0));
    const a = C.at(v, t), s = ALL[v].find(x => x.start <= t && t < x.end);
    if (!s || s.mode !== a.mode) { fail(`${v}: at() and the spell list disagree at ${new Date(t).toISOString()}`); break; }
    if (!(a.until > t) || a.next === a.mode && a.until < T1 - HOUR) { fail(`${v}: at() next change wrong at ${new Date(t).toISOString()}`); break; }
  }
}
// snow lies in winter: two hours after a winter snow spell ends (in clear or cold weather), the ground is still white
let snowChecks = 0;
for (const v of ['yamabushi', 'hub', 'ronin']) {
  for (const s of ALL[v]) {
    if (s.mode !== 'snow' || C.winterness(s.end) < .8) continue;
    const after = C.spellAt(v, s.end);
    if (!['clear', 'cold', 'fog'].includes(after.mode) || after.end - s.end < 2 * HOUR) continue;
    const gr = C.ground(v, s.end + 2 * HOUR);
    snowChecks++;
    if (gr.snow < .45) fail(`${v}: snow gone 2 h after a winter snowfall (${gr.snow.toFixed(2)} at ${new Date(s.end + 2 * HOUR).toISOString()})`);
    if (snowChecks > 30) break;
  }
}

if (!QUIET) {
  const f = (x) => x.toFixed(0).padStart(3);
  console.log(`village-climate v${C.VERSION}: ${new Date(T0).toISOString().slice(0, 10)} to ${new Date(T1).toISOString().slice(0, 10)} (UTC), fingerprint ${fpA}`);
  console.log('share of time (%)          dry clear l-rain h-rain storm fog heat cold snow');
  for (const r of table) if (r.se) console.log(`${(r.v + ' ' + r.se).padEnd(26)}${f(r.dry)}  ${C.MODES.map(m => f(r.row[m])).join('   ')}`);
  console.log('\nspells (count, average min, longest min)');
  for (const r of table) if (r.lens) console.log(`${r.v.padEnd(12)} avg ${r.mean.toFixed(0)} min  ` + Object.entries(r.lens).map(([m, [n, a, x]]) => `${m} ${n}/${a}/${x}`).join('  '));
  console.log('\nsecrets\' weather (longest gap, hours a week)');
  for (const r of needRows) console.log(`${r.v.padEnd(12)} ${r.need.padEnd(7)} longest gap ${r.maxGapH.toFixed(1).padStart(5)} h (from ${r.at})  ${r.perWeek.toFixed(1)} h a week`);
  console.log('\nbadge weather somewhere in Universe (longest gap)');
  for (const r of badgeRows) console.log(`${r.badge.padEnd(6)} ${r.maxGapH.toFixed(1).padStart(5)} h (from ${r.at})`);
  console.log(`\nat() for ${VILLAGES.length} villages from scratch: ${ms.toFixed(1)} ms; ground(): ${groundMs.toFixed(1)} ms (hub ${JSON.stringify({ wet: +g.wet.toFixed(2), snow: +g.snow.toFixed(2) })}); winter snow checks ${snowChecks}`);
}
if (fails.length) { console.log('\nFAIL\n' + fails.map(s => '- ' + s).join('\n')); process.exit(1); }
console.log(`\nOK: ${VILLAGES.length} villages, ${MONTHS} months, ${needRows.length} secrets' needs, ${badgeRows.length} badge weathers`);
