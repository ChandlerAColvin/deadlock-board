// Deadlock Board map: draws the map in SVG and handles zoom, pan, dragging and drawing.
// Holoboard 3D: when the city model is on this PC (app/view3d.js), zooming in past a lane-sized view switches to a
// 3D camera over the model. Everything on the board is then placed through P() (the 3D camera's projection) instead
// of the flat map's X()/Y(), in screen pixels, at its real height, and redrawn whenever the camera moves.
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };

  // Icons share a -16..16 box. currentColor = team colour where it matters.
  const SYMBOLS = {
    guardian: '<path d="M-7,14V0L-10,-3V-7H10V-3L7,0V14Z" fill="currentColor" stroke="#05080b" stroke-width="1.6"/><rect x="-4" y="-5" width="8" height="3" fill="#05080b" opacity=".55"/><path d="M0,-16C5,-11 5,-8 0,-6C-5,-8 -5,-11 0,-16Z" fill="#ffcf6e" stroke="#05080b" stroke-width=".8"/>',
    walker: '<path d="M-8,5L-14,15M-3,6L-5,15M3,6L5,15M8,5L14,15" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><path d="M-13,-7H13L10,6H-10Z" fill="currentColor" stroke="#05080b" stroke-width="1.6"/><path d="M-13,-2L-16,5M13,-2L16,5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M0,-16C5,-12 5,-9 0,-7C-5,-9 -5,-12 0,-16Z" fill="#ffcf6e" stroke="#05080b" stroke-width=".8"/>',
    base_guardian: '<path d="M-9,-7H9V2C9,9 0,13 0,13C0,13 -9,9 -9,2Z" fill="currentColor" stroke="#05080b" stroke-width="1.6"/><path d="M0,-15C4,-11 4,-9 0,-7C-4,-9 -4,-11 0,-15Z" fill="#ffcf6e"/>',
    shrine: '<path d="M0,-15L7,-2L5,14H-5L-7,-2Z" fill="currentColor" stroke="#05080b" stroke-width="1.6"/><path d="M0,-7L3,-1L0,6L-3,-1Z" fill="#fff" opacity=".8"/>',
    patron: '<circle r="15" fill="none" stroke="currentColor" stroke-width="2" opacity=".6"/><circle r="11" fill="currentColor" stroke="#05080b" stroke-width="1.6"/><path d="M-7,-3L-4,-8L0,-4L4,-8L7,-3Z" fill="#fff" opacity=".85"/><circle cy="3" r="3.5" fill="#fff" opacity=".9"/>',
    midboss: '<circle r="14" fill="#0b0f13" stroke="#ffcf6e" stroke-width="2.4"/><path d="M0,-11L3,-3L11,0L3,3L0,11L-3,3L-11,0L-3,-3Z" fill="#ffcf6e"/>',
    camp_small: '<path d="M0,-11L11,8H-11Z" fill="#3fd6c6" stroke="#05080b" stroke-width="1.6"/>',
    camp_medium: '<path d="M0,-13L11,5H-11Z" fill="#3fd6c6" stroke="#05080b" stroke-width="1.6"/><path d="M-10,10H10" stroke="#3fd6c6" stroke-width="3"/>',
    camp_large: '<path d="M0,-15L11,3H-11Z" fill="#3fd6c6" stroke="#05080b" stroke-width="1.6"/><path d="M-10,8H10M-10,13H10" stroke="#3fd6c6" stroke-width="3"/>',
    sinners: '<rect x="-9" y="-13" width="18" height="26" rx="4" fill="#22e4ff" stroke="#05080b" stroke-width="1.6"/><rect x="-6" y="-8" width="12" height="7" rx="1.5" fill="#24170a"/><text y="10" text-anchor="middle" font-size="10" font-weight="800" fill="#24170a">$</text>',
    urn_spawn: '<path d="M-6,-13H6V-10C12,-6 12,8 5,13H-5C-12,8 -12,-6 -6,-10Z" fill="#8ef0ff" stroke="#05080b" stroke-width="1.6"/><path d="M-6,-2H6" stroke="#05080b" stroke-width="1.5" opacity=".5"/>',
    urn_dropoff: '<circle r="13" fill="none" stroke="#8ef0ff" stroke-width="2.4" stroke-dasharray="4 3"/><path d="M0,-8V5M-5,1L0,7L5,1" stroke="#8ef0ff" stroke-width="2.6" fill="none" stroke-linecap="round"/>',
    powerup: '<path d="M0,-14L14,0L0,14L-14,0Z" fill="#4fe3ff" stroke="#05080b" stroke-width="1.6"/><path d="M0,-6L6,0L0,6L-6,0Z" fill="#05191d"/>',
    rift: '<circle r="13" fill="#2a1240" stroke="#c77dff" stroke-width="2.4"/><path d="M0,0C0,-4 5,-4 5,0C5,6 -6,6 -6,0C-6,-8 8,-9 9,0" fill="none" stroke="#e5c2ff" stroke-width="2"/>',
    snack: '<circle cy="2" r="9" fill="#7ee08a" stroke="#05080b" stroke-width="1.6"/><path d="M0,-6C2,-11 6,-11 7,-9C5,-6 2,-6 0,-6Z" fill="#3a8a43"/>',
    crate: '<rect x="-8" y="-8" width="16" height="16" rx="2" fill="#b98a4a" stroke="#05080b" stroke-width="1.6"/><path d="M-8,-8L8,8M8,-8L-8,8" stroke="#05080b" stroke-width="1" opacity=".45"/>',
    heavy_crate: '<rect x="-10" y="-9" width="20" height="18" rx="2" fill="#2a9d8f" stroke="#05080b" stroke-width="1.6"/><rect x="-7" y="-6" width="14" height="12" fill="none" stroke="#bff3ea" stroke-width="1.6"/><rect x="-3" y="-2" width="6" height="5" rx="1" fill="#ffcf6e" stroke="#05080b" stroke-width=".8"/>',
    vent: '<rect x="-10" y="2" width="20" height="9" rx="2" fill="#5d6c7a" stroke="#05080b" stroke-width="1.4"/><path d="M-6,4V9M-2,4V9M2,4V9M6,4V9" stroke="#05080b" stroke-width="1.2"/><path d="M-5,-1C-8,-5 -2,-7 -5,-12M1,-1C-2,-5 4,-7 1,-12M7,-1C4,-5 10,-7 7,-12" fill="none" stroke="#dfe8ef" stroke-width="1.8" stroke-linecap="round"/>',
    buff_box: '<rect x="-8" y="-8" width="16" height="16" rx="3" fill="#b48cff" stroke="#05080b" stroke-width="1.6"/><path d="M0,-5V5M-5,0H5" stroke="#1b0b33" stroke-width="2.4"/>',
    shop: '<rect x="-10" y="-6" width="20" height="17" rx="3" fill="#e8d7a8" stroke="#05080b" stroke-width="1.6"/><path d="M-5,-6C-5,-13 5,-13 5,-6" fill="none" stroke="#e8d7a8" stroke-width="2.4"/><text y="8" text-anchor="middle" font-size="11" font-weight="800" fill="#2a2210">$</text>',
    teleporter: '<circle r="11" fill="none" stroke="#c77dff" stroke-width="3"/><circle r="4" fill="#c77dff"/>',
    rope: '<path d="M0,-13V13" stroke="#c8b48a" stroke-width="2.6"/><circle cy="-13" r="3" fill="#c8b48a"/>',
    bell: '<path d="M-9,7C-8,-2 -7,-10 0,-10C7,-10 8,-2 9,7Z" fill="#ffcf6e" stroke="#05080b" stroke-width="1.4"/><circle cy="10" r="2.5" fill="#ffcf6e"/>',
    spawn: '<path d="M-10,12V-2L0,-11L10,-2V12Z" fill="currentColor" stroke="#05080b" stroke-width="1.6" opacity=".9"/>',
  };
  // Base icon size in map units at full map view.
  const SIZE = {
    guardian: 34, walker: 40, base_guardian: 24, shrine: 28, patron: 40, midboss: 38, spawn: 18,
    camp_small: 20, camp_medium: 22, camp_large: 24, sinners: 20, urn_spawn: 26, urn_dropoff: 26, powerup: 24,
    rift: 30, snack: 11, crate: 7, heavy_crate: 11, buff_box: 8, vent: 12, shop: 18, teleporter: 18, rope: 11, bell: 13,
  };
  // These are the "Classic" icons. app/icons.js adds other sets (window.DLB_ICON_SETS) that replace any of them.
  const BASE_SYMBOLS = Object.assign({}, SYMBOLS);
  const BASE_SIZE = Object.assign({}, SIZE);
  const OBJ =['guardian', 'walker', 'base_guardian', 'shrine', 'patron'];
  const TIMED = ['camp_small', 'camp_medium', 'camp_large', 'sinners', 'snack', 'crate', 'heavy_crate', 'buff_box'];

  // 3D zoom stages, as the map's view height in board units (see enter3d below): the flat map hands over to the
  // model seen straight down at ENTER_W (~330 m), the minimap plan has faded out by FADE_W, the camera starts to tilt
  // at TILT_W and is fully tilted (TILT_MAX degrees) at TILT_FULL_W (~45 m). MIN_SPAN_M: closest zoom.
  const ENTER_W = 600, FADE_W = 420, TILT_W = 300, TILT_FULL_W = 82, TILT_MAX = 50, MIN_SPAN_M = 12;

  window.DLB_MAPVIEW = function (svg, api) {
    const MAP = window.DLB_MAP;
    const GAME = () => api.game();
    let flip = false;
    let vb = { x: 0, y: 0, w: 1000, h: 1000 };
    const view = {};

    // ---------- geometry ----------
    const X = u => (flip ? 1 - u : u) * 1000;
    const Y = v => (flip ? 1 - v : v) * 1000;
    const toUV = (x, y) => [flip ? 1 - x / 1000 : x / 1000, flip ? 1 - y / 1000 : y / 1000];
    const unitsPerMeter = () => 1000 / (MAP.worldUnitsPerU * GAME().metersPerWorldUnit);
    view.metersToMap = m => m * unitsPerMeter();

    // ---------- 3D ----------
    const v3 = window.HB3D && window.HB3D.available ? window.HB3D.create(svg.parentElement) : null;
    let in3d = false, auto3d = true, manualTilt = false, yawOff = 0, k3 = 1;
    const GAME_M = 0.0254;                                         // metres per game unit (marker and route heights)
    // Where a board point (u, v in 0..1) is drawn, in the SVG's own units: board units on the flat map (the viewBox
    // zooms), screen pixels in 3D (the viewBox is the screen). h = height in metres (default: the street). Third value
    // > 1 means behind the 3D camera.
    function P(u, v, h) { return in3d ? v3.project(u * 1000, v * 1000, h) : [X(u), Y(v), 0]; }
    const ik = () => (in3d ? k3 : iconK);
    const mh = m => (m.z != null ? m.z * GAME_M : undefined);       // a marker's height in metres, if known
    // A polyline of board points [u, v, zGame?] as SVG path data. In 3D it follows the street (or the given heights)
    // and breaks where it goes behind the camera.
    function line(pts) {
      if (!in3d) return 'M' + pts.map(p => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join('L');
      let d = '', pen = false;
      const put = (u, v, h) => {
        const s = v3.project(u * 1000, v * 1000, h);
        if (s[2] > 1) { pen = false; return; }
        d += (pen ? 'L' : 'M') + s[0].toFixed(1) + ',' + s[1].toFixed(1);
        pen = true;
      };
      const hOf = p => (p[2] != null ? p[2] * GAME_M + 0.3 : undefined);
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        if (i === 0) { put(a[0], a[1], hOf(a)); continue; }
        const b = pts[i - 1];
        const steps = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) * 1000 / 4));
        for (let k = 1; k <= steps; k++) {
          const f = k / steps, u = b[0] + (a[0] - b[0]) * f, v = b[1] + (a[1] - b[1]) * f;
          const ha = hOf(a), hb = hOf(b);
          put(u, v, ha != null && hb != null ? hb + (ha - hb) * f : undefined);
        }
      }
      return d || 'M0,0';
    }
    // A band of real width (board units) along a polyline of board points [u, v, zGame?]: a wide stroke on the flat
    // map; in 3D a ribbon lying on the street, so it narrows with distance like the street does (a stroke of one
    // width would cover the whole screen near the camera). attrs use stroke/stroke-opacity in both.
    function groundBand(parent, pts, width, attrs) {
      if (!in3d) return el('path', Object.assign({ d: line(pts), fill: 'none', 'stroke-width': width.toFixed(1) }, attrs), parent);
      const hw = width / 2, S = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], ha = a[2] != null ? a[2] * GAME_M : null;
        if (i === 0) { S.push([a[0] * 1000, a[1] * 1000, ha]); continue; }
        const b = pts[i - 1], hb = b[2] != null ? b[2] * GAME_M : null;
        const steps = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) * 1000 / 4));
        for (let k = 1; k <= steps; k++) {
          const f = k / steps;
          S.push([(b[0] + (a[0] - b[0]) * f) * 1000, (b[1] + (a[1] - b[1]) * f) * 1000, ha != null && hb != null ? hb + (ha - hb) * f : null]);
        }
      }
      let d = '', L1 = [], R1 = [];
      const flush = () => {
        if (L1.length > 1) d += 'M' + L1.concat(R1.reverse()).map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + 'Z';
        L1 = []; R1 = [];
      };
      for (let i = 0; i < S.length; i++) {
        const p = S[i], q0 = S[Math.max(0, i - 1)], q1 = S[Math.min(S.length - 1, i + 1)];
        let tx = q1[0] - q0[0], ty = q1[1] - q0[1];
        const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        const h = (p[2] ?? v3.groundAt(p[0], p[1])) + 0.25;
        const l = v3.project(p[0] - ty * hw, p[1] + tx * hw, h), r = v3.project(p[0] + ty * hw, p[1] - tx * hw, h);
        if (l[2] > 1 || r[2] > 1) { flush(); continue; }
        L1.push(l); R1.push(r);
      }
      flush();
      const at = Object.assign({}, attrs, { d: d || 'M0,0', fill: attrs.stroke, 'fill-opacity': attrs['stroke-opacity'] ?? 1, stroke: 'none' });
      delete at['stroke-opacity']; delete at['stroke-linecap']; delete at['stroke-linejoin'];
      return el('path', at, parent);
    }
    // A circle of real size (radius in board units) around a board point: a circle on the flat map, a ring lying on
    // the street in 3D.
    function ring(parent, u, v, r, attrs, h) {
      if (!in3d) return el('circle', Object.assign({ cx: X(u).toFixed(1), cy: Y(v).toFixed(1), r: r.toFixed(1) }, attrs), parent);
      const hh = h ?? v3.groundAt(u * 1000, v * 1000) + 0.2;
      const pts = [];
      for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2; pts.push(v3.project(u * 1000 + Math.cos(a) * r, v * 1000 + Math.sin(a) * r, hh)); }
      const d = pts.some(p => p[2] > 1) ? 'M0,0' : 'M' + pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + 'Z';
      return el('path', Object.assign({ d }, attrs), parent);
    }
    // The top of a ring on screen (for its label).
    function ringTop(u, v, r, h) {
      if (!in3d) return [X(u), Y(v) - r];
      const hh = h ?? v3.groundAt(u * 1000, v * 1000);
      let best = null;
      for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; const p = v3.project(u * 1000 + Math.cos(a) * r, v * 1000 + Math.sin(a) * r, hh); if (!best || p[1] < best[1]) best = p; }
      return best;
    }

    const lanes = {};
    for (const l of MAP.lanes) {
      const pts = l.path;
      const cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      lanes[l.key] = { key: l.key, pts, cum, len: cum[cum.length - 1] };
    }
    view.laneMeters = key => lanes[key].len * MAP.worldUnitsPerU * GAME().metersPerWorldUnit;
    view.lanePoint = function (key, s) {
      const L = lanes[key];
      const d = Math.max(0, Math.min(1, s)) * L.len;
      let i = 1;
      while (i < L.cum.length - 1 && L.cum[i] < d) i++;
      const seg = L.cum[i] - L.cum[i - 1] || 1;
      const f = (d - L.cum[i - 1]) / seg;
      const a = L.pts[i - 1], b = L.pts[i];
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    };
    // Points of the lane between two fractions of its length (0 = Hidden King end, 1 = Archmother end).
    view.laneSubPath = function (key, s0, s1) {
      const L = lanes[key];
      const a = Math.max(0, Math.min(1, Math.min(s0, s1))) * L.len;
      const b = Math.max(0, Math.min(1, Math.max(s0, s1))) * L.len;
      const out = [view.lanePoint(key, a / L.len)];
      for (let i = 1; i < L.pts.length - 1; i++) if (L.cum[i] > a && L.cum[i] < b) out.push(L.pts[i]);
      out.push(view.lanePoint(key, b / L.len));
      return out;
    };
    view.projectToLane = function (key, u, v) {
      const L = lanes[key];
      let best = { d: Infinity, s: 0 };
      for (let i = 1; i < L.pts.length; i++) {
        const a = L.pts[i - 1], b = L.pts[i];
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const l2 = dx * dx + dy * dy || 1e-9;
        const f = Math.max(0, Math.min(1, ((u - a[0]) * dx + (v - a[1]) * dy) / l2));
        const px = a[0] + dx * f, py = a[1] + dy * f;
        const d = Math.hypot(u - px, v - py);
        if (d < best.d) best = { d, s: (L.cum[i - 1] + f * (L.cum[i] - L.cum[i - 1])) / L.len };
      }
      return best;
    };

    // ---------- build ----------
    svg.innerHTML = '';
    const defs = el('defs', {}, svg);
    let iconSet = null;
    // Switch icon set: rebuild the shared <symbol>s (also used by the side lists and the floating window).
    function useIconSet(name) {
      iconSet = (window.DLB_ICON_SETS || {})[name] || null;
      for (const k of Object.keys(SYMBOLS)) delete SYMBOLS[k];
      Object.assign(SYMBOLS, BASE_SYMBOLS, iconSet ? iconSet.symbols : {});
      for (const k of Object.keys(SIZE)) delete SIZE[k];
      Object.assign(SIZE, BASE_SIZE, iconSet ? iconSet.sizes : {});
      defs.querySelectorAll('symbol').forEach(s => s.remove());
      for (const [k, body] of Object.entries(SYMBOLS)) {
        if (!body) continue;
        const s = el('symbol', { id: 's-' + k, viewBox: '-16 -16 32 32', overflow: 'visible' }, defs);
        s.innerHTML = body;
      }
    }
    useIconSet(api.iconSet ? api.iconSet() : 'minimap');
    defs.insertAdjacentHTML('beforeend', '<pattern id="grid" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M25,0H0V25" fill="none" stroke="#ffffff" stroke-opacity=".035"/></pattern>' +
      '<marker id="tparrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0L10,5L0,10z" fill="#9d86c9" fill-opacity=".55"/></marker>');
    const root = el('g', {}, svg);
    const L = {};
    for (const name of ['bg', 'labels', 'roads', 'push', 'zips', 'tele', 'routes', 'ground', 'mid', 'obj', 'rings', 'troops', 'fronts', 'draw', 'moves', 'heroes', 'pings']) L[name] = el('g', { class: 'L-' + name }, root);
    view.layers = L;

    let markerEls = new Map();
    let iconK = 1;

    function buildStatic() {
      if (!in3d) {
        L.bg.innerHTML = '';
        el('rect', { x: -500, y: -500, width: 2000, height: 2000, fill: 'url(#grid)', class: 'bg-grid' }, L.bg);
        if (api.bgImage && api.bgImage()) {
          const b = api.bgImage();
          el('image', { href: b.src, x: b.x || 0, y: b.y || 0, width: (b.scale || 1) * 1000, height: (b.scale || 1) * 1000, opacity: b.opacity ?? 0.5, preserveAspectRatio: 'none', transform: flip ? 'rotate(180 500 500)' : '' }, L.bg);
        }
        // City plan from the game's files (tools/render_map.py): minimap building outlines, indoor areas, doorways, the
        // steam room. It lines up with the markers exactly (same world-to-map scale), and flips with the board.
        // Vector shapes (data/city-plan.js), so borders stay sharp at any zoom. In 3D the city model replaces it.
        const P0 = window.DLB_PLAN;
        if (P0) {
          const plan = el('g', { class: 'cityplan', transform: flip ? 'rotate(180 500 500)' : '' }, L.bg);
          if (!defs.querySelector('#cp-glow')) defs.insertAdjacentHTML('beforeend', '<filter id="cp-glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4"/></filter>');
          // Cover (cars, barricades, crates) sits on the street; bridges and walkways pass over it, drawn see-through.
          for (const name of ['ground', 'tunnels', 'indoor', 'steam', 'walls', 'cover', 'bridges', 'roofs', 'doors']) {
            if (!P0.layers[name]) continue;
            // The steam room (hides you and muffles sound) gets a soft purple glow under its light purple floor.
            if (name === 'steam') el('path', { d: P0.layers[name], class: 'cp-steam-glow', filter: 'url(#cp-glow)', 'fill-rule': 'evenodd' }, plan);
            el('path', { d: P0.layers[name], class: 'cp-' + name, 'fill-rule': 'evenodd' }, plan);
          }
        }
        // Soft colour washes so districts read at a glance (park green, docks water, team bases).
        const TINT = { 'Central Park': '#2f9e57', Docks: '#2a6f9e', 'Haunted Lot': '#7a4bb5', Chinatown: '#b53a3a', Theater: '#a8325e', Plaza: '#5a7da8',
          Campus: '#8a6a3a', Factory: '#a8552a', 'Stock Exchange': '#a8902a', 'Times Square': '#2aa8a8', 'Hidden King': '#f0a63c', Archmother: '#5b93f0',
          Downtown: '#4a5a6a', Uptown: '#4a5a6a', Brownstones: '#7a5a4a', 'Sunken Plaza': '#ffcf6e', Pit: '#4a5a6a' };
        for (const l of MAP.labels) {
          const c = TINT[l.text];
          if (!c) continue;
          const id = 'tint-' + l.text.replace(/\W/g, '');
          if (!defs.querySelector('#' + id)) defs.insertAdjacentHTML('beforeend', `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity=".2"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`);
          el('circle', { cx: X(l.u), cy: Y(l.v), r: l.tier === 0 ? 120 : 95, fill: `url(#${id})`, class: 'tint' }, L.bg);
        }
      }
      L.labels.innerHTML = '';
      for (const l of MAP.labels) {
        const [x, y, z] = P(l.u, l.v);
        if (z > 1) continue;
        const t = el('text', { x: x.toFixed(1), y: y.toFixed(1), 'text-anchor': 'middle', 'font-size': l.tier === 0 ? 17 : 13, 'data-fs': l.tier === 0 ? 17 : 13, 'font-weight': 700, fill: '#ffffff', 'fill-opacity': l.tier === 0 ? 0.16 : 0.12, 'letter-spacing': 1.5 }, L.labels);
        t.textContent = l.text.toUpperCase();
      }
      L.roads.innerHTML = '';
      L.zips.innerHTML = '';
      const G = GAME();
      for (const l of MAP.lanes) {
        const d = line(l.path);
        const color = (G.lanes[l.key] || {}).color || l.color;
        // Without the city plan the lane is drawn as a road; with it, only a street-wide tint (about 9 m) so the real
        // street and the buildings beside it stay visible.
        if (!in3d || !document.body.classList.contains('has-plan')) {
          groundBand(L.roads, l.path, 30, { stroke: color, 'stroke-opacity': 0.22, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', class: 'lane-road' });
          groundBand(L.roads, l.path, 22, { stroke: '#141d26', 'stroke-linejoin': 'round', 'stroke-linecap': 'round', class: 'lane-road' });
        }
        el('path', { d, fill: 'none', stroke: color, class: 'lane-center' }, L.roads);
      }
      for (const z of MAP.ziplines) {
        const color = (G.lanes[z.lane] || {}).color || '#888';
        el('path', { d: line(z.path), fill: 'none', stroke: color, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', class: 'zipline' }, L.zips);
      }
      drawRoutes();
      L.tele.innerHTML = '';
      for (const t of MAP.teleports) {
        const a = P(t.from[0], t.from[1]), b = P(t.to[0], t.to[1]);
        if (a[2] > 1 || b[2] > 1) continue;
        el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: 'tele-link', 'marker-end': 'url(#tparrow)' }, L.tele);
      }
    }

    // Box routes (data/box-routes.js, from the game's navmesh). A line is solid at lane height, dashed where the
    // walk goes up a floor (stairs, a balcony), dotted where it goes below the street. The dot is where you leave
    // the lane, the arrow where you rejoin it.
    const ROUTE_BAND = 96; // units (2.4 m) above or below the lane before a stretch counts as another floor
    let routeEnds = [];
    // Box routes. The UI hands over the runs to show (presets and the user's own) with view.setRoutes(). A run is
    // drawn solid on the way out (lane -> boxes), as a tight dotted line on the way back to the lane, and as a dashed
    // line along the lane where you walk or zip back to where you left. A light casing means above the lane (roofs,
    // upper floors), a dark one below the street. Numbers sit on the boxes in breaking order.
    // routeEnds hold board points (u, v, height in metres or undefined) and are placed with the markers.
    let routeList = [], routeEdit = null;
    view.setRoutes = function (list, editId) { routeList = list || []; routeEdit = editId || null; drawRoutes(); };
    function drawRoutes() {
      L.routes.innerHTML = '';
      routeEnds = routeEnds.filter(r => !r.route);
      const G = GAME();
      const pos = new Map(api.markers().map(m => [m.id, m]));
      for (const r of routeList) {
        const color = r.color || (G.lanes[r.lane] || {}).color || '#fff';
        const editing = r.id === routeEdit;
        const g = el('g', { class: 'route' + (editing ? ' editing' : ''), 'data-route': r.id }, L.routes);
        if (!r.pts || r.pts.length < 2) { if (editing) drawHandles(r, g, color); continue; }
        const ret = Math.max(0, Math.min(r.pts.length - 1, r.ret ?? r.pts.length - 1));
        const base = r.laneZ ?? r.pts[0][2] ?? 0;
        const band = z => z == null ? 0 : z - base > ROUTE_BAND ? 1 : z - base < -ROUTE_BAND ? -1 : 0;
        // Casing by height, in runs of the same band.
        let run = [r.pts[0]], cur = band(r.pts[0][2]);
        const flushCase = () => { if (run.length > 1) el('path', { d: line(run), class: 'route-under' + (cur > 0 ? ' up' : cur < 0 ? ' down' : ''), fill: 'none' }, g); };
        for (let i = 1; i < r.pts.length; i++) { const b = band(r.pts[i][2]); run.push(r.pts[i]); if (b !== cur) { flushCase(); run = [r.pts[i]]; cur = b; } }
        flushCase();
        if (r.back && r.back.length > 1) el('path', { d: line(r.back), class: 'route-back' + (r.zip ? ' zip' : ''), fill: 'none', stroke: color }, g);
        el('path', { d: line(r.pts.slice(0, ret + 1)), class: 'route-line out', fill: 'none', stroke: color }, g);
        if (ret < r.pts.length - 1) el('path', { d: line(r.pts.slice(ret)), class: 'route-line ret', fill: 'none', stroke: color }, g);
        const hOf = p => (p[2] != null ? p[2] * GAME_M : undefined);
        for (const [u, v, dz] of r.moves || []) {
          const mv = el('path', { d: dz > 0 ? 'M-3.5,2L0,-2L3.5,2' : 'M-3.5,-2L0,2L3.5,-2', class: 'route-move', stroke: color }, g);
          routeEnds.push({ route: 1, e: mv, u, v });
        }
        (r.boxes || []).forEach((id, k) => {
          const m = pos.get(id);
          if (!m) return;
          const stop = el('g', { class: 'route-stop' + (m.kind === 'heavy_crate' ? ' heavy' : '') }, g);
          el('circle', { r: 6.6, fill: '#05080b', stroke: color, 'stroke-width': 1.8 }, stop);
          const t = el('text', { y: 3, 'text-anchor': 'middle', 'font-size': 8.6, 'font-weight': 900, fill: color }, stop);
          t.textContent = k + 1;
          routeEnds.push({ route: 1, e: stop, u: m.u, v: m.v, h: mh(m) });
        });
        const a = r.pts[0], z = r.pts[r.pts.length - 1], y = r.pts[r.pts.length - 2];
        const dot = el('circle', { r: 3.6, fill: color, stroke: '#05080b', 'stroke-width': 1.4 }, g);
        routeEnds.push({ route: 1, e: dot, u: a[0], v: a[1], h: hOf(a) });
        const arrow = el('path', { d: 'M-5,-4.5L4,0L-5,4.5z', fill: color, stroke: '#05080b', 'stroke-width': 1.2 }, g);
        routeEnds.push({ route: 1, e: arrow, u: z[0], v: z[1], h: hOf(z), from: [y[0], y[1], hOf(y)] });
        if (r.title) el('title', {}, g).textContent = r.title;
        g.addEventListener('mouseenter', () => view.focusRoute(r.id));
        g.addEventListener('mouseleave', () => view.focusRoute(null));
        if (editing) drawHandles(r, g, color);
      }
      placeMarkers();
    }
    // Edit handles: a dot per point (drag it; it snaps onto boxes), a small + between points to add one, and a
    // square on the point where the way back starts.
    function drawHandles(r, g, color) {
      const pts = r.pts || [];
      const hOf = p => (p[2] != null ? p[2] * GAME_M : undefined);
      pts.forEach((p, i) => {
        if (i < pts.length - 1) {
          const q = pts[i + 1];
          const add = el('g', { class: 'rt-add', 'data-i': i + 1 }, g);
          el('circle', { r: 4, fill: '#0b1117', stroke: color, 'stroke-width': 1.2, opacity: 0.9 }, add);
          el('path', { d: 'M-2.2,0H2.2M0,-2.2V2.2', stroke: color, 'stroke-width': 1.4 }, add);
          const ha = hOf(p), hb = hOf(q);
          routeEnds.push({ route: 1, e: add, u: (p[0] + q[0]) / 2, v: (p[1] + q[1]) / 2, h: ha != null && hb != null ? (ha + hb) / 2 : undefined });
        }
        const h = el('g', { class: 'rt-h' + (i === r.ret ? ' ret' : ''), 'data-i': i }, g);
        if (i === r.ret) el('rect', { x: -5, y: -5, width: 10, height: 10, rx: 2, fill: '#fff', stroke: color, 'stroke-width': 2.2 }, h);
        else el('circle', { r: 5, fill: '#fff', stroke: color, 'stroke-width': 2.2 }, h);
        routeEnds.push({ route: 1, e: h, u: p[0], v: p[1], h: hOf(p) });
      });
    }
    view.focusRoute = function (id) {
      L.routes.classList.toggle('focus', !!id);
      L.routes.querySelectorAll('.route').forEach(g => g.classList.toggle('hot', g.dataset.route === id));
    };
    view.routeZoom = function (r) {
      const us = r.pts.map(p => p[0]), vs = r.pts.map(p => p[1]);
      focusBounds(Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs), 0.04, 0.16);
    };
    view.toUV = toUV;
    view.X = X; view.Y = Y;

    function layerFor(kind) {
      if (OBJ.includes(kind) || kind === 'spawn') return L.obj;
      if (['crate', 'heavy_crate', 'buff_box', 'vent', 'snack', 'rope', 'bell', 'shop', 'teleporter'].includes(kind)) return L.ground;
      return L.mid;
    }

    function buildMarkers() {
      for (const g of [L.ground, L.mid, L.obj]) g.innerHTML = '';
      markerEls = new Map();
      const G = GAME();
      const ctx = { myTeam: flip ? 'sapphire' : 'amber', game: G };
      for (const m of api.markers()) {
        const parent = layerFor(m.kind);
        const g = el('g', { class: 'mk k-' + m.kind + ((m.z || 0) < -50 ? ' under' : ''), 'data-id': m.id }, parent);
        const ring0 = el('circle', { r: 0, fill: 'none', stroke: '#ffb547', 'stroke-width': 2, opacity: 0 }, g);
        const s = SIZE[m.kind] || 14;
        const sym = m.team && SYMBOLS[m.kind + '_' + m.team] ? m.kind + '_' + m.team : SYMBOLS[m.kind] ? m.kind : 'crate';
        const use = el('use', { href: '#s-' + sym, x: -s / 2, y: -s / 2, width: s, height: s }, g);
        const color = iconSet && iconSet.colorFor ? iconSet.colorFor(m, ctx) : (m.team && G.teams[m.team] ? G.teams[m.team].color : null);
        if (color) use.style.color = color;
        // Icons like the Patron's horseshoe open toward the middle of the map, as in the game.
        if (iconSet && iconSet.faceCenter && iconSet.faceCenter.includes(m.kind) && Y(m.v) < 500) use.setAttribute('transform', 'rotate(180)');
        const bar = OBJ.includes(m.kind) ? el('rect', { x: -s / 2, y: s / 2 + 2, width: s, height: 3.5, rx: 1.5, fill: '#7ee08a', opacity: 0 }, g) : null;
        if (api.titleFor) el('title', {}, g).textContent = api.titleFor(m);
        const txt = el('text', { y: s / 2 + 11, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 800, fill: '#fff', stroke: '#05080b', 'stroke-width': 3, 'paint-order': 'stroke' }, g);
        markerEls.set(m.id, { g, use, ring: ring0, bar, txt, m, s, last: '' });
      }
      placeMarkers();
    }

    // Place an anchored element; hidden when its point is behind the 3D camera.
    function place(e, u, v, h, k, rot) {
      const [x, y, z] = P(u, v, h);
      if (z > 1) { e.setAttribute('visibility', 'hidden'); return; }
      e.removeAttribute('visibility');
      e.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${k.toFixed(3)})${rot || ''}`);
    }
    function placeMarkers() {
      const k = ik();
      // Place names keep their size on screen too, so they don't blanket the map when you zoom in.
      L.labels.querySelectorAll('text').forEach(t => { t.setAttribute('font-size', (t.dataset.fs * k).toFixed(2)); t.setAttribute('letter-spacing', (1.5 * k).toFixed(2)); });
      for (const r of routeEnds) {
        let rot = '';
        if (r.from) {
          const a = P(r.from[0], r.from[1], r.from[2]), b = P(r.u, r.v, r.h);
          rot = ` rotate(${(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI).toFixed(0)})`;
        }
        place(r.e, r.u, r.v, r.h, k, rot);
      }
      for (const r of markerEls.values()) place(r.g, r.m.u, r.m.v, mh(r.m), k);
    }

    // ---------- dynamic ----------
    const BOXES = ['crate', 'heavy_crate', 'buff_box'];
    let boxLevel = 1;
    view.setBoxLevel = function (f) {
      boxLevel = f;
      svg.classList.toggle('box-glow', f > 1.5);
    };
    view.updateMarkers = function (t, lead, show) {
      const match = api.match();
      for (const r of markerEls.values()) {
        const k = r.m.kind;
        if (show && show[k] === false) { if (r.g.style.display !== 'none') r.g.style.display = 'none'; continue; }
        if (r.g.style.display === 'none') r.g.style.display = '';
        const st = match.status(r.m.id, t) || {};
        let opacity = 1, text = '', ringOn = 0, ringColor = '#ffb547';
        if (TIMED.includes(k) || k === 'midboss') {
          // 669 crates and buff containers: keep them quiet so camps and objectives stand out.
          if (k === 'crate' || k === 'buff_box') opacity = st.up ? 0.6 : 0.24;
          else if (!st.up) opacity = k === 'heavy_crate' ? 0.3 : k === 'sinners' ? 0.55 : k === 'snack' ? 0.34 : 0.26;
          if (r.waiting !== !st.up) { r.waiting = !st.up; r.g.classList.toggle('waiting', !st.up); }
          // Box brightness (Map layers): scales every crate and buff container, glowing when turned up.
          if (BOXES.includes(k)) opacity = Math.min(1, opacity * boxLevel);
          if (!st.up) {
            const left = st.nextAt - t;
            const quiet = k === 'crate' || k === 'buff_box' || k === 'snack' || k === 'heavy_crate';
            const showText = k === 'midboss' || st.cleared > 0 && k !== 'crate' && k !== 'buff_box' || (!quiet && left <= 60);
            if (showText) text = DLB_ENGINE.fmt(left);
            if (left <= lead && k !== 'crate' && k !== 'buff_box') ringOn = 1;
          }
          if (k === 'midboss' && match.rejuv && match.rejuv.until > t) {
            text = 'Rejuv ' + DLB_ENGINE.fmt(match.rejuv.until - t);
          }
        } else if (k === 'powerup') {
          if (st.up) { text = 'BUFF'; ringOn = 2; ringColor = '#4fe3ff'; }
          else { opacity = 0.3; const left = st.nextAt - t; if (left <= 60) text = DLB_ENGINE.fmt(left); if (left <= lead) ringOn = 1; }
        } else if (k === 'urn_spawn') {
          if (st.up) { text = st.landing ? 'URN LANDING' : st.walking ? 'URN WALKING' : 'URN HERE'; ringOn = 2; ringColor = '#8ef0ff'; }
          else if (st.deliver) { text = 'DELIVER HERE'; ringOn = 2; ringColor = '#ffd36e'; opacity = 0.85; }
          else {
            opacity = 0.35;
            const left = st.nextAt - t;
            if (st.nextSide === r.m.side && left <= 60) { text = DLB_ENGINE.fmt(left); if (left <= lead) ringOn = 1; }
          }
        } else if (k === 'rift') {
          if (st.up) { text = 'RIFT'; ringOn = 2; ringColor = '#c77dff'; }
          else if (st.possible) { text = 'RIFT?'; ringOn = 2; ringColor = '#c77dff'; opacity = 0.75; }
          else { opacity = 0.35; if (st.nextAt && st.nextAt - t <= 60) { text = DLB_ENGINE.fmt(st.nextAt - t); if (st.nextAt - t <= lead) ringOn = 1; } }
        } else if (OBJ.includes(k)) {
          if (st.hp <= 0) { opacity = 0.22; text = '✕'; }
          if (r.bar) {
            const f = st.maxHp ? st.hp / st.maxHp : 1;
            r.bar.setAttribute('opacity', f < 1 && f > 0 ? 1 : 0);
            r.bar.setAttribute('width', (r.s * f).toFixed(1));
            r.bar.setAttribute('fill', f > 0.5 ? '#7ee08a' : f > 0.25 ? '#ffb547' : '#ff6b57');
          }
        }
        const key = opacity + '|' + text + '|' + ringOn + ringColor;
        if (key === r.last) continue;
        r.last = key;
        r.use.style.opacity = opacity;
        r.txt.textContent = text;
        if (ringOn) {
          r.ring.setAttribute('r', r.s * 0.75);
          r.ring.setAttribute('stroke', ringColor);
          r.ring.setAttribute('opacity', 1);
          r.ring.setAttribute('class', ringOn === 1 ? 'soonring' : 'livering');
        } else r.ring.setAttribute('opacity', 0);
      }
    };

    // ---------- heroes ----------
    let lastHeroes = null;
    view.drawHeroes = function (heroes, selected) {
      lastHeroes = [heroes, selected];
      L.heroes.innerHTML = '';
      const G = GAME(), k = ik();
      // Distance circles first, so every token sits above every circle. Radius is true distance on the map.
      heroes.forEach(h => {
        if (!h.ring || h.dead) return;
        const color = G.teams[h.team].color;
        const r = view.metersToMap(h.ring);
        const hh = h.h != null && in3d ? h.h + 0.2 : undefined;            // up on a bridge: the circle is at its height
        ring(L.heroes, h.u, h.v, r, { class: 'hero-ring', fill: color, 'fill-opacity': 0.06, stroke: color, 'stroke-opacity': 0.85, 'stroke-width': 1.6, 'stroke-dasharray': '6 4' }, hh);
        const top = ringTop(h.u, h.v, r, hh);
        if (top[2] > 1) return;
        const lab = el('text', { class: 'hero-ring-label', x: top[0].toFixed(1), y: (top[1] - 3).toFixed(1), 'text-anchor': 'middle', 'font-size': (11 * k).toFixed(1), 'font-weight': 800, fill: color, stroke: '#05080b', 'stroke-width': 3 * k, 'paint-order': 'stroke' }, L.heroes);
        lab.textContent = h.ring + ' m';
      });
      heroes.forEach((h, i) => {
        const team = G.teams[h.team];
        const g = el('g', { class: 'hero', 'data-hero': i, style: 'cursor:grab' }, L.heroes);
        place(g, h.u, h.v, h.h ?? undefined, k);
        // Up on a bridge or a roof: in 3D a thin line down to the street under it, on the flat map a small mark.
        const steep = in3d && v3.getView().tilt > 12;          // tilted enough for a line down to the street to read
        if (h.h != null && steep) {
          const a = P(h.u, h.v), b = P(h.u, h.v, h.h);
          if (a[2] <= 1 && b[2] <= 1) L.heroes.insertBefore(el('line', { x1: a[0].toFixed(1), y1: a[1].toFixed(1), x2: b[0].toFixed(1), y2: b[1].toFixed(1), class: 'hero-stem', stroke: team.color }), g);
        }
        el('circle', { r: 15, fill: '#05080b', opacity: 0.5, cy: 1.5 }, g);
        el('circle', { r: 13.5, fill: h.dead ? '#59636e' : team.color, stroke: i === selected ? '#ffffff' : '#05080b', 'stroke-width': i === selected ? 3.2 : 2 }, g);
        const t = el('text', { y: 4, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 900, fill: team.ink }, g);
        t.textContent = abbr(h.name);
        const n = el('text', { y: 25, 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 700, fill: '#fff', stroke: '#05080b', 'stroke-width': 3, 'paint-order': 'stroke' }, g);
        n.textContent = h.name;
        if (h.h != null && !steep) {
          const up = el('g', { class: 'hero-up', transform: 'translate(12,-12)' }, g);
          el('circle', { r: 6.5, fill: '#05080b', stroke: team.color, 'stroke-width': 1.5 }, up);
          el('path', { d: 'M-3.2,1.8L0,-2.4L3.2,1.8Z', fill: '#fff' }, up);
          const tip = el('title', {}, g);
          const above = v3 ? h.h - v3.groundAt(h.u * 1000, h.v * 1000) : NaN;
          tip.textContent = 'Up on a bridge or roof' + (Number.isFinite(above) ? ' (' + Math.round(above) + ' m above the street)' : '');
        }
        if (h.dead) {
          el('path', { d: 'M-8,-8L8,8M8,-8L-8,8', stroke: '#fff', 'stroke-width': 3 }, g);
          // Respawn countdown above the token.
          if (h.left > 0) {
            const s = Math.ceil(h.left);
            const c = el('text', { class: 'respawn', y: -19, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 900, fill: '#ff8a7a', stroke: '#05080b', 'stroke-width': 3, 'paint-order': 'stroke' }, g);
            c.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
          }
        }
      });
    };
    function abbr(name) {
      const w = name.replace(/&/g, ' ').split(/\s+/).filter(Boolean);
      if (w.length > 1 && w[0].toLowerCase() === 'the') w.shift();
      return (w.length > 1 ? w[0][0] + w[1][0] + (w[1][1] || '') : w[0].slice(0, 3)).toUpperCase();
    }
    view.abbr = abbr;

    // ---------- troopers, fronts, rings ----------
    let lastTroops = null;
    view.drawTroops = function (t, fronts, on) {
      lastTroops = [t, fronts, on];
      L.troops.innerHTML = '';
      if (!on) return;
      const G = GAME(), k = ik();
      const tr = G.troopers;
      const fight = 12;
      for (const key of Object.keys(lanes)) {
        const meters = view.laneMeters(key);
        const front = fronts[key];
        const maxTravel = meters / tr.walkSpeed + fight;
        const waves = DLB_ENGINE.waveTimes(tr, Math.max(0, t - maxTravel), t);
        for (const w of waves) {
          const units = DLB_ENGINE.composition(tr, w);
          const dist = (t - w) * tr.walkSpeed / meters;
          for (const team of ['amber', 'sapphire']) {
            const reach = team === 'amber' ? front : 1 - front;
            let s, op = 1;
            if (dist < reach) s = dist;
            else {
              const since = (dist - reach) * meters / tr.walkSpeed;
              if (since > fight) continue;
              s = reach;
              op = 1 - since / fight;
            }
            const pos = team === 'amber' ? s : 1 - s;
            const dir = team === 'amber' ? -1 : 1;
            units.forEach((u, i) => {
              const off = (i - (units.length - 1) / 2) * 0.008;
              const [pu, pv] = view.lanePoint(key, Math.max(0, Math.min(1, pos + dir * Math.abs(off) * 0.6)));
              const [x, y, z] = P(pu, pv);
              if (z > 1) return;
              const ox = (i % 2 ? 5 : -5) * k;
              const c = el('circle', { cx: (x + ox).toFixed(1), cy: (y + (i - 1.5) * 3 * k).toFixed(1), r: (u === 'melee' ? 4.2 : 3.4) * k, fill: pushColor(team, key), stroke: u === 'medic' ? '#fff' : '#05080b', 'stroke-width': 1.1 * k, opacity: op.toFixed(2) }, L.troops);
              c.style.pointerEvents = 'none';
            });
          }
        }
      }
    };

    // Lane colouring like the in-game minimap: your side of a lane in the lane's colour, the enemy's in red. The
    // other icon sets keep the two team colours.
    function pushColor(team, key) {
      const G = GAME();
      if (!(iconSet && iconSet.colorFor)) return G.teams[team].color;
      return team === (flip ? 'sapphire' : 'amber') ? G.lanes[key].color : '#e5533d';
    }
    view.pushColor = pushColor;
    view.drawFronts = function (fronts, states) {
      L.fronts.innerHTML = '';
      L.rings.querySelectorAll(':not(.sel-range)').forEach(e => e.remove());
      L.push.innerHTML = '';
      const G = GAME(), k = ik();
      const troops = (api.laneTroops && api.laneTroops()) || {};
      for (const key of Object.keys(lanes)) {
        const [u, v] = view.lanePoint(key, fronts[key]);
        const st = states[key] || {};
        // How far the lane is pushed: each team's colour from its own base up to where the waves meet.
        for (const [team, s0, s1] of [['amber', 0, fronts[key]], ['sapphire', fronts[key], 1]]) {
          if (Math.abs(s1 - s0) < 0.002) continue;
          groundBand(L.push, view.laneSubPath(key, s0, s1), 7, { stroke: pushColor(team, key), 'stroke-opacity': 0.3, 'stroke-linecap': 'butt', 'stroke-linejoin': 'round' });
        }
        const [fx, fy, fz] = P(u, v);
        // Troopers held at the front, when set in the lane editor.
        const tc = troops[key] || {};
        if ((tc.amber != null || tc.sapphire != null) && fz <= 1) {
          for (const [team, dir] of [['amber', -1], ['sapphire', 1]]) {
            const n = tc[team] || 0;
            const perUnit = 1 / (lanes[key].len * 1000); // lane fraction per map unit
            for (let i = 0; i < n; i++) {
              const s = fronts[key] + dir * (17 + Math.floor(i / 2) * 8) * (in3d ? iconK : k) * perUnit;
              const [pu, pv] = view.lanePoint(key, s);
              const [x, y, z] = P(pu, pv);
              if (z > 1) continue;
              el('circle', { cx: (x + (i % 2 ? 4.5 : -4.5) * k).toFixed(1), cy: y.toFixed(1), r: 3.8 * k, fill: pushColor(team, key), stroke: '#05080b', 'stroke-width': 1.1 * k }, L.fronts);
            }
          }
          const lab = el('text', { x: fx, y: fy - 17 * k, 'text-anchor': 'middle', 'font-size': 12 * k, 'font-weight': 900, stroke: '#05080b', 'stroke-width': 3 * k, 'paint-order': 'stroke' }, L.fronts);
          lab.innerHTML = `<tspan fill="${pushColor('amber', key)}">${tc.amber ?? '?'}</tspan><tspan fill="#fff"> v </tspan><tspan fill="${pushColor('sapphire', key)}">${tc.sapphire ?? '?'}</tspan>`;
        }
        if (st.mode === 'freeze') {
          const r = view.metersToMap(G.troopers.soulOrbRangeM);
          ring(L.rings, u, v, r, { fill: '#ffb547', 'fill-opacity': 0.06, stroke: '#ffb547', 'stroke-width': 1.6, 'stroke-dasharray': '6 5' });
          const top = ringTop(u, v, r);
          if (top[2] <= 1) {
            const lt = el('text', { x: top[0], y: top[1] - 4, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: '#ffb547', stroke: '#05080b', 'stroke-width': 3, 'paint-order': 'stroke' }, L.rings);
            lt.textContent = G.troopers.soulOrbRangeM + ' m soul range: keep them out';
          }
        }
        const g = el('g', { class: 'front', 'data-front': key, style: 'cursor:grab' }, L.fronts);
        place(g, u, v, undefined, k);
        el('circle', { r: 11, fill: '#0b1117', stroke: G.lanes[key].color, 'stroke-width': 2.6 }, g);
        el('path', { d: 'M-6,-6L6,6M6,-6L-6,6M-6,3L-3,6M6,3L3,6', stroke: '#fff', 'stroke-width': 2.2, 'stroke-linecap': 'round' }, g);
        g.appendChild(document.createElementNS(NS, 'title')).textContent = G.lanes[key].name + ' wave front: drag along the lane';
      }
    };

    // Make a set of markers easy to find: pulse them and, if there are only a few, zoom to them.
    let highlightIds = null;
    function drawHighlight() {
      L.pings.querySelectorAll('.hl').forEach(e => e.remove());
      if (!highlightIds) return;
      for (const r of highlightIds.map(id => markerEls.get(id)).filter(Boolean)) {
        const [x, y, z] = P(r.m.u, r.m.v, mh(r.m));
        if (z > 1) continue;
        const c = el('circle', { class: 'hl', cx: x, cy: y, r: 14, fill: 'none', stroke: '#ffffff', 'stroke-width': 3 }, L.pings);
        c.innerHTML = '<animate attributeName="r" values="10;30;10" dur="1.2s" repeatCount="6"/><animate attributeName="opacity" values="1;.2;1" dur="1.2s" repeatCount="6"/>';
      }
    }
    view.highlight = function (ids, zoomTo) {
      highlightIds = ids;
      drawHighlight();
      setTimeout(() => { if (highlightIds === ids) { highlightIds = null; drawHighlight(); } }, 7400);
      const ms = ids.map(id => markerEls.get(id)).filter(Boolean).map(r => r.m);
      if (zoomTo && ms.length) {
        const us = ms.map(m => m.u), vs = ms.map(m => m.v);
        focusBounds(Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs), 0.09, 0.32);
      }
    };

    let lastRange = null;
    view.drawRange = function (m, meters) {
      lastRange = m && meters ? [m, meters] : null;
      const old = L.rings.querySelector('.sel-range');
      if (old) old.remove();
      if (!m || !meters) return;
      ring(L.rings, m.u, m.v, view.metersToMap(meters), { class: 'sel-range', fill: 'none', stroke: '#ffffff', 'stroke-opacity': 0.5, 'stroke-width': 1.4, 'stroke-dasharray': '4 4' }, mh(m));
    };

    // ---------- drawings and pings ----------
    let lastDrawings = [];
    view.drawDrawings = function (list) {
      lastDrawings = list;
      L.draw.innerHTML = '';
      for (const d of list) {
        el('path', { d: line(d.pts), fill: 'none', stroke: d.color || '#ffffff', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.9 }, L.draw);
      }
    };
    let pings = [];
    function drawPing(p) {
      const g = el('g', { class: 'ping' }, L.pings);
      place(g, p.u, p.v, undefined, 1);
      el('circle', { r: 6, fill: p.color }, g);
      const rg = el('circle', { r: 6, fill: 'none', stroke: p.color, 'stroke-width': 3 }, g);
      rg.innerHTML = '<animate attributeName="r" from="6" to="34" dur="1.1s" repeatCount="4"/><animate attributeName="opacity" from="1" to="0" dur="1.1s" repeatCount="4"/>';
      const t = el('text', { y: -12, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 800, fill: p.color, stroke: '#05080b', 'stroke-width': 3, 'paint-order': 'stroke' }, g);
      t.textContent = p.label;
      p.g = g;
    }
    view.ping = function (u, v, label, color) {
      const p = { u, v, label, color };
      pings.push(p);
      drawPing(p);
      setTimeout(() => { p.g.remove(); pings = pings.filter(x => x !== p); }, 6000);
    };

    // ---------- zoom / pan ----------
    function applyVB() {
      if (in3d) return;
      svg.setAttribute('viewBox', `${vb.x.toFixed(1)} ${vb.y.toFixed(1)} ${vb.w.toFixed(1)} ${vb.h.toFixed(1)}`);
      // Icons keep about the same size on screen as you zoom (they get smaller relative to the map), so close up
      // you can see exactly where each box is.
      const k = Math.pow(vb.w / 1000, 0.95);
      if (Math.abs(k - iconK) > 0.01) {
        iconK = k;
        placeMarkers();
        api.redrawScaled();
      }
    }
    // The flat map's view width that shows the same ground as the 3D camera (for tolerances given in board units).
    view.iconK = () => iconK;
    view.is3d = () => in3d;
    view.has3d = () => !!v3;
    view._v3 = v3;                                   // the 3D camera, for tests (tools/board_shot.js)

    // The 3D view's zoom is its span: metres of ground shown top to bottom (the flat map's square viewBox is fitted
    // to the window's height, so a viewBox of h board units shows h * UNIT_M metres). Stages as you zoom in:
    //   above ENTER_W:      the flat map (minimap plan, calm).
    //   ENTER_W .. FADE_W:  the model seen straight down, cut at head height (a floor plan with obstacles, round tanks,
    //                       ghosted bridges), with the minimap plan fading out over it.
    //   below TILT_W:       the camera tilts, fully at TILT_FULL_W.
    const UNIT_M = window.HB3D ? window.HB3D.UNIT_M : 0.5462;
    const spanOf = h => h * UNIT_M;
    const tiltFor = span => {
      const f = Math.max(0, Math.min(1, (spanOf(TILT_W) - span) / (spanOf(TILT_W) - spanOf(TILT_FULL_W))));
      return TILT_MAX * f * f * (3 - 2 * f);
    };
    // Icons keep the flat map's size rule (screen size grows only slightly as you zoom in), so nothing jumps at the
    // hand-over.
    function set3dIconK() {
      const h = v3.getView().span / UNIT_M;
      iconK = Math.pow(Math.min(1, h / 1000), 0.95);
      k3 = iconK * v3.size()[1] / h;
    }
    function enter3d(cu, cv, span) {
      in3d = true;
      manualTilt = false;
      svg.classList.add('in3d');
      v3.show(true);
      const [W, H] = v3.size();
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.setAttribute('preserveAspectRatio', 'none');
      v3.setView({ u: cu * 1000, v: cv * 1000, span, tilt: tiltFor(span), yaw: (flip ? 180 : 0) + yawOff });
      set3dIconK();
      api.redrawScaled();
    }
    function exit3d() {
      if (!in3d) return;
      const s = v3.getView();
      in3d = false;
      svg.classList.remove('in3d');
      svg.removeAttribute('preserveAspectRatio');
      L.bg.removeAttribute('transform');
      L.bg.removeAttribute('opacity');
      L.bg.style.display = '';
      v3.show(false);
      const h = Math.max(ENTER_W * 1.02, s.span / UNIT_M);
      const cx = X(s.u / 1000), cy = Y(s.v / 1000);
      vb = { x: cx - h / 2, y: cy - h / 2, w: h, h };
      iconK = -1;                                   // force a redraw at the flat map's scale
      reprojectAll();
      applyVB();
    }
    view.set3d = function (on) {
      auto3d = on;
      if (!on) exit3d();
    };
    // In 3D, while the camera still looks straight down, the flat map's minimap plan is laid over the model (an
    // affine fit of the projection, exact enough with the near-flat lens) and fades out as you zoom in.
    function placePlan() {
      const s = v3.getView();
      const fade = Math.max(0, Math.min(1, (s.span - spanOf(FADE_W)) / (spanOf(ENTER_W) - spanOf(FADE_W))));
      if (fade <= 0 || s.tilt > 1) { L.bg.style.display = 'none'; return; }
      L.bg.style.display = '';
      const h = v3.groundAt(s.u, s.v);
      const pr = (x, y) => { const [u, v] = toUV(x, y); return v3.project(u * 1000, v * 1000, h); };
      const p0 = pr(500, 500), p1 = pr(600, 500), p2 = pr(500, 600);
      const a = (p1[0] - p0[0]) / 100, b = (p1[1] - p0[1]) / 100, c = (p2[0] - p0[0]) / 100, d = (p2[1] - p0[1]) / 100;
      L.bg.setAttribute('transform', `matrix(${a},${b},${c},${d},${p0[0] - 500 * a - 500 * c},${p0[1] - 500 * b - 500 * d})`);
      L.bg.setAttribute('opacity', fade.toFixed(3));
    }
    // Everything placed on the board, again: after a 3D camera move, or switching between flat and 3D.
    function reprojectAll() {
      buildStatic();
      if (in3d) placePlan();
      drawRoutes();
      api.redrawScaled();                                           // heroes and lane fronts
      view.drawDrawings(lastDrawings);
      if (lastMoves) view.drawMoves(lastMoves[0], lastMoves[1]);
      if (lastTroops) view.drawTroops(lastTroops[0], lastTroops[1], lastTroops[2]);
      if (lastRange) view.drawRange(lastRange[0], lastRange[1]); else view.drawRange(null);
      drawHighlight();
      L.pings.querySelectorAll('.ping').forEach(e => e.remove());
      for (const p of pings) drawPing(p);
    }
    if (v3) v3.onChange(() => {
      if (!in3d) return;
      const [W, H] = v3.size();
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      set3dIconK();
      reprojectAll();
    });
    // 3D camera moves: zoom keeps the point under the cursor still; zooming out past the hand-over goes back to flat.
    function zoom3d(factor, sx, sy) {
      const s = v3.getView();
      const span = Math.max(MIN_SPAN_M, s.span * factor);
      if (auto3d && span > spanOf(ENTER_W) * 1.02) {
        v3.setView({ span: spanOf(ENTER_W) * 1.02 });
        exit3d();
        return;
      }
      const before = sx == null ? null : v3.unproject(sx, sy, true);
      v3.setView({ span, tilt: manualTilt ? s.tilt : tiltFor(span) });
      if (before) {
        for (let i = 0; i < 3; i++) {                               // the camera height follows the street: refine
          const after = v3.unproject(sx, sy, true);
          if (Math.hypot(before[0] - after[0], before[1] - after[1]) < 0.02) break;
          const now = v3.getView();
          v3.setView({ u: now.u + before[0] - after[0], v: now.v + before[1] - after[1] });
        }
      }
    }
    // Show a board area (u, v in 0..1): the flat map or the 3D camera, whichever fits that size.
    function focusBounds(u0, v0, u1, v1, pad, minSize) {
      const size = Math.max(minSize, u1 - u0 + 2 * pad, v1 - v0 + 2 * pad) * 1000;
      const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
      if (v3 && auto3d && size < ENTER_W) {
        const span = Math.max(MIN_SPAN_M, spanOf(size));
        if (!in3d) enter3d(cu, cv, span);
        else v3.setView({ u: cu * 1000, v: cv * 1000, span, tilt: manualTilt ? v3.getView().tilt : tiltFor(span) });
        return;
      }
      exit3d();
      vb = { x: X(cu) - size / 2, y: Y(cv) - size / 2, w: size, h: size };
      applyVB();
    }
    view.fit = function () { exit3d(); vb = { x: 0, y: 0, w: 1000, h: 1000 }; applyVB(); };
    view.zoomAt = function (factor, cx, cy) {
      if (in3d) {
        const [W, H] = v3.size();
        zoom3d(factor, cx ?? W / 2, cy ?? H / 2);
        return;
      }
      const nw = Math.max(120, Math.min(1400, vb.w * factor));
      if (cx === undefined) { cx = vb.x + vb.w / 2; cy = vb.y + vb.h / 2; }
      if (v3 && auto3d && nw < ENTER_W && factor < 1) {
        // Hand over to the 3D camera, centred where the zoom was aimed.
        const f = nw / vb.w;
        const nx = cx - (cx - vb.x) * f, ny = cy - (cy - vb.y) * f;
        const [cu, cv] = toUV(nx + nw / 2, ny + nw / 2);
        enter3d(cu, cv, spanOf(nw));
        return;
      }
      const f = nw / vb.w;
      vb = { x: cx - (cx - vb.x) * f, y: cy - (cy - vb.y) * f, w: nw, h: vb.h * f };
      applyVB();
    };
    function svgPoint(evt) {
      const p = svg.createSVGPoint();
      p.x = evt.clientX; p.y = evt.clientY;
      return p.matrixTransform(svg.getScreenCTM().inverse());
    }
    view.svgPoint = svgPoint;
    // The board point (u, v in 0..1) under a pointer event: the flat map's coordinates, or the street under the cursor in 3D.
    function pointUV(evt) {
      if (!in3d) { const p = svgPoint(evt); return [...toUV(p.x, p.y), undefined]; }
      const r = svg.getBoundingClientRect();
      const [u, v, h] = v3.unproject(evt.clientX - r.left, evt.clientY - r.top);
      return [u / 1000, v / 1000, h];
    }
    view.pointUV = pointUV;
    // Moving a hero on the flat map: keep its upper floor (a bridge) if the new spot has one at about that height.
    // The upper floor (bridge, balcony, walkable roof) at a spot, in metres, or null: for the hero menu's level choice.
    view.upperAt = function (u, v) {
      if (!v3) return null;
      const t = v3.topAt(u * 1000, v * 1000);
      return Number.isFinite(t) ? t : null;
    };
    view.floorFor = function (u, v, h) {
      if (h == null || !v3) return null;
      const t = v3.topAt(u * 1000, v * 1000);
      return Number.isFinite(t) && Math.abs(t - h) < 1.5 ? t : null;
    };
    view.screenOf = function (u, v) {
      if (in3d) { const r = svg.getBoundingClientRect(); const s = v3.project(u * 1000, v * 1000); return [s[0] + r.left, s[1] + r.top]; }
      const p = svg.createSVGPoint();
      p.x = X(u); p.y = Y(v);
      const s = p.matrixTransform(svg.getScreenCTM());
      return [s.x, s.y];
    };

    svg.addEventListener('wheel', e => {
      e.preventDefault();
      const f = e.deltaY > 0 ? 1.15 : 1 / 1.15;
      if (in3d) { const r = svg.getBoundingClientRect(); zoom3d(f, e.clientX - r.left, e.clientY - r.top); return; }
      const p = svgPoint(e);
      view.zoomAt(f, p.x, p.y);
    }, { passive: false });

    let drag = null;
    svg.addEventListener('pointerdown', e => {
      // In 3D the middle button (or Shift + left) turns and tilts the camera.
      if (in3d && (e.button === 1 || (e.button === 0 && e.shiftKey))) {
        e.preventDefault();
        const s = v3.getView();
        drag = { type: 'turn', sx: e.clientX, sy: e.clientY, yaw0: s.yaw, tilt0: s.tilt, moved: false };
        svg.setPointerCapture(e.pointerId);
        return;
      }
      if (e.button !== 0) return;
      api.closePop();
      const p = svgPoint(e);
      const uv = pointUV(e);
      const heroEl = e.target.closest('.hero');
      const frontEl = e.target.closest('.front');
      const mkEl = e.target.closest('.mk');
      const rtH = e.target.closest('.rt-h'), rtAdd = e.target.closest('.rt-add');
      if (rtH) drag = { type: 'rtpt', i: Number(rtH.dataset.i), start: p, moved: false };
      else if (rtAdd) drag = { type: 'rtadd', i: Number(rtAdd.dataset.i), start: p, moved: false };
      else if (heroEl) drag = { type: 'hero', i: Number(heroEl.dataset.hero), start: p, moved: false };
      else if (frontEl) drag = { type: 'front', lane: frontEl.dataset.front, start: p, moved: false };
      else if (mkEl) drag = { type: 'marker', id: mkEl.dataset.id, start: p, moved: false, god: api.isGod() };
      else if (api.isDraw()) drag = { type: 'draw', pts: [uv], start: p, moved: false, path: el('path', { fill: 'none', stroke: api.drawColor(), 'stroke-width': 3, 'stroke-linecap': 'round' }, L.draw) };
      else if (in3d) { drag = { type: 'pan3', grab: uv, sx: e.clientX, sy: e.clientY, moved: false }; svg.classList.add('panning'); }
      else { drag = { type: 'pan', start: p, sx: e.clientX, sy: e.clientY, vb0: { ...vb }, moved: false }; svg.classList.add('panning'); }
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener('pointermove', e => {
      if (!drag) return;
      if (drag.type === 'turn') {
        const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
        if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
        manualTilt = true;
        yawOff = drag.yaw0 - dx * 0.35 - (flip ? 180 : 0);
        v3.setView({ yaw: drag.yaw0 - dx * 0.35, tilt: Math.max(0, Math.min(72, drag.tilt0 + dy * 0.3)) });
        return;
      }
      if (drag.type === 'pan3') {
        if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 3) drag.moved = true;
        const r = svg.getBoundingClientRect();
        const now = v3.unproject(e.clientX - r.left, e.clientY - r.top, true);
        const s = v3.getView();
        v3.setView({ u: s.u + drag.grab[0] * 1000 - now[0], v: s.v + drag.grab[1] * 1000 - now[1] });
        return;
      }
      const p = svgPoint(e);
      if (drag.type === 'pan') {
        const rect = svg.getBoundingClientRect();
        const scale = Math.max(vb.w / rect.width, vb.h / rect.height);
        const dx = (e.clientX - drag.sx) * scale, dy = (e.clientY - drag.sy) * scale;
        if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 3) drag.moved = true;
        vb = { ...drag.vb0, x: drag.vb0.x - dx, y: drag.vb0.y - dy };
        applyVB();
        return;
      }
      if (Math.hypot(p.x - drag.start.x, p.y - drag.start.y) > (in3d ? 3 : 3 * (vb.w / 1000))) drag.moved = true;
      if (!drag.moved) return;
      const [u, v, fh] = pointUV(e);
      if (drag.type === 'rtpt') api.routePointMove(drag.i, u, v, false);
      else if (drag.type === 'hero') api.moveHero(drag.i, u, v, fh);
      else if (drag.type === 'front') api.moveFront(drag.lane, view.projectToLane(drag.lane, u, v).s);
      else if (drag.type === 'marker' && drag.god) {
        const r = markerEls.get(drag.id);
        if (r) { r.m.u = u; r.m.v = v; place(r.g, u, v, mh(r.m), ik()); }
      } else if (drag.type === 'marker' && api.markerDragMove) {
        // Outside god mode a marker can be dragged off the map onto a side panel to pin its details there.
        api.markerDragMove(drag.id, e.clientX, e.clientY);
      } else if (drag.type === 'draw') {
        drag.pts.push([u, v]);
        drag.path.setAttribute('d', line(drag.pts));
      }
    });
    svg.addEventListener('pointerup', e => {
      if (!drag) return;
      const d = drag;
      drag = null;
      svg.classList.remove('panning');
      if (d.type === 'turn') return;
      const [u, v] = pointUV(e);
      if (d.type === 'rtpt') { if (d.moved) api.routePointMove(d.i, u, v, true); }
      else if (d.type === 'rtadd') api.routePointInsert(d.i, u, v);
      else if (d.type === 'hero') { if (!d.moved) api.heroClick(d.i, e); else api.heroDropped(d.i); }
      else if (d.type === 'marker') {
        if (d.moved && d.god) { const r = markerEls.get(d.id); api.markerMoved(d.id, r.m.u, r.m.v); }
        else if (d.moved && api.markerDragEnd) api.markerDragEnd(d.id, e.clientX, e.clientY);
        else api.markerClick(d.id, e);
      } else if (d.type === 'front') { if (d.moved) api.frontDropped(d.lane); }
      else if (d.type === 'draw') { if (d.pts.length > 1) api.drawDone(d.pts); else d.path.remove(); }
      else if ((d.type === 'pan' || d.type === 'pan3') && !d.moved) api.backgroundClick(u, v, e);
    });
    svg.addEventListener('dblclick', e => {
      const heroEl = e.target.closest('.hero');
      if (heroEl) api.heroDbl(Number(heroEl.dataset.hero));
    });
    svg.addEventListener('contextmenu', e => {
      e.preventDefault();
      const [u, v] = pointUV(e);
      const rtH = e.target.closest('.rt-h');
      if (rtH) { api.routePointMenu(Number(rtH.dataset.i), e); return; }
      const heroEl = e.target.closest('.hero');
      if (heroEl) { api.heroContext(Number(heroEl.dataset.hero), e); return; }
      api.contextMenu(u, v, e);
    });

    // ---------- camera (scenarios save one per step and glide between them) ----------
    // { u, v: the centre (0..1), w: board units shown top to bottom, tilt, yaw: the 3D camera's (degrees, yaw
    // north-up = 0, flip included) }. Flat map: no tilt or yaw.
    view.camera = function () {
      if (in3d) { const s = v3.getView(); return { u: s.u / 1000, v: s.v / 1000, w: s.span / UNIT_M, tilt: s.tilt, yaw: s.yaw }; }
      const [u, v] = toUV(vb.x + vb.w / 2, vb.y + vb.h / 2);
      return { u, v, w: vb.w, tilt: 0, yaw: flip ? 180 : 0 };          // looking straight down, the way the flip faces
    };
    // Show a saved camera: 3D when it is closer than the hand-over and the model is here (tilt and turn as saved),
    // else the flat map at that centre and size.
    view.setCamera = function (c) {
      if (!c) return;
      if (v3 && auto3d && c.w < ENTER_W) {
        const span = Math.max(MIN_SPAN_M, spanOf(c.w));
        const auto = tiltFor(span);
        const tilt = c.tilt != null ? c.tilt : auto;
        const yaw = c.yaw != null ? c.yaw : (flip ? 180 : 0) + yawOff;
        if (!in3d) enter3d(c.u, c.v, span);
        manualTilt = Math.abs(tilt - auto) > 0.5;
        yawOff = yaw - (flip ? 180 : 0);
        v3.setView({ u: c.u * 1000, v: c.v * 1000, span, tilt, yaw });
        return;
      }
      exit3d();
      const w = Math.max(120, Math.min(1400, c.w));
      vb = { x: X(c.u) - w / 2, y: Y(c.v) - w / 2, w, h: w };
      applyVB();
    };

    // ---------- scenario moves: arrows from where each hero was to where it goes, and ghosts of your own try ----------
    let lastMoves = null;
    view.drawMoves = function (moves, ghosts) {
      lastMoves = moves || ghosts ? [moves || [], ghosts || []] : null;
      L.moves.innerHTML = '';
      if (!lastMoves) return;
      const G = GAME(), k = ik();
      for (const m of lastMoves[0]) {
        const color = G.teams[m.team] ? G.teams[m.team].color : '#fff';
        // On screen: a straight line on the flat map; in 3D a low arc between the two spots at their own heights (street
        // or upper floor), so it never dips into the street under a bridge.
        const pts = [];
        if (!in3d) pts.push(P(m.from[0], m.from[1]), P(m.to[0], m.to[1]));
        else {
          const ha = m.from[2] ?? v3.groundAt(m.from[0] * 1000, m.from[1] * 1000), hb = m.to[2] ?? v3.groundAt(m.to[0] * 1000, m.to[1] * 1000);
          const lift = Math.min(8, 0.18 * Math.hypot(m.to[0] - m.from[0], m.to[1] - m.from[1]) * 1000 * UNIT_M);
          for (let i = 0; i <= 24; i++) {
            const f = i / 24;
            pts.push(P(m.from[0] + (m.to[0] - m.from[0]) * f, m.from[1] + (m.to[1] - m.from[1]) * f, ha + (hb - ha) * f + 0.6 + lift * 4 * f * (1 - f)));
          }
        }
        if (pts.some(p => p[2] > 1)) continue;
        // The head stops just short of the piece's token, so both stay readable.
        const kk = Math.max(0.8, k), R = 17 * kk, s = 15 * kk, w = 3.2 * kk;
        const tipEnd = pts[pts.length - 1];
        let j = pts.length - 1;
        while (j > 0 && Math.hypot(pts[j][0] - tipEnd[0], pts[j][1] - tipEnd[1]) < R + s) j--;
        let dx = tipEnd[0] - pts[j][0], dy = tipEnd[1] - pts[j][1];
        const len = Math.hypot(dx, dy);
        if (len < R + s + 2) continue;                                // too short on screen to draw
        dx /= len; dy /= len;
        const tip = [tipEnd[0] - dx * R, tipEnd[1] - dy * R], base = [tip[0] - dx * s, tip[1] - dy * s];
        const d = 'M' + pts.slice(0, j + 1).concat([base]).map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L');
        el('path', { d, class: 'move-case', fill: 'none', 'stroke-width': (w + 3).toFixed(1) }, L.moves);
        el('path', { d, class: 'move-arrow', fill: 'none', stroke: color, 'stroke-width': w.toFixed(1) }, L.moves);
        const n = [-dy * s * 0.62, dx * s * 0.62];
        el('path', { d: `M${tip[0].toFixed(1)},${tip[1].toFixed(1)}L${(base[0] + n[0]).toFixed(1)},${(base[1] + n[1]).toFixed(1)}L${(base[0] - n[0]).toFixed(1)},${(base[1] - n[1]).toFixed(1)}Z`, class: 'move-head', fill: color }, L.moves);
      }
      for (const g of lastMoves[1]) {
        const color = G.teams[g.team] ? G.teams[g.team].color : '#fff';
        const e = el('g', { class: 'ghost' }, L.moves);
        place(e, g.u, g.v, g.h ?? undefined, k);
        el('circle', { r: 13.5, fill: 'none', stroke: color, 'stroke-width': 2.2, 'stroke-dasharray': '4 3' }, e);
        const t = el('text', { y: 4, 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 800, fill: color }, e);
        t.textContent = abbr(g.name || '');
        const tip = el('title', {}, e);
        tip.textContent = 'Your move: ' + (g.name || '');
      }
    };

    view.setFlip = function (f) {
      flip = f;
      if (in3d) { v3.setView({ yaw: (flip ? 180 : 0) + yawOff }); }
      view.rebuild();
    };
    view.setIconSet = function (name) { useIconSet(name); buildMarkers(); api.redrawScaled(); };
    view.isFlipped = () => flip;
    view.rebuild = function () { buildStatic(); buildMarkers(); api.redrawScaled(); };
    view.rebuildMarkers = buildMarkers;
    view.rebuildStatic = buildStatic;
    view.markerEl = id => markerEls.get(id);
    view.rebuild();
    applyVB();
    return view;
  };
})();
