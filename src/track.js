/* ============================================================
   track.js : les montagnes.
   Repère : z avance vers le bas de la pente, y vers le haut.
   La piste suit une ligne centrale cx(z) ; u = x - cx(z).
   ============================================================ */
const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function makeRng(seed) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r(); r.pick = l => l[Math.floor(r() * l.length)]; return r;
}
// bruit de valeur 2D, lissé
const hash2 = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash2(xi, yi), hash2(xi + 1, yi), fx), lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), fx), fy);
}

/* Couleurs en RGB linéaire approché ; sun = direction vers le soleil */
const COURSES = [
  { id: 'dawn', len: 2850, seed: 11, slope: .29, turn: .34, width: 19, trees: .8, ramps: 12, rails: 3, rocks: 5, target: 15000, skill: .9,
    sun: [-.55, .42, .52], sunC: [1.75, 1.08, .66], amb: [.32, .45, .78], fog: [1.02, .62, .50], skyT: [.07, .24, .70], skyH: [1.25, .66, .42], tree: [.10, .22, .20] },
  { id: 'cedar', len: 2550, seed: 23, slope: .31, turn: .48, width: 16, trees: 1.7, ramps: 13, rails: 5, rocks: 8, target: 24000, skill: .95,
    sun: [.45, .62, .35], sunC: [1.45, 1.32, 1.1], amb: [.36, .50, .74], fog: [.72, .84, .95], skyT: [.07, .28, .66], skyH: [.62, .82, .96], tree: [.07, .24, .13] },
  { id: 'canyon', len: 2700, seed: 37, slope: .33, turn: .56, width: 13, trees: .25, ramps: 15, rails: 5, rocks: 16, target: 42000, skill: .985, rock: 1, slide: 1,
    sun: [.6, .40, .6], sunC: [1.75, 1.02, .58], amb: [.40, .40, .66], fog: [1.02, .58, .38], skyT: [.13, .19, .56], skyH: [1.25, .60, .28], tree: [.15, .22, .14] },
  { id: 'night', len: 2850, seed: 58, slope: .32, turn: .46, width: 17, trees: 1, ramps: 19, rails: 9, rocks: 5, target: 45000, skill: 1.01,
    sun: [-.5, .55, -.2], sunC: [1.5, 1.34, 1.08], amb: [.33, .48, .76], fog: [.70, .82, .95], skyT: [.06, .25, .64], skyH: [.60, .80, .97], tree: [.05, .13, .13] },
  { id: 'summit', len: 3150, seed: 71, slope: .37, turn: .58, width: 15, trees: .55, ramps: 17, rails: 5, rocks: 18, target: 70000, skill: 1.035, storm: 1, slide: 1, rock: .6,
    sun: [.3, .6, -.2], sunC: [.95, .98, 1.02], amb: [.46, .54, .66], fog: [.70, .77, .84], skyT: [.36, .46, .58], skyH: [.74, .81, .87], tree: [.08, .17, .16] },
  // les deux pistes extrêmes : crevasses à sauter, flaques de boue
  { id: 'rift', len: 3000, seed: 89, slope: .37, turn: .52, width: 13, trees: .45, ramps: 9, rails: 3, rocks: 14, target: 50000, skill: 1.05, rock: .8, pits: 9, mud: 4,
    sun: [-.45, .5, .6], sunC: [1.5, 1.4, 1.28], amb: [.36, .52, .82], fog: [.70, .83, .97], skyT: [.03, .18, .55], skyH: [.60, .82, .99], tree: [.06, .20, .16] },
  { id: 'thaw', len: 3100, seed: 97, slope: .39, turn: .6, width: 12, trees: 1.3, ramps: 10, rails: 4, rocks: 13, target: 55000, skill: 1.06, rock: .5, pits: 7, mud: 13, slide: 1,
    sun: [.55, .5, .45], sunC: [1.7, 1.45, 1.05], amb: [.38, .46, .62], fog: [.88, .80, .68], skyT: [.17, .37, .70], skyH: [.92, .84, .68], tree: [.08, .24, .10] },
];
/* La même montagne de nuit : lune, projecteurs, guirlandes */
const NIGHT = { night: 1, sun: [-.35, .72, .42], sunC: [.36, .46, .78], amb: [.13, .18, .38], fog: [.10, .16, .34], skyT: [.015, .03, .10], skyH: [.10, .20, .42] };
const variants = {};
function courseAt(i, night) { const c = COURSES[i], k = c.id + (night ? 'n' : 'd'); return variants[k] ||= night ? { ...c, ...NIGHT, fog: c.storm ? [.15, .19, .30] : NIGHT.fog } : c; }
const tracks = new Map(), trackOf = c => { if (!tracks.has(c)) { if (tracks.size > 3) tracks.delete(tracks.keys().next().value); tracks.set(c, makeTrack(c)); } return tracks.get(c); };
const CHUNK = 40;

function makeTrack(c) {
  const r = makeRng(c.seed * 9176 + 5), N = c.len + 760;
  const T = { c, len: c.len, N, cx: new Float32Array(N), by: new Float32Array(N), hw: new Float32Array(N), bank: new Float32Array(N),
    ramps: [], rails: [], pads: [], trees: [], rocks: [], gems: [], lamps: [], flags: [], solid: [] };
  const p = Array.from({ length: 8 }, () => r() * TAU);

  // falaises naturelles : le sol se dérobe d'un coup
  const cliffs = []; if (!c.pits) for (let z = 420 + r() * 120; z < c.len - 260; z += r.range(380, 620)) cliffs.push({ z, h: r.range(4.5, 7.5) + (c.slope - .29) * 30 });
  T.cliffs = cliffs;
  let x = 0, y = 0, pa = 0;
  for (let z = 0; z < N; z++) {
    const go = smooth(60, 200, z) * (1 - smooth(c.len - 60, c.len + 40, z));
    const a = c.turn * go * (Math.sin(z / 52 + p[0]) * .62 + Math.sin(z / 27 + p[1]) * .22 + Math.sin(z / 110 + p[2]) * .5);
    let m = c.slope + Math.sin(z / 47 + p[3]) * .06 + Math.sin(z / 23 + p[4]) * .035;
    m = lerp(.16, m, smooth(6, 70, z)); m = lerp(m, -.015, smooth(c.len + 15, c.len + 110, z));
    for (const k of cliffs) {
      const d = z - k.z;
      if (d > -26 && d <= 0) m *= lerp(1, .12, smooth(-26, -6, d));                    // replat avant le vide
      if (d > 0 && d <= 5) m += k.h / 5 * (d < 5 ? 1 : .5);
      if (d > 5 && d < 45) m += .13 * (1 - (d - 5) / 40);                                // réception en pente
    }
    x += Math.tan(a); y -= m; T.cx[z] = x; T.by[z] = y;
    T.bank[z] = clamp((a - pa) * 4.2, -.16, .16); pa = a;
    T.hw[z] = lerp(26, c.width + Math.sin(z / 71 + p[5]) * 3.5 + Math.sin(z / 31 + p[6]) * 1.5, smooth(30, 120, z) * (1 - smooth(c.len - 30, c.len + 60, z)));
  }
  // crevasses : un bord relevé pour prendre l'élan, puis un trou profond sur toute la largeur
  T.pits = []; if (c.pits) { const step = (c.len - 520) / c.pits; for (let i = 0; i < c.pits; i++) { const z0 = 300 + i * step + r.range(-.25, .25) * step; if (cliffs.some(k => Math.abs(k.z - z0) < 110)) continue; const g = r.range(9, 13) + i / c.pits * 3; T.pits.push({ z0, z1: z0 + g, d: r.range(8, 11), lip: r.range(.8, 1.1), up: 0 }); } }
  T.pitH = Z => { for (const q of T.pits) { if (Z < q.z0 - 10 || Z > q.z1 + 26) continue; return q.lip * smooth(q.z0 - 10, q.z0 - .4, Z) * (1 - smooth(q.z0 - .4, q.z0 + .2, Z)) - q.d * smooth(q.z0 - .5, q.z0 + .8, Z) * (1 - smooth(q.z1 - .8, q.z1 + .4, Z)) + q.up * smooth(q.z1 - .8, q.z1 + .4, Z) * (1 - smooth(q.z1 + 3, q.z1 + 26, Z)); } return 0; };
  T.inPit = (Z, m = 0) => T.pits.find(q => Z > q.z0 - m && Z < q.z1 + m);
  const at = (A, z) => { const f = clamp(z, 0, N - 1.001), i = f | 0; return A[i] + (A[i + 1] - A[i]) * (f - i); };
  T.mid = z => at(T.cx, z); T.base = z => at(T.by, z); T.half = z => at(T.hw, z);
  // le bord d'en face est relevé : sans un grand saut, on tombe dans le trou
  for (const q of T.pits) q.up = Math.max(0, T.base(q.z0) - T.base(q.z1) - 2.6);
  T.dir = z => Math.atan2(T.mid(z + 3) - T.mid(z - 3), 6);

  // --- hauteur du terrain (sans tremplins)
  const wall = 1 + (c.rock || 0) * 1.4;
  T.ground = (X, Z) => {
    const u = X - at(T.cx, Z), w = at(T.hw, Z), a = Math.abs(u), e = Math.max(0, a - w), b = at(T.bank, Z);
    let h = at(T.by, Z) - clamp(u, -w, w) * b;
    if (e > 0) { const q = e < 14 ? e * e * .021 * wall : 4.1 * wall + (e - 14) * .59 * wall; h += q + Math.min(e * .2, 7) * (noise2(X * .055 + 9, Z * .055) - .5) * (1 + (c.rock || 0)) * 1.5; }
    const off = 1 + Math.min(e, 8) * .3;
    return h + (noise2(X * .07, Z * .05) - .5) * .55 * off + (noise2(X * .19 + 40, Z * .16) - .5) * .14 * off + (T.pits.length ? T.pitH(Z) : 0);
  };

  // --- tremplins : posés dans la piste, réception dégagée
  const used = cliffs.map(k => [k.z - 60, k.z + 70]).concat(T.pits.map(q => [q.z0 - 50, q.z1 + 45]));
  const free = (z, a, b) => z - a > 90 && z + b < c.len - 70 && !used.some(q => z + b > q[0] && z - a < q[1]);
  // boue : freine fort ; certaines flaques barrent toute la piste
  T.mud = []; for (let i = 0, t = 0; i < (c.mud || 0) && t < 1500; t++) { const l = r.range(14, 28), z = r.range(160, c.len - 140); if (!free(z, 8, l + 8)) continue; const full = r() < .3, w = full ? T.half(z) * 2 + 3 : r.range(6, 9.5), room = Math.max(0, T.half(z) - w / 2); T.mud.push({ z, l, w, u: full ? 0 : r.range(-room, room) }); used.push([z - 6, z + l + 8]); i++; }
  T.mudAt = (X, Z) => { for (const q of T.mud) if (Z > q.z && Z < q.z + q.l && Math.abs(X - at(T.cx, Z) - q.u) < q.w / 2 * (1 - .25 * Math.pow(Math.abs((Z - q.z) / q.l * 2 - 1), 4))) return q; return null; };
  // portes de vitesse d'abord, à intervalles réguliers : au sol, réutilisables, pour tous les riders
  for (let z = 200; z < c.len - 160; z += r.range(250, 310)) for (let k = 0; k < 16; k++) { const q = z + k * 8; if (!free(q, 10, 16)) continue; const room = T.half(q) - 3.4; T.pads.push({ z: q, l: 9, w: 4.2, u: r.range(-.8, .8) * room }); used.push([q - 8, q + 14]); break; }
  for (let i = 0, t = 0; i < c.ramps && t < 1500; t++) {
    const z = r.range(110, c.len - 120), big = r() < .34; if (!free(z, 22, 62)) continue;
    const w = big ? r.range(8, 11) : r.range(4.6, 6.5), l = big ? 16 : 12, h = big ? r.range(4.1, 4.9) : r.range(2.4, 3.1), room = T.half(z) - w / 2 - 1;
    T.ramps.push({ z, l, w, h, u: clamp(r.range(-1, 1) * room, -room, room), big }); used.push([z - 24, z + 64]); i++;
  }
  // --- barres à glisser
  for (let i = 0, t = 0; i < c.rails && t < 1500; t++) {
    const l = r.range(28, 46), z = r.range(150, c.len - 160); if (!free(z, 10, l + 22)) continue;
    const room = T.half(z) - 4; T.rails.push({ z, z1: z + l, u: r.range(-room, room), h: .95, log: r() < .4 }); used.push([z - 12, z + l + 26]); i++;
  }
  T.ramps.sort((a, b) => a.z - b.z); T.rails.sort((a, b) => a.z - b.z);
  T.rampH = (X, Z) => {
    for (const q of T.ramps) {
      if (Z < q.z || Z > q.z + q.l) continue;
      if (Math.abs(X - at(T.cx, Z) - q.u) > q.w / 2) return 0;
      const t = (Z - q.z) / q.l; return q.h * t * t * (1.35 - .35 * t);
    }
    return 0;
  };
  T.floor = (X, Z) => T.ground(X, Z) + T.rampH(X, Z);

  // --- cristaux : sur les trajectoires de saut et les bonnes lignes
  const gem = (z, u, up) => { const X = T.mid(z) + u; T.gems.push({ x: X, z, y: T.ground(X, z) + up }); };
  for (const q of T.ramps) for (let i = 0; i < 4; i++) { const d = 8 + i * 7; gem(q.z + q.l + d, q.u, q.h + 2.2 + Math.sin(i / 3 * Math.PI) * (q.big ? 2.4 : 1.2) - i * .5); }
  for (const q of T.pits) for (let i = 0; i < 5; i++) { const t = i / 4, z = lerp(q.z0 - 2, q.z1 + 4, t); gem(z, 0, (T.base(q.z0) - T.base(z)) + 3.2 + Math.sin(t * Math.PI) * 2.2 - (T.pitH(z) < -1 ? T.pitH(z) : 0)); }
  for (let z = 90; z < c.len - 60; z += 75) if (free(z, 4, 26)) { const u = r.range(-.65, .65) * T.half(z); for (let i = 0; i < 4; i++) gem(z + i * 6, u + Math.sin(i * .8) * 1.6, 1); }

  // --- forêt, rochers, balises
  for (let z = -10; z < N - 30; z += 1) {
    const w = T.half(z), dens = c.trees * (.55 + .9 * noise2(z * .02, 5));
    if (T.inPit(z, 3)) { r(); r(); continue; }
    if (r() < dens * .9) for (const s of [-1, 1]) if (r() < .72) {
      const e = 3.2 + Math.pow(r(), 1.5) * 52, X = T.mid(z) + s * (w + e);
      const t = { x: X, z: z + r(), s: r.range(.75, 1.65) * (e > 20 ? 1.25 : 1), rot: r() * TAU, k: (r() * 2) | 0 }; t.y = T.ground(t.x, t.z) - .25; T.trees.push(t);
      if (e < 22) T.solid.push({ x: t.x, z: t.z, r: .42 * t.s, h: 8 });
    }
    if (c.rock && r() < .22 * c.rock) { const s = r() < .5 ? -1 : 1, e = 4 + r() * 34, X = T.mid(z) + s * (w + e); T.rocks.push({ x: X, z, y: T.ground(X, z) - .6, s: r.range(1.6, 5.5), rot: r() * TAU }); if (e < 14) T.solid.push({ x: X, z, r: 1.5, h: 4 }); }
  }
  for (let i = 0, t = 0; i < c.rocks && t < 500; t++) {        // obstacles au milieu de la piste
    const z = r.range(240, c.len - 120); if (!free(z, 6, 8)) continue; const u = r.range(-.8, .8) * T.half(z), X = T.mid(z) + u;
    if (r() < .5 && c.trees > .3) { T.trees.push({ x: X, z, y: T.ground(X, z) - .2, s: .95, rot: r() * TAU, k: 0 }); T.solid.push({ x: X, z, r: .45, h: 7 }); }
    else { const s = r.range(1, 1.6); T.rocks.push({ x: X, z, y: T.ground(X, z) - .35, s, rot: r() * TAU }); T.solid.push({ x: X, z, r: s * .85, h: s * 1.1 }); }
    used.push([z - 8, z + 10]); i++;
  }
  for (let z = 40; z < c.len + 60; z += 22) for (const s of [-1, 1]) { if (T.inPit(z, 2)) continue; const X = T.mid(z) + s * (T.half(z) + 1.2); T.flags.push({ x: X, z, y: T.ground(X, z), s, k: ((z / 22) | 0) % 2 }); }
  if (c.night) for (let z = 20; z < c.len + 80; z += 44) { const s = ((z / 44) | 0) % 2 ? 1 : -1, X = T.mid(z) + s * (T.half(z) + 4); T.lamps.push({ x: X, z, y: T.ground(X, z), s }); }
  // index spatial par tranche de 10 m
  T.bins = []; for (const o of T.solid) (T.bins[Math.max(0, (o.z / 10) | 0)] ||= []).push(o);
  return T;
}
