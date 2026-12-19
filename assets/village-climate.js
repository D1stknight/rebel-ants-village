// assets/village-climate.js: the weather in each village, the same for everyone who is there (Dec 19).
//
// It comes from the clock, so every page works out the same weather at the same moment with no server:
// - the season from the date: one Universe calendar for everyone (northern seasons by the UTC date), blended between
//   the middles of the seasons, so early December is still a little autumn and early March a little winter;
// - the village's own climate (CLIMATES: the share of time each kind of weather takes in each season);
// - a seeded run of weather events per village and UTC month (EVENTS): each lasts hours; rain builds up and eases off
//   (light, heavy, light); a storm builds through the rain, peaks for 25-45 minutes and eases off;
// - the weather a village's secrets need, at least every ~2 days (NEEDS: when none came, it is sent).
// The ground follows it (ground(): wet after rain, snow that lies for hours in winter), worked out the same way on
// every page from the last 12 hours.
// village.html (WeatherManager) plays it; tools/check-weather.mjs checks a year of it (run it after changing a climate).
// Only + - * / and Math.floor / Math.imul here: the same numbers in every browser.
(function (root) {
  'use strict';
  const VERSION = 1;
  const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
  const EPOCH = Date.UTC(2026, 0, 1);   // (at() looks back no further)
  const MODES = ['clear', 'light-rain', 'heavy-rain', 'storm', 'fog', 'heat', 'cold', 'snow'];
  const SEASONS = ['winter', 'spring', 'summer', 'autumn'];
  const SEASON_LABEL = { winter: 'Winter', spring: 'Spring', summer: 'Summer', autumn: 'Autumn' };
  // the middle of each season as the day of the year (from 0): Jan 15, Apr 15, Jul 15, Oct 15
  const CENTERS = [14.5, 104.5, 195.5, 287.5];

  // weather events: the parts in order, each [mode, shortest, longest minutes]
  const EVENTS = {
    clear: [['clear', 90, 240]],
    heat: [['heat', 120, 300]],
    cold: [['cold', 90, 240]],
    fog: [['fog', 60, 180]],
    snow: [['snow', 60, 180]],          // (with a cold spell first when it wasn't cold already)
    light: [['light-rain', 45, 120]],
    heavy: [['light-rain', 10, 20], ['heavy-rain', 45, 100], ['light-rain', 10, 20]],
    storm: [['light-rain', 10, 20], ['heavy-rain', 20, 30], ['storm', 25, 45], ['heavy-rain', 15, 25], ['light-rain', 10, 20]]
  };
  const SNOW_LEAD = ['cold', 15, 30];
  const EVENT_MEAN = {};
  for (const k of Object.keys(EVENTS)) EVENT_MEAN[k] = EVENTS[k].reduce((s, p) => s + (p[1] + p[2]) / 2, 0);

  // each climate: per season, the share of time (%) each kind of event takes. clear + heat + cold (dry weather) is at
  // least half of it everywhere, so the villages look as they were made most of the time. A storm event is mostly rain:
  // the storm itself is about a third of it.
  const CLIMATES = {
    // Hub, Samurai, Shogun, Bushi, Buke, Ashigaru
    temperate: {
      winter: { clear: 40, cold: 16, snow: 18, fog: 8, light: 8, heavy: 8, storm: 2 },
      spring: { clear: 46, heat: 4, cold: 4, fog: 10, light: 16, heavy: 13, storm: 7 },
      summer: { clear: 48, heat: 26, fog: 4, light: 8, heavy: 7, storm: 7 },
      autumn: { clear: 46, heat: 4, cold: 8, fog: 12, light: 13, heavy: 12, storm: 5 }
    },
    // Kenshi: bamboo, still ponds, a calm teal haze: soft rain and mist, few storms
    calm: {
      winter: { clear: 44, cold: 18, snow: 14, fog: 12, light: 8, heavy: 4 },
      spring: { clear: 46, heat: 2, cold: 4, fog: 14, light: 24, heavy: 8, storm: 2 },
      summer: { clear: 50, heat: 22, fog: 8, light: 12, heavy: 5, storm: 3 },
      autumn: { clear: 46, cold: 8, fog: 18, light: 20, heavy: 6, storm: 2 }
    },
    // Sohei: the warm temple mountain, golden haze
    temple: {
      winter: { clear: 42, cold: 18, snow: 14, fog: 8, light: 8, heavy: 8, storm: 2 },
      spring: { clear: 47, heat: 6, fog: 9, light: 19, heavy: 12, storm: 7 },
      summer: { clear: 44, heat: 32, fog: 4, light: 7, heavy: 7, storm: 6 },
      autumn: { clear: 44, heat: 10, cold: 4, fog: 10, light: 14, heavy: 12, storm: 6 }
    },
    // Yamabushi: the highest mountains, mist, snow most of the year (a little even in summer)
    mountain: {
      winter: { clear: 32, cold: 22, snow: 30, fog: 16 },
      spring: { clear: 41, cold: 12, snow: 10, fog: 17, light: 12, heavy: 5, storm: 3 },
      summer: { clear: 42, heat: 6, cold: 8, snow: 4, fog: 18, light: 12, heavy: 5, storm: 5 },
      autumn: { clear: 38, cold: 14, snow: 10, fog: 20, light: 12, heavy: 4, storm: 2 }
    },
    // Ronin: the darkest village, heavy low mist, always night (no heat haze)
    mist: {
      winter: { clear: 36, cold: 18, snow: 12, fog: 22, light: 8, heavy: 3, storm: 1 },
      spring: { clear: 45, cold: 8, fog: 22, light: 15, heavy: 7, storm: 3 },
      summer: { clear: 54, fog: 20, light: 13, heavy: 7, storm: 6 },
      autumn: { clear: 44, cold: 10, fog: 24, light: 12, heavy: 7, storm: 3 }
    },
    // Wokou: the coast, sea fog, stormy skies, little snow
    coast: {
      winter: { clear: 40, cold: 14, snow: 6, fog: 14, light: 12, heavy: 9, storm: 5 },
      spring: { clear: 47, heat: 6, fog: 15, light: 14, heavy: 11, storm: 7 },
      summer: { clear: 44, heat: 18, fog: 10, light: 10, heavy: 9, storm: 9 },
      autumn: { clear: 45, cold: 8, fog: 15, light: 12, heavy: 11, storm: 9 }
    },
    // Warrior: the battlefield, scarred dry earth, smoky dusty air, hot summers
    battlefield: {
      winter: { clear: 48, cold: 22, snow: 12, fog: 6, light: 8, heavy: 3, storm: 1 },
      spring: { clear: 52, heat: 12, fog: 6, light: 16, heavy: 8, storm: 6 },
      summer: { clear: 45, heat: 35, light: 6, heavy: 5, storm: 9 },
      autumn: { clear: 50, heat: 12, cold: 8, fog: 8, light: 12, heavy: 6, storm: 4 }
    },
    // Chumpz: the tropical cove, warm showers, storms late in the year, never snow or frost
    tropical: {
      winter: { clear: 62, heat: 20, fog: 2, light: 10, heavy: 4, storm: 2 },
      spring: { clear: 55, heat: 25, light: 12, heavy: 5, storm: 3 },
      summer: { clear: 46, heat: 28, light: 12, heavy: 7, storm: 7 },
      autumn: { clear: 48, heat: 20, light: 14, heavy: 9, storm: 9 }
    },
    // Saints of LA: mostly sun, rain in winter, the June gloom, never snow
    city: {
      winter: { clear: 66, cold: 6, fog: 6, light: 14, heavy: 6, storm: 2 },
      spring: { clear: 66, heat: 10, fog: 14, light: 8, heavy: 2 },
      summer: { clear: 55, heat: 33, fog: 10, light: 2 },
      autumn: { clear: 60, heat: 26, fog: 6, light: 6, heavy: 2 }
    },
    // Cute & Creepy: always night, fog banks, autumn storms, snow in winter (no heat haze)
    spooky: {
      winter: { clear: 36, cold: 16, snow: 20, fog: 22, light: 4, heavy: 1, storm: 1 },
      spring: { clear: 48, cold: 4, fog: 23, light: 17, heavy: 5, storm: 3 },
      summer: { clear: 52, fog: 22, light: 14, heavy: 6, storm: 6 },
      autumn: { clear: 40, cold: 10, fog: 28, light: 12, heavy: 5, storm: 5 }
    }
  };
  const CLIMATE_LABEL = {
    temperate: 'Temperate', calm: 'Calm', temple: 'Temple mountain', mountain: 'Mountain', mist: 'Misty',
    coast: 'Coast', battlefield: 'Dry battlefield', tropical: 'Tropical', city: 'Sunny city', spooky: 'Foggy'
  };
  const VILLAGE_CLIMATE = {
    hub: 'temperate', samurai: 'temperate', shogun: 'temperate', bushi: 'temperate', buke: 'temperate', ashigaru: 'temperate',
    kenshi: 'calm', sohei: 'temple', yamabushi: 'mountain', ronin: 'mist', wokou: 'coast', warrior: 'battlefield',
    chumpz: 'tropical', 'saints-la': 'city', 'cute-creepy': 'spooky'
  };

  // weather that must come round: a village's secrets need it (heavy rain or a storm: Hub Beneath the Roots, Buke Rain
  // on the Canals, Samurai Petal Storm, Sohei Maple Storm, Wokou Storm Surf; fog or rain: Ronin Causeway in the Fog),
  // and the badges' weather is always somewhere (storms on the Wokou coast, heat in the Chumpz cove, snow and frost on
  // Yamabushi's mountains all year). When none came for `every` hours, the event is sent at the next change. A page
  // can't see what came before the month began, so each month starts as if the last came 0.9 x `every` hours before.
  const STORMY = ['heavy-rain', 'storm'];
  const NEEDS = {
    hub: [{ id: 'stormy', modes: STORMY, event: 'heavy', every: 34 }],
    buke: [{ id: 'stormy', modes: STORMY, event: 'heavy', every: 34 }],
    samurai: [{ id: 'stormy', modes: STORMY, event: 'heavy', every: 34 }],
    sohei: [{ id: 'stormy', modes: STORMY, event: 'heavy', every: 34 }],
    wokou: [{ id: 'stormy', modes: STORMY, event: 'heavy', every: 34 }, { id: 'storm', modes: ['storm'], event: 'storm', every: 40 }],
    ronin: [{ id: 'misty', modes: ['fog', 'light-rain', 'heavy-rain', 'storm'], event: 'fog', every: 28 }],
    chumpz: [{ id: 'heat', modes: ['heat'], event: 'heat', every: 34 }],
    yamabushi: [{ id: 'snow', modes: ['snow'], event: 'snow', every: 34 }, { id: 'cold', modes: ['cold'], event: 'cold', every: 34 }]
  };

  // numbers from a seed: FNV-1a for the seed, mulberry32 for the run
  function hash32(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function climateOf(v) { return VILLAGE_CLIMATE[v] || 'temperate'; }
  function climateLabel(v) { return CLIMATE_LABEL[climateOf(v)]; }
  function yearInfo(t) {
    const y = new Date(t).getUTCFullYear(), s = Date.UTC(y, 0, 1);
    return { y, day: (t - s) / DAY, len: (Date.UTC(y + 1, 0, 1) - s) / DAY };
  }
  // [season a, season b, f]: the season's weights are (1 - f) a + f b
  function seasonMix(t) {
    const { day, len } = yearInfo(t);
    for (let i = 0; i < 4; i++) {
      const a = CENTERS[i], b = i < 3 ? CENTERS[i + 1] : CENTERS[0] + len;
      if (day >= a && day < b) return [i, (i + 1) % 4, (day - a) / (b - a)];
    }
    const a = CENTERS[3] - len, b = CENTERS[0];      // the first half of January: autumn into winter
    return [3, 0, (day - a) / (b - a)];
  }
  // how much winter there is in the season (0-1): snow lies longer
  function winterness(t) {
    const [a, b, f] = seasonMix(t);
    return a === 0 ? 1 - f : b === 0 ? f : 0;
  }
  // the season by the month (what players are told): December to February is winter
  function season(t) {
    return ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][new Date(t).getUTCMonth()];
  }
  function seasonLabel(t) { return SEASON_LABEL[season(t)]; }
  // how likely each kind of event is to start at time t (the share of time it should take over its average length)
  function weightsAt(v, t) {
    const c = CLIMATES[climateOf(v)], [a, b, f] = seasonMix(t), A = c[SEASONS[a]], B = c[SEASONS[b]], w = {};
    for (const k of Object.keys(EVENTS)) {
      const share = (1 - f) * (A[k] || 0) + f * (B[k] || 0);
      if (share > 0) w[k] = share / EVENT_MEAN[k];
    }
    return w;
  }
  function pick(v, t, rand) {
    const w = weightsAt(v, t);
    let sum = 0;
    for (const k in w) sum += w[k];
    let r = rand() * sum;
    for (const k in w) { r -= w[k]; if (r < 0) return k; }
    return 'clear';
  }
  // one village's weather for one UTC month: spells { mode, start, end } (ms) back to back from the 1st, 00:00 UTC; the
  // last one may run past the month's end (the next month starts its own run there)
  function build(v, y, m) {
    const t0 = Date.UTC(y, m, 1), t1 = Date.UTC(y, m + 1, 1);
    const rand = rng(hash32(VERSION + '|' + v + '|' + y + '-' + m));
    const needs = (NEEDS[v] || []).map(n => ({ n, met: t0 - .9 * n.every * HOUR }));
    const out = [];
    let t = t0, prev = null;
    while (t < t1) {
      let ev = null;
      for (const s of needs) if (!ev && t - s.met >= s.n.every * HOUR) ev = s.n.event;   // overdue: it comes now
      if (!ev) ev = pick(v, t, rand);
      const parts = EVENTS[ev].slice();
      if (ev === 'snow' && prev !== 'cold' && prev !== 'snow') parts.unshift(SNOW_LEAD);
      for (const [mode, lo, hi] of parts) {
        const dur = (lo + Math.floor(rand() * (hi - lo + 1))) * MIN;
        const last = out[out.length - 1];
        if (last && last.mode === mode) last.end += dur;
        else out.push({ mode, start: t, end: t + dur });
        t += dur; prev = mode;
        for (const s of needs) if (s.n.modes.includes(mode)) s.met = t;
      }
    }
    return out;
  }
  const cache = new Map();
  function month(v, y, m) {
    const key = v + '|' + y + '-' + m;
    let list = cache.get(key);
    if (!list) {
      list = build(v, y, m);
      if (cache.size > 120) cache.clear();
      cache.set(key, list);
    }
    return list;
  }
  // the spell at time t (its end cut at the month's end, where the next month's run starts)
  function spellAt(v, t) {
    const d = new Date(t), y = d.getUTCFullYear(), m = d.getUTCMonth();
    const list = month(v, y, m), t1 = Date.UTC(y, m + 1, 1);
    let lo = 0, hi = list.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (list[mid].start <= t) lo = mid; else hi = mid - 1;
    }
    const s = list[lo];
    return { mode: s.mode, start: s.start, end: Math.min(s.end, t1) };
  }
  // the weather in village v at time t: { mode, since, until (the next change), next (the weather after it) }
  function at(v, t) {
    if (t == null) t = Date.now();
    const s = spellAt(v, t);
    let until = s.end, next = null, since = s.start;
    for (let i = 0; i < 48 && !next; i++) {
      const n = spellAt(v, until);
      if (n.mode !== s.mode) next = n.mode; else until = n.end;
    }
    for (let i = 0; i < 48 && since > EPOCH; i++) {
      const p = spellAt(v, since - 1);
      if (p.mode !== s.mode) break;
      since = p.start;
    }
    return { village: v, mode: s.mode, since, until, next: next || s.mode, season: season(t), climate: climateOf(v) };
  }
  // the changes in village v from t over the next `hours`: [{ mode, at }] (the first is the weather at t)
  function forecast(v, t, hours) {
    if (t == null) t = Date.now();
    const end = t + (hours || 12) * HOUR, out = [];
    let x = t;
    while (x < end && out.length < 64) {
      const s = spellAt(v, x);
      if (!out.length || out[out.length - 1].mode !== s.mode) out.push({ mode: s.mode, at: x });
      x = s.end;
    }
    return out;
  }
  // when one of `modes` next comes to village v after t (within `hours`): { mode, at } or null (now: at = t)
  function nextOf(v, modes, t, hours) {
    if (t == null) t = Date.now();
    const end = t + (hours || 96) * HOUR;
    let x = t;
    for (let i = 0; i < 400 && x < end; i++) {
      const s = spellAt(v, x);
      if (modes.includes(s.mode)) return { mode: s.mode, at: x, until: s.end };
      x = s.end;
    }
    return null;
  }

  // the ground: how wet it is and how much snow lies (0-1). The same step runs every frame in village.html (with the
  // weather's rain and snow as it fades in), and over the last 12 hours when a page opens (ground()).
  const RAIN = { 'light-rain': .3, 'heavy-rain': .65, storm: 1 }, SNOWFALL = { snow: .8 };
  function groundStep(g, mode, rain, snow, winter, dt) {
    const wetTo = Math.min(1, rain * 1.6);                              // light rain leaves it half wet, heavy rain soaks it
    const dry = mode === 'heat' ? 600 : (mode === 'fog' || mode === 'cold' || mode === 'snow') ? 2400 : 1200; // seconds to dry
    g.wet = g.wet < wetTo ? Math.min(wetTo, g.wet + dt * rain / 20) : Math.max(wetTo, g.wet - dt / dry);
    const frost = mode === 'cold' ? .28 : 0;                            // a cold day frosts the ground (a thin snow cover)
    if (snow > .05) g.snow = Math.min(1, g.snow + dt * snow / 24);      // white within half a minute
    else if (g.snow < frost) g.snow = Math.min(frost, g.snow + dt / 90);
    else {
      // seconds to melt: snow lies for hours in winter, minutes in summer, and rain washes it away
      const melt = mode === 'cold' ? 21600 : mode === 'heavy-rain' || mode === 'storm' ? 480 : mode === 'light-rain' ? 1200
        : mode === 'heat' ? 240 : 240 + winter * 25000;
      g.snow = Math.max(frost, g.snow - dt / melt);
    }
    return g;
  }
  function ground(v, t, back) {
    if (t == null) t = Date.now();
    const g = { wet: 0, snow: 0 };
    let x = t - (back || 12 * HOUR);
    while (x < t) {
      const s = spellAt(v, x), end = Math.min(s.end, t), w = winterness(x);
      for (let y = x; y < end; y += MIN) groundStep(g, s.mode, RAIN[s.mode] || 0, SNOWFALL[s.mode] || 0, w, Math.min(MIN, end - y) / 1000);
      x = end;
    }
    return g;
  }

  const API = {
    VERSION, MODES, SEASONS, CLIMATES, CLIMATE_LABEL, VILLAGE_CLIMATE, NEEDS, EVENTS, RAIN, SNOWFALL,
    climateOf, climateLabel, season, seasonLabel, seasonMix, winterness, weightsAt, month, spellAt, at, forecast, nextOf,
    ground, groundStep
  };
  root.VillageClimate = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
