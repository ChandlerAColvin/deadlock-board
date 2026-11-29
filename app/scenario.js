// Holoboard scenarios: a situation on the board, a question about it ("what do you do here?"), and the answer as a
// few steps of moves with a note each. No DOM here, so it is tested in Node (tests/scenario.test.js); app/ui.js draws
// the Scenarios tab and plays the steps.
//
// A snapshot is what the board shows at one moment: heroes (place, upper floor, dead or alive, distance circle), lane
// fronts, lane states, trooper counts, drawings, the match (clock, objectives taken, Mid-Boss, Rejuvenator), the
// camera, and which team is at the bottom. Every step stores a whole snapshot (small: a few kB), so a step can be
// shown on its own and edited without touching the others.
//
// Anything read from a file, a link or a pasted code goes through clean(): only known fields, in range, strings cut
// to length. Strings are still escaped wherever they are shown.
(function (root) {
  'use strict';

  const VERSION = 1;
  const FORMAT = 'holoboard-scenario';
  const MAX = { title: 120, question: 600, note: 600, steps: 40, drawings: 300, drawPts: 6000, ents: 4000, list: 500 };
  const TEAMS = ['amber', 'sapphire'];
  const KEY = /^[A-Za-z0-9_:.-]{1,80}$/;
  const LANE = /^[a-z][a-z0-9_]{0,23}$/;

  // ---------- small checks ----------
  const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  function num(x, lo, hi, def) {
    const n = typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' ? Number(x) : NaN;
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def;
  }
  function str(x, max) {
    if (x == null) return '';
    // Control characters out (new lines and tabs stay), then cut to length.
    return String(x).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, max);
  }
  const r4 = x => Math.round(x * 1e4) / 1e4;         // board units 0..1: 0.0001 = 5 cm, plenty
  const r1 = x => Math.round(x * 10) / 10;
  // Any plain JSON value, bounded (for engine fields whose inner shape the engine owns: rift and power claims).
  function plain(x, depth) {
    if (x == null || typeof x === 'boolean') return x ?? null;
    if (typeof x === 'number') return Number.isFinite(x) ? x : null;
    if (typeof x === 'string') return str(x, 200);
    if ((depth || 0) >= 5) return null;
    if (Array.isArray(x)) return x.slice(0, 300).map(v => plain(v, (depth || 0) + 1));
    if (isObj(x)) {
      const o = {};
      let n = 0;
      for (const k of Object.keys(x)) {
        if (!KEY.test(k) || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
        if (++n > 300) break;
        o[k] = plain(x[k], (depth || 0) + 1);
      }
      return o;
    }
    return null;
  }

  // ---------- snapshot ----------
  function cleanHero(h, i) {
    h = isObj(h) ? h : {};
    const out = {
      slot: Math.round(num(h.slot, 0, 5, i % 6)),
      team: TEAMS.includes(h.team) ? h.team : (i < 6 ? 'amber' : 'sapphire'),
      lane: LANE.test(h.lane || '') ? h.lane : null,
      name: str(h.name, 40) || 'Hero',
      u: r4(num(h.u, -0.1, 1.1, 0.5)),
      v: r4(num(h.v, -0.1, 1.1, 0.5)),
      deadUntil: h.deadUntil == null ? null : num(h.deadUntil, 0, 36000, null),
    };
    if (h.diedAt != null && Number.isFinite(num(h.diedAt, 0, 36000, NaN))) out.diedAt = num(h.diedAt, 0, 36000, 0);
    if (h.h != null && Number.isFinite(num(h.h, -300, 500, NaN))) out.h = r1(num(h.h, -300, 500, 0));
    const ring = num(h.ring, 0, 200, 0);
    if (ring > 0) out.ring = ring;
    return out;
  }
  function cleanLaneMap(x, fn) {
    const o = {};
    if (!isObj(x)) return o;
    let n = 0;
    for (const k of Object.keys(x)) { if (LANE.test(k) && ++n <= 12) { const v = fn(x[k]); if (v !== undefined) o[k] = v; } }
    return o;
  }
  function cleanMatch(m) {
    m = isObj(m) ? m : {};
    const ents = {};
    let n = 0;
    if (isObj(m.ents)) for (const id of Object.keys(m.ents)) {
      if (!KEY.test(id) || ++n > MAX.ents) continue;
      const e = m.ents[id];
      if (!isObj(e)) continue;
      const o = {};
      if (e.nextAt !== undefined) o.nextAt = e.nextAt === null ? null : num(e.nextAt, -1, 1e6, null);
      if (e.cleared !== undefined) o.cleared = typeof e.cleared === 'boolean' ? e.cleared : num(e.cleared, -1, 1e6, null);
      if (e.hp !== undefined) o.hp = num(e.hp, 0, 1e7, 0);
      if (Object.keys(o).length) ents[id] = o;
    }
    return {
      t: num(m.t, 0, 36000, 0),
      riftMode: m.riftMode === 'sim' ? 'sim' : 'window',
      seed: Math.round(num(m.seed, 0, 2 ** 31, 0)) || undefined,
      riftClaims: plain(isObj(m.riftClaims) ? m.riftClaims : {}),
      powerClaims: plain(isObj(m.powerClaims) ? m.powerClaims : {}),
      urnClaims: plain(isObj(m.urnClaims) ? m.urnClaims : {}),
      midboss: m.midboss == null ? undefined : plain(m.midboss),
      rejuv: m.rejuv == null ? null : plain(m.rejuv),
      ents,
    };
  }
  function cleanCamera(c) {
    if (!isObj(c)) return null;
    const out = { u: r4(num(c.u, -0.5, 1.5, 0.5)), v: r4(num(c.v, -0.5, 1.5, 0.5)), w: r1(num(c.w, 5, 1400, 1000)) };
    if (c.tilt != null && Number.isFinite(num(c.tilt, 0, 85, NaN))) out.tilt = r1(num(c.tilt, 0, 85, 0));
    if (c.yaw != null && Number.isFinite(num(c.yaw, -720, 720, NaN))) out.yaw = r1(num(c.yaw, -720, 720, 0));
    return out;
  }
  function cleanDrawings(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    let pts = 0;
    for (const d of list.slice(0, MAX.drawings)) {
      if (!isObj(d) || !Array.isArray(d.pts)) continue;
      const p = [];
      for (const q of d.pts) {
        if (pts >= MAX.drawPts) break;
        if (!Array.isArray(q)) continue;
        const u = num(q[0], -0.2, 1.2, NaN), v = num(q[1], -0.2, 1.2, NaN);
        if (!Number.isFinite(u) || !Number.isFinite(v)) continue;
        p.push([r4(u), r4(v)]); pts++;
      }
      if (p.length >= 2) out.push({ pts: p, color: /^#[0-9a-fA-F]{3,8}$/.test(d.color || '') ? d.color : '#ffffff' });
    }
    return out;
  }
  // A whole snapshot. Throws if it can't be a board (12 heroes needed: 6 a team).
  function clean(s) {
    if (!isObj(s)) throw new Error('not a board snapshot');
    if (!Array.isArray(s.heroes) || s.heroes.length !== 12) throw new Error('a board needs 12 heroes');
    return {
      heroes: s.heroes.map(cleanHero),
      fronts: cleanLaneMap(s.fronts, v => r4(num(v, 0, 1, 0.5))),
      laneStates: cleanLaneMap(s.laneStates, v => (isObj(v) ? { mode: /^[a-z]{1,16}$/.test(v.mode || '') ? v.mode : 'even', team: TEAMS.includes(v.team) ? v.team : 'amber' } : undefined)),
      laneTroops: cleanLaneMap(s.laneTroops, v => (isObj(v) ? {
        amber: v.amber == null ? null : Math.round(num(v.amber, 0, 99, 0)),
        sapphire: v.sapphire == null ? null : Math.round(num(v.sapphire, 0, 99, 0)),
      } : undefined)),
      drawings: cleanDrawings(s.drawings),
      match: cleanMatch(s.match),
      camera: cleanCamera(s.camera),
      flip: !!s.flip,
    };
  }
  // The board as it is now. S = the board's state (app/ui.js); extra = { camera, flip } from the map view.
  function capture(S, extra) {
    return clean({
      heroes: S.heroes, fronts: S.fronts, laneStates: S.laneStates, laneTroops: S.laneTroops, drawings: S.drawings,
      match: S.match && S.match.toJSON ? S.match.toJSON() : S.match,
      camera: extra && extra.camera, flip: extra && extra.flip,
    });
  }
  // Put a snapshot's pieces on the board state (copies, so editing the board never changes the saved scenario).
  // The match, the camera and the flip are the caller's (they need the engine and the view).
  function applyTo(S, snap) {
    const c = JSON.parse(JSON.stringify(snap));
    S.heroes = c.heroes;
    S.fronts = Object.assign(S.fronts || {}, c.fronts);
    S.laneStates = Object.assign(S.laneStates || {}, c.laneStates);
    for (const [k, v] of Object.entries(c.laneTroops)) S.laneTroops[k] = v;
    S.drawings = c.drawings;
    return S;
  }

  // ---------- scenario ----------
  let idSeq = 0;
  function newId() {
    return 's' + Date.now().toString(36) + (idSeq++).toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }
  function create(start, fields) {
    fields = fields || {};
    return { v: VERSION, id: newId(), title: str(fields.title, MAX.title), question: str(fields.question, MAX.question), start: clean(start), steps: [], created: Date.now() };
  }
  function cleanScenario(x) {
    if (!isObj(x)) throw new Error('not a scenario');
    if (x.format === FORMAT && isObj(x.scenario)) x = x.scenario;
    if (num(x.v, 0, 1e6, 0) > VERSION) throw new Error('made by a newer Holoboard: update to open it');
    const steps = Array.isArray(x.steps) ? x.steps.slice(0, MAX.steps) : [];
    return {
      v: VERSION,
      id: typeof x.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(x.id) ? x.id : newId(),
      title: str(x.title, MAX.title),
      question: str(x.question, MAX.question),
      start: clean(x.start),
      steps: steps.map(s => ({ note: str(isObj(s) ? s.note : '', MAX.note), snap: clean(isObj(s) ? s.snap : null) })),
      created: num(x.created, 0, 1e14, Date.now()),
    };
  }
  // A step list position: 0 = the situation, 1..n = answer steps.
  function snapAt(scn, i) { return i <= 0 ? scn.start : scn.steps[Math.min(i, scn.steps.length) - 1].snap; }

  // ---------- playing the answer ----------
  const ease = f => (f <= 0 ? 0 : f >= 1 ? 1 : f * f * (3 - 2 * f));
  // Heroes that changed place between two snapshots (same order: slot and team), with where from and to.
  function moves(a, b, minDist) {
    const out = [];
    const md = minDist ?? 0.004;                       // about 2 m
    for (let i = 0; i < Math.min(a.heroes.length, b.heroes.length); i++) {
      const p = a.heroes[i], q = b.heroes[i];
      if (Math.hypot(q.u - p.u, q.v - p.v) >= md || (p.h ?? null) !== (q.h ?? null)) out.push({ i, team: q.team, from: [p.u, p.v, p.h ?? null], to: [q.u, q.v, q.h ?? null] });
    }
    return out;
  }
  // The heroes and lane fronts part way from a to b (f 0..1, eased): pieces glide; deaths, rings and the rest switch
  // to b's at the end. Upper floors: a hero going from a bridge to the street keeps the bridge until halfway.
  function between(a, b, f) {
    const e = ease(f);
    const heroes = b.heroes.map((q, i) => {
      const p = a.heroes[i] || q;
      const h = Object.assign({}, f >= 1 ? q : p, { u: p.u + (q.u - p.u) * e, v: p.v + (q.v - p.v) * e });
      const ph = p.h ?? null, qh = q.h ?? null;
      if (ph != null && qh != null) h.h = ph + (qh - ph) * e;
      else if ((e < 0.5 ? ph : qh) != null) h.h = e < 0.5 ? ph : qh; else delete h.h;
      return h;
    });
    const fronts = {};
    for (const k of Object.keys(b.fronts)) fronts[k] = a.fronts[k] == null ? b.fronts[k] : a.fronts[k] + (b.fronts[k] - a.fronts[k]) * e;
    return { heroes, fronts };
  }
  // The camera part way (u, v straight; zoom evenly in log scale; tilt and yaw the short way round).
  function cameraBetween(a, b, f) {
    if (!a || !b) return b || a || null;
    const e = ease(f);
    const out = { u: a.u + (b.u - a.u) * e, v: a.v + (b.v - a.v) * e, w: Math.exp(Math.log(a.w) + (Math.log(b.w) - Math.log(a.w)) * e) };
    if (a.tilt != null || b.tilt != null) { const t0 = a.tilt ?? 0, t1 = b.tilt ?? 0; out.tilt = t0 + (t1 - t0) * e; }
    if (a.yaw != null || b.yaw != null) {
      const y0 = a.yaw ?? 0, y1 = b.yaw ?? 0;
      const d = ((y1 - y0) % 360 + 540) % 360 - 180;
      out.yaw = y0 + d * e;
    }
    return out;
  }

  // ---------- sharing ----------
  // A file: the scenario with a format tag, readable JSON.
  function toFile(scn) { return JSON.stringify({ format: FORMAT, v: VERSION, scenario: scn }, null, 1); }
  // From a file: one scenario, or several ({ format, scenarios: [...] }). Returns a list; bad entries are skipped and
  // counted (thrown only if nothing could be read).
  function fromFile(text) {
    let x;
    try { x = JSON.parse(text); } catch (e) { throw new Error('not a scenario file (not JSON)'); }
    const list = isObj(x) && Array.isArray(x.scenarios) ? x.scenarios.slice(0, MAX.list) : [x];
    const out = [];
    let bad = 0, lastErr = null;
    for (const s of list) { try { out.push(cleanScenario(s)); } catch (e) { bad++; lastErr = e; } }
    if (!out.length) throw lastErr || new Error('no scenarios in the file');
    out.skipped = bad;
    return out;
  }
  function toFileAll(list) { return JSON.stringify({ format: FORMAT, v: VERSION, scenarios: list }, null, 1); }

  // A code for links and chat: "H1" + base64url of the JSON squeezed with deflate (CompressionStream, in browsers and
  // Node 18+). A typical scenario with a few steps is 1-3 kB of code.
  const CODE_PREFIX = 'H1';
  async function squeeze(bytes, dir) {
    const S = dir === 'in' ? new CompressionStream('deflate-raw') : new DecompressionStream('deflate-raw');
    const out = new Response(new Blob([bytes]).stream().pipeThrough(S));
    return new Uint8Array(await out.arrayBuffer());
  }
  function b64url(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64url(t) {
    const s = atob(t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4));
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }
  async function encode(scn) {
    // Step snapshots repeat the match and lane data; deflate takes care of the repeats.
    return CODE_PREFIX + b64url(await squeeze(new TextEncoder().encode(JSON.stringify(cleanScenario(scn))), 'in'));
  }
  // Accepts the bare code, a link with #s=<code>, or text with either in it.
  function findCode(text) {
    const m = /(?:#s=|\b)(H1[A-Za-z0-9_-]{20,})/.exec(String(text || ''));
    return m ? m[1] : null;
  }
  async function decode(text) {
    const code = findCode(text);
    if (!code) throw new Error('no scenario code found');
    if (code.length > 400000) throw new Error('scenario code too long');
    let bytes;
    try { bytes = await squeeze(unb64url(code.slice(CODE_PREFIX.length)), 'out'); } catch (e) { throw new Error('the scenario code is damaged (copied only part of it?)'); }
    if (bytes.length > 4e6) throw new Error('scenario too big');
    let x;
    try { x = JSON.parse(new TextDecoder().decode(bytes)); } catch (e) { throw new Error('the scenario code is damaged'); }
    return cleanScenario(x);
  }

  const api = { VERSION, FORMAT, MAX, clean, capture, applyTo, create, cleanScenario, snapAt, moves, between, cameraBetween, ease, toFile, toFileAll, fromFile, encode, decode, findCode };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HB_SCENARIO = api;
})(typeof window !== 'undefined' ? window : globalThis);
