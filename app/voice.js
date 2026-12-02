// Spoken lines, built from pieces: "Mid-Boss" + "and Bridge buffs" + "in 15". The app plays each piece from a recorded
// natural voice pack (voices/<id>.js, made on this PC by tools/make_voices.py with Kokoro) and falls back to the
// computer's own speech voice for anything not recorded. No DOM here; tools/voice_phrases.js and the tests use it in
// Node to list every piece a pack must hold.
(function (root) {
  'use strict';

  // The key a piece is stored under: lower case, letters, digits, apostrophes, single spaces.
  const key = s => String(s).toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

  // ["A", "B", "C"] -> ["A", "B", "and C"]
  const list = names => names.map((n, i) => (i > 0 && i === names.length - 1 ? 'and ' + n : n));

  // A full alert: "Mid-Boss and Bridge buffs in 15".
  const alertFull = (voices, secs) => list(voices).concat('in ' + secs);
  // A short alert: "Mid-Boss and Buffs".
  const alertShort = shorts => list(shorts);

  // "in 2 minutes" + "10 seconds", or "in 40 seconds".
  function timeParts(s) {
    s = Math.max(0, Math.round(s));
    const m = Math.floor(s / 60), r = s % 60;
    if (!m) return ['in ' + r + ' seconds'];
    return ['in ' + m + (m === 1 ? ' minute' : ' minutes')].concat(r ? [r + ' seconds'] : []);
  }
  // The "what's next?" hotkey.
  const nextParts = (voice, secs, randomTime) => (!voice ? ['Nothing coming up'] : randomTime ? [voice, 'random time'] : [voice].concat(timeParts(secs)));

  // What the computer's own voice says for the same pieces (commas where a list has them).
  const text = parts => parts.map((p, i) => (i === 0 ? '' : /^(and|in) /.test(p) || /^\d/.test(p) ? ' ' : ', ') + p).join('');

  const HOTKEY_WORDS = ['Clock running', 'Paused', 'New match', 'Mid-Boss down', 'Urn taken', 'No urn on the map'];
  const MAX_LEAD = 90;                   // alert lead times up to this many seconds are recorded ("in 15")

  // Every piece a voice pack holds, from the game data: names (full and short, also as "and ..."), times, hotkey words.
  function allPieces(game) {
    const names = new Set();
    const sides = (game.spawns.urn_spawn && game.spawns.urn_spawn.sides || []).map(k => (game.lanes[k] || {}).name).filter(Boolean);
    for (const [k, s] of Object.entries(game.spawns || {})) {
      if (!s || typeof s !== 'object' || !s.voice) continue;
      names.add(s.voice);
      names.add(s.short || s.label);
      names.add(s.voice + ' respawn');
      if (k === 'urn_spawn') for (const side of sides) { names.add(s.voice + ' on ' + side + ' side'); names.add((s.short || 'Urn') + ' ' + side); }
      if (k === 'rift') names.add(s.voice + ' window opens');
    }
    for (const ev of game.events || []) if (ev.voice) names.add(ev.voice);
    names.add('Trooper wave');                         // the engine's own wave alert (app/engine.js), short "Wave"
    names.add('Wave');
    const out = new Set();
    for (const n of names) { out.add(n); out.add('and ' + n); }
    for (let n = 1; n <= MAX_LEAD; n++) out.add('in ' + n);
    for (let n = 0; n < 60; n++) out.add('in ' + n + ' seconds');
    for (let n = 1; n < 60; n++) out.add(n + ' seconds');
    for (let n = 1; n <= 90; n++) out.add('in ' + n + (n === 1 ? ' minute' : ' minutes'));
    for (const w of HOTKEY_WORDS.concat(['Nothing coming up', 'random time'])) out.add(w);
    return [...out];
  }

  // The natural voices a pack can be made in (Kokoro voice ids; grades from Kokoro's own voice list).
  const PACKS = [
    { id: 'heart', kokoro: 'af_heart', name: 'Heart', desc: 'US, warm (most natural)' },
    { id: 'bella', kokoro: 'af_bella', name: 'Bella', desc: 'US, bright' },
    { id: 'michael', kokoro: 'am_michael', name: 'Michael', desc: 'US, male' },
    { id: 'emma', kokoro: 'bf_emma', name: 'Emma', desc: 'British' },
  ];

  const api = { key, list, alertFull, alertShort, timeParts, nextParts, text, allPieces, PACKS, HOTKEY_WORDS, MAX_LEAD };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HB_VOICE = api;
})(typeof window !== 'undefined' ? window : globalThis);
