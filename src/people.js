/* ============================================================
   people.js : les six riders (visage, cheveux, tenue) et les planches.
   Le visage est sculpté par calcul (relief) ; yeux, sourcils, lèvres
   et barbe sont peints pixel par pixel dans le shader « skin ».
   Repère de la tête : demi-hauteur = 1, yeux à y = 0, regard vers +z.
   ============================================================ */
const PEOPLE = [
  { id: 'lina', name: 'Lina', f: 1, skin: [.60, .37, .25], hair: [.055, .028, .016], eye: [.16, .07, .025], lip: [.52, .15, .13], jaw: 1.12, nose: .86, lips: 1.15, brow: .9, beard: 0, hat: 'beanie', hatC: [.82, .10, .08], hatD: [.92, .90, .86], hairS: 'long', jacket: [.75, .10, .07], trim: [.92, .90, .86], pants: [.045, .055, .10] },
  { id: 'adam', name: 'Adam', f: 0, skin: [.64, .41, .29], hair: [.10, .055, .028], eye: [.10, .20, .12], lip: [.46, .20, .16], jaw: .82, nose: 1.05, lips: .85, brow: 1.2, beard: .8, hat: 'helmet', hatC: [.07, .08, .10], hatD: [.95, .55, .06], hairS: 'short', jacket: [.04, .17, .42], trim: [.95, .55, .06], pants: [.10, .10, .11] },
  { id: 'amara', name: 'Amara', f: 1, skin: [.20, .095, .052], hair: [.018, .012, .010], eye: [.07, .03, .014], lip: [.26, .07, .065], jaw: 1.08, nose: 1.12, lips: 1.45, brow: .9, beard: 0, hat: 'band', hatC: [.95, .62, .05], hatD: [.10, .42, .38], hairS: 'curly', jacket: [.88, .50, .04], trim: [.06, .30, .28], pants: [.06, .20, .19] },
  { id: 'kenji', name: 'Kenji', f: 0, skin: [.68, .46, .32], hair: [.014, .012, .014], eye: [.06, .03, .016], lip: [.50, .24, .18], jaw: .95, nose: .84, lips: .95, brow: 1, beard: .12, hat: 'band', hatC: [.88, .88, .90], hatD: [.75, .08, .06], hairS: 'straight', jacket: [.80, .81, .84], trim: [.75, .08, .06], pants: [.05, .05, .06] },
  { id: 'sofia', name: 'Sofia', f: 1, skin: [.78, .54, .43], hair: [.52, .34, .15], eye: [.08, .24, .42], lip: [.62, .23, .21], jaw: 1.2, nose: .8, lips: 1, brow: .75, beard: 0, hat: 'helmet', hatC: [.86, .86, .90], hatD: [.30, .62, .78], hairS: 'braid', jacket: [.28, .10, .40], trim: [.80, .55, .80], pants: [.70, .70, .73] },
  { id: 'idris', name: 'Idris', f: 0, skin: [.15, .073, .042], hair: [.014, .010, .009], eye: [.05, .022, .012], lip: [.21, .085, .07], jaw: .78, nose: 1.2, lips: 1.3, brow: 1.1, beard: .95, hat: 'beanie', hatC: [.05, .27, .20], hatD: [.05, .27, .20], hairS: 'short', jacket: [.05, .30, .22], trim: [.85, .75, .50], pants: [.18, .14, .10] },
];
/* Planches : toutes disponibles, chacune avec sa forme, son dessin et son caractère */
const BOARDS = [
  { id: 'fire', sp: 1, tu: 1, ro: 1, en: 1, c: [.90, .12, .05], c2: [1, .62, .04], art: 'flame', tip: 'round' },
  { id: 'edge', sp: 1, tu: 1.2, ro: .97, en: 1.02, c: [.03, .24, .72], c2: [.85, .92, 1], art: 'wave', tip: 'round' },
  { id: 'sun', sp: .99, tu: 1.04, ro: 1.25, en: 1.2, c: [1, .62, .03], c2: [.62, .06, .10], art: 'rays', tip: 'blunt' },
  { id: 'comet', sp: 1.025, tu: .93, ro: .97, en: 1, c: [.22, .05, .50], c2: [.96, .35, .72], art: 'stars', tip: 'swallow' },
  { id: 'cedar', sp: 1.01, tu: 1.08, ro: 1, en: .95, c: [.38, .18, .07], c2: [.70, .42, .20], art: 'wood', tip: 'swallow' },
  { id: 'check', sp: 1, tu: 1.03, ro: 1.1, en: 1.08, c: [.03, .035, .05], c2: [.92, .93, .95], art: 'check', tip: 'blunt' },
];

/* ---------- surfaces lisses sur une grille (colonnes refermées) ---------- */
function gridSurf(rows, cols, at, col, out = []) {
  const P = [], N = [], K = [];
  for (let j = 0; j <= rows; j++) { P.push([]); K.push([]); for (let i = 0; i < cols; i++) { P[j].push(at(j / rows, i / cols)); K[j].push(col(j / rows, i / cols, P[j][i])); } }
  let cx = 0, cy = 0, cz = 0, n = 0; for (const r of P) for (const p of r) { cx += p[0]; cy += p[1]; cz += p[2]; n++; } const C = [cx / n, cy / n, cz / n];
  for (let j = 0; j <= rows; j++) { N.push([]); for (let i = 0; i < cols; i++) { const a = P[j][(i + 1) % cols], b = P[j][(i + cols - 1) % cols], c = P[Math.min(rows, j + 1)][i], d = P[Math.max(0, j - 1)][i]; let m = V3.x(V3.s(a, b), V3.s(c, d)); if (Math.hypot(...m) < 1e-9) m = V3.s(P[j][i], C); m = V3.n(m); if (V3.d(m, V3.s(P[j][i], C)) < 0) m = m.map(v => -v); N[j].push(m); } }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const q = (i + 1) % cols; for (const [a, b] of [[j, i], [j + 1, i], [j + 1, q], [j, i], [j + 1, q], [j, q]]) out.push(...P[a][b], ...N[a][b], ...K[a][b], 0); }
  return out;
}
const gs = (x, w) => Math.exp(-(x * x) / (w * w));

/* relief du crâne et du visage, hauteur y, angle az (0 = face) */
function headAt(y, az, q, plain) {
  const pw = y < 0 ? 2.75 : 2.2, rho = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y), pw)), 1 / pw), s = Math.sin(az), c = Math.cos(az), lo = smooth(.02, -.95, y);
  let x = s * rho * .70, z = c * rho * .85;
  x *= 1 - lo * (.20 + .13 * (q.jaw - .8)); x *= 1 + .045 * gs(y - .32, .4);
  if (z < 0) { z *= 1.06 - .5 * smooth(-.1, -.85, y); z -= .05 * gs(y - .25, .4) * -c; } else z *= .97 - .03 * lo;
  if (plain) return [x, y, z];
  const fm = smooth(.12, .55, c), ax = Math.abs(x); let d = 0;
  d += .050 * gs(y - .17, .10) * gs(ax - .22, .24) * (q.f ? .55 : 1.15);                         // arcades
  d -= .105 * gs(ax - .285, .15) * gs(y - .02, .105); d += .052 * gs(ax - .285, .105) * gs(y - .005, .062);   // orbites, globes
  const t = clamp((.10 - y) / .42, 0, 1), below = smooth(-.395, -.325, y), nw = (.062 + .05 * t) * (.55 + .45 * q.nose);
  d += lerp(.035, .235, Math.pow(t, 1.25)) * gs(x, nw * 1.25) * below * smooth(.22, .02, y) * (.75 + .25 * q.nose);       // nez
  d += .075 * gs(ax - .088 * q.nose, .042) * gs(y + .315, .05);                                                             // ailes du nez
  d += .042 * gs(ax - .42, .17) * gs(y + .17, .17); d -= .03 * gs(ax - .37, .12) * gs(y + .5, .16);                          // pommettes, joues
  d += (.052 * gs(y + .468 - x * x * .9, .038) + .062 * gs(y + .572 - x * x * .9, .046)) * gs(x, .185) * (.6 + .4 * q.lips); d -= .030 * gs(y + .517 - x * x * .95, .016) * gs(x, .17); // lèvres
  d -= .022 * gs(y + .68, .05) * gs(x, .16); d += .075 * gs(x, q.f ? .12 : .19) * gs(y + .86, .11);                         // menton
  return [x, y, z + d * fm];
}
// lignes plus serrées là où sont les traits
const rowY = t => t < .12 ? lerp(-1, -.78, t / .12) : t < .78 ? lerp(-.78, .30, (t - .12) / .66) : lerp(.30, 1, (t - .78) / .22);
const colA = t => { const u = t * 2 - 1, a = Math.abs(u); return Math.sign(u || 1) * (a < .64 ? a / .64 * 1.30 : lerp(1.30, Math.PI, (a - .64) / .36)); };
const W3 = [1, 1, 1];

function headMesh(q, hi) {
  const R = hi ? 68 : 20, C = hi ? 76 : 24, o = gridSurf(R, C, (a, b) => headAt(rowY(a), colA(b), q), () => W3);
  for (const s of [-1, 1]) gridSurf(hi ? 10 : 5, hi ? 12 : 7, (a, b) => { const t = a * Math.PI, p = b * TAU, k = 1 - .35 * gs(a - .5, .16) * (Math.sin(p) * s > 0 ? 1 : 0); return [s * (.665 + Math.sin(t) * Math.sin(p) * s * .075 * k), -.06 + Math.cos(t) * .185, -.07 + Math.sin(t) * Math.cos(p) * .115 - Math.cos(t) * .03]; }, () => W3, o);
  return o;
}
/* limite basse des cheveux selon l'angle */
const hairLine = (a, q) => { a = Math.abs(a); const b = q.f ? -.72 : -.55; return a < .95 ? lerp(.60, .46, a / .95) : a < 1.45 ? lerp(.46, q.f ? -.02 : .0, (a - .95) / .5) : a < 1.85 ? lerp(q.f ? -.02 : 0, -.12, (a - 1.45) / .4) : lerp(-.12, b, smooth(1.85, 2.5, a)); };
function gearMesh(q, hi) {
  const o = [], R = hi ? 50 : 18, C = hi ? 72 : 24, sc = (p, k) => [p[0] * k, p[1] < 0 ? p[1] : p[1] * k, p[2] * k], yy = t => lerp(-.86, 1, t);
  const shell = (cover, size, col) => gridSurf(R, C, (a, b) => { const y = yy(a), az = b * TAU - Math.PI, v = cover(y, az); return sc(headAt(y, az, q, 1), lerp(.90, size(y, az), v)); }, (a, b) => col(yy(a), b * TAU - Math.PI), o);
  const hk = (az, y) => { const s = .62 + .75 * noise2(az * 24 + 50, y * 2.2) + .25 * noise2(az * 60 + 90, y * 3); return q.hair.map(v => v * s); };
  const under = q.hat !== 'band', curly = q.hairS === 'curly';
  // chevelure
  shell((y, az) => smooth(-.03, .05, y - hairLine(az, q)), (y, az) => under ? 1.055 + .012 * noise2(az * 18, y * 4) : curly ? 1.17 + .20 * noise2(az * 5.5 + 9, y * 6 + 5) + .07 * noise2(az * 15, y * 15 + 9) + .14 * smooth(.2, .9, y) : 1.10 + .05 * noise2(az * 16, y * 2) + .05 * smooth(.45, .95, y), (y, az) => hk(az, y));
  const tube = (pts, r0, r1, col, seg = hi ? 9 : 5) => { const n = pts.length - 1; gridSurf(n * (hi ? 3 : 1), seg, (a, b) => { const f = a * n, i = Math.min(n - 1, f | 0), t = f - i, P = pts[i].map((v, k) => lerp(v, pts[i + 1][k], t)), D = V3.n(V3.s(pts[i + 1], pts[i])), X = V3.n(V3.x(D, Math.abs(D[0]) > .9 ? [0, 0, 1] : [1, 0, 0])), Y = V3.x(X, D), r = (a < .03 || a > .97 ? .25 : 1) * lerp(r0, r1, a), g = b * TAU; return V3.a(V3.a(P, X, Math.cos(g) * r), Y, Math.sin(g) * r); }, (a, b) => col(a, b), o); };
  if (q.hairS === 'long') for (let i = 0; i < 13; i++) { const a = lerp(1.62, TAU - 1.62, i / 12), s = Math.sin(a), c = Math.cos(a), w = .06 * noise2(i, 3); tube([[s * .70, .12, c * .86], [s * .76, -.45, c * .80 - .02], [s * .80 + w, -1.05, c * .62 - .10], [s * .74, -1.75 - w * 3, c * .5 - .16]], .17, .05, (t, b) => hk(i * .37 + b, t * 3)); }
  if (q.hairS === 'braid') for (const sd of [-1, 1]) for (let i = 0; i < 8; i++) { const t = i / 7, c = [sd * (.56 + .10 * Math.sin(t * 2)), -.45 - t * 1.35, -.22 + t * .42]; gridSurf(hi ? 8 : 4, hi ? 10 : 6, (a, b) => { const p = a * Math.PI, g = b * TAU, r = .135 - t * .05; return [c[0] + Math.sin(p) * Math.cos(g) * r + (i % 2 ? .03 : -.03), c[1] + Math.cos(p) * r * 1.05, c[2] + Math.sin(p) * Math.sin(g) * r]; }, (a, b) => i === 7 ? q.hatD : hk(b * 2 + i, a * 4), o); }
  if (q.hairS === 'straight') for (let i = 0; i < 9; i++) { const u = (i / 8 - .5) * 1.1; tube([[u * .55, .98, .34], [u * .85, .84, .70], [u * .95 + .05, .60, .86 - u * u * .3], [u + .08, .44 + .07 * noise2(i, 7), .885 - u * u * .4]], .11, .02, (t, b) => hk(i * .5 + b, t * 2)); }
  // couvre-chef
  const base = az => { const a = Math.abs(az); return lerp(.50, -.02, smooth(.5, 2.1, a)); };
  if (q.hat === 'beanie') { shell((y, az) => smooth(-.015, .02, y - base(az)), (y, az) => { const e = y - base(az); return 1.115 + .065 * smooth(.02, .05, e) * smooth(.25, .22, e) + .055 * smooth(.5, 1, y) + .012 * Math.cos(az * 44); }, (y, az) => { const e = y - base(az), rib = .72 + .28 * (.5 + .5 * Math.cos(az * 44)), k = e < .24 ? q.hatD : e > .38 && e < .46 ? q.hatD : q.hatC; return k.map(v => v * rib); });
    if (q.f) gridSurf(hi ? 12 : 6, hi ? 16 : 8, (a, b) => { const p = a * Math.PI, g = b * TAU, r = .20 + .05 * noise2(a * 22, b * 26); return [Math.sin(p) * Math.cos(g) * r, 1.36 + Math.cos(p) * r, Math.sin(p) * Math.sin(g) * r - .03]; }, (a, b) => q.hatD.map(v => v * (.75 + .3 * noise2(a * 22, b * 26))), o); }
  if (q.hat === 'helmet') { const rim = az => { const a = Math.abs(az); return a < 1.05 ? .50 : a < 1.45 ? lerp(.50, -.30, smooth(1.05, 1.45, a)) : a < 2.1 ? -.30 : lerp(-.30, -.36, (a - 2.1)); };
    shell((y, az) => smooth(-.012, .012, y - rim(az)), (y, az) => 1.19 + .035 * gs(Math.abs(Math.sin(az)) * (1 - y * .5) - .30, .09) * smooth(.4, .7, y), (y, az) => { const v = Math.abs(Math.abs(Math.sin(az) * Math.sqrt(Math.max(0, 1 - y * y))) - .28) < .045 && y > .62 && Math.abs(Math.cos(az)) * Math.sqrt(Math.max(0, 1 - y * y)) < .55; return v ? [.01, .01, .012] : y - rim(az) < .07 ? q.hatC.map(x => x * .35) : Math.abs(Math.sin(az)) * Math.sqrt(Math.max(0, 1 - y * y)) < .10 ? q.hatD : q.hatC; }); }
  if (q.hat === 'band') shell((y, az) => { const b = lerp(.42, .02, smooth(.5, 1.9, Math.abs(az))); return smooth(-.02, .01, y - b) * smooth(.31, .27, y - b); }, () => curly ? 1.135 : 1.125, (y, az) => { const b = lerp(.42, .02, smooth(.5, 1.9, Math.abs(az))), e = y - b; return Math.abs(e - .145) < .035 ? q.hatD : q.hatC.map(v => v * (.85 + .15 * Math.cos(az * 60))); });
  return o;
}
/* masque relevé sur le front : sangle + verre brillant, dessiné à part */
function goggleMesh(q, hi) {
  const o = [], k = q.hat === 'helmet' ? 1.235 : 1.20, cy = q.hat === 'band' ? .66 : .69;
  gridSurf(hi ? 12 : 5, hi ? 40 : 16, (a, b) => { const g = b * TAU, n = 3.4, cu = Math.cos(g), su = Math.sin(g), ex = Math.sign(cu) * Math.pow(Math.abs(cu), 2 / n), ey = Math.sign(su) * Math.pow(Math.abs(su), 2 / n), r = Math.min(1, a * 1.25), dep = a > .8 ? -(a - .8) / .2 * .16 : .05 * (1 - r * r), y = cy + ey * .185 * r - .03 * gs(ex * r, .2) * (ey < 0 ? -1 : 0), az = ex * r * .86, p = headAt(Math.min(.97, y), az, q, 1); return [p[0] * k, p[1] * 1.03, p[2] * k + dep + .06]; }, a => a > .74 ? [.025, .025, .03] : [1, .42, .06].map((v, i) => lerp(v, [.35, .10, .42][i], a)), o);
  gridSurf(6, hi ? 48 : 18, (a, b) => { const az = b * TAU - Math.PI, t = a * TAU, y = cy - .1 * smooth(.6, 2.6, Math.abs(az)) + Math.cos(t) * .075, p = headAt(y, az, q, 1), s = k + .012 + Math.sin(t) * .018; return [p[0] * s, p[1], p[2] * s]; }, (a, b) => [.05, .05, .06], o);
  return o;
}

/* ---------- planche : contour, spatules et dessin ---------- */
function boardMesh(b) {
  const S = 120, Q = 26, o = [], len = .82, r = makeRng(b.id.length * 31 + 7), dots = Array.from({ length: 34 }, () => [r() * 2 - 1, r() * 2 - 1, .05 + r() * .14]);
  const art = (u, t) => { const a = Math.abs(t); let m = 0; // u : travers, t : long, de -1 à 1
    if (b.art === 'flame') m = t * 1.1 + .25 + .38 * Math.sin(u * 7 + 1.2) * (.6 + .4 * Math.sin(u * 15)) < 0 ? 1 : 0;
    if (b.art === 'wave') m = Math.sin(t * 9 + Math.sin(u * 2.2) * 1.5) > .35 || Math.abs(u - .5 * Math.sin(t * 4)) < .09 ? 1 : 0;
    if (b.art === 'rays') m = Math.hypot(u * .19, (t + .2) * .82) < .11 ? 1 : Math.sin(Math.atan2(u * .19, (t + .2) * .82) * 11) > 0 ? .85 : 0;
    if (b.art === 'stars') m = dots.some(d => { const x = (u - d[0]) * .16, y = (t - d[1]) * .82, g = Math.hypot(x, y), an = Math.atan2(x, y); return g < d[2] * .22 * (.62 + .38 * Math.cos(an * 5)); }) || Math.abs(u + t * .9) < .10 ? 1 : 0;
    if (b.art === 'wood') m = .5 + .5 * Math.sin(u * 13 + noise2(t * 3 + 9, u * 2 + 5) * 9) > .62 ? .8 : .12 + .2 * noise2(u * 20 + 30, t * 3 + 9);
    if (b.art === 'check') m = a > .34 && ((Math.floor((u + 1) * 2.5) + Math.floor((t + 1) * 13)) % 2) ? 1 : 0;
    const k = b.c.map((v, i) => lerp(v, b.c2[i], m)); return Math.abs(Math.abs(t) - .33) < .075 && Math.abs(u) < .55 ? [.03, .03, .035] : k; };
  const half = t => { const a = Math.abs(t), p = b.tip === 'blunt' ? 11 : 6.5; return .158 * Math.pow(Math.max(0, 1 - Math.pow(a, p)), .5) * (.88 + .12 * t * t); };
  const at = (i, j) => { let t = i / S * 2 - 1, u = j / Q * 2 - 1; const w = half(t), a = Math.abs(t), y = a > .70 ? Math.pow((a - .70) / .30, 2) * .135 : .006 * (1 - a); let z = t * len; if (b.tip === 'swallow' && t < -.72) z += (1 - Math.abs(u)) * .15 * smooth(-.72, -1, t); return [[u * w, y, z], u, t]; };
  const push = (P, n, k) => o.push(...P, ...n, ...k, 0), TH = .024;
  for (let i = 0; i < S; i++) for (let j = 0; j < Q; j++) for (const up of [1, 0]) { const V = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]].map(([a, c]) => at(a, c)); const n = V3.n(V3.x(V3.s(at(i + 1, j)[0], at(i, j)[0]), V3.s(at(i, j + 1)[0], at(i, j)[0]))), N = Math.hypot(...V3.x(V3.s(at(i + 1, j)[0], at(i, j)[0]), V3.s(at(i, j + 1)[0], at(i, j)[0]))) < 1e-9 ? [0, 1, 0] : n[1] < 0 ? n.map(v => -v) : n; const k = art((V[0][1] + V[2][1]) / 2, (V[0][2] + V[2][2]) / 2); for (const v of V) push([v[0][0], v[0][1] + (up ? TH : 0), v[0][2]], up ? N : N.map(q => -q), up ? k : k.map((q, x) => lerp(q, b.c2[x], .25))); }
  for (let i = 0; i < S; i++) for (const j of [0, Q]) { const a = at(i, j)[0], c = at(i + 1, j)[0], s = j ? 1 : -1, A = [a[0], a[1] + TH, a[2]], C = [c[0], c[1] + TH, c[2]]; for (const p of [a, c, C, a, C, A]) push(p, [s, 0, 0], [.10, .10, .11]); }
  return o;
}

/* ---------- shader de peau ---------- */
const SKIN_VS = `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN; uniform mat4 uM; out vec3 p,n,q; void main(){ vec4 w=uM*vec4(aP,1.); p=w.xyz; q=aP; n=mat3(uM)*aN; gl_Position=uVP*w; }`;
const SKIN_FS = `in vec3 p,n,q; out vec4 o; uniform mat4 uM; uniform vec3 uSkin,uHair,uEye,uLip; uniform vec4 uF; uniform vec3 uG;
// uF : sourcils, lèvres, barbe, femme ; uG : regard x, regard y, paupières
float g1(float x,float w){return exp(-x*x/(w*w));}
void main(){ vec3 N=normalize(n),V=normalize(uCam-p); float x=abs(q.x),y=q.y,fr=smoothstep(.18,.34,q.z),pxl=length(fwidth(q.xy))*.75+.0008;
  vec3 al=uSkin*(.93+.14*n2(q.xy*9.+q.z*7.)); float gloss=.22,eyeM=0.; vec3 flush=uSkin*vec3(1.16,.74,.70);
  al=mix(al,flush,fr*(.55*g1(x-.38,.17)*g1(y+.20,.15)+.55*g1(q.x,.10)*g1(y+.30,.09))); al*=1.-fr*.09*g1(x-.27,.14)*g1(y+.105,.045)*(1.-.4*uF.w); al*=1.-.16*fr*g1(x-.285,.17)*g1(y-.10,.05);
  float stub=smoothstep(-.26,-.46,y+.12*smoothstep(.25,.62,x))*smoothstep(-1.02,-.80,y+.2)*1.; stub=max(stub,fr*g1(y+.415,.035)*step(x,.24)); float mouthGap=fr*g1(q.x,.22)*g1(y+.53,.085); float bd=uF.z*stub*(1.-smoothstep(.35,.75,mouthGap))*smoothstep(-.35,.1,q.z+.15);
  bd*=.72+.5*n2(vec2(q.x*70.,y*34.)); al=mix(al,uHair*1.25+uSkin*.04,clamp(bd*1.05,0.,.96)); gloss*=1.-bd;
  if(fr>0.){
    // sourcils
    float bx=(x-.285)/.19,by=.172+.030*(1.-bx*bx)+.012*uF.w+.010*bx; float th=(.021+.010*uF.x)*(1.-.45*smoothstep(.0,1.,bx)); float br=smoothstep(th+pxl+.010,th-pxl-.008,abs(y-by))*smoothstep(1.06,.86,abs(bx)); br*=.62+.6*n2(vec2(x*95.+y*60.,y*30.)); al=mix(al,uHair*.9+uSkin*.03,clamp(br*(.72+.2*uF.x),0.,.95)*fr);
    // oeil : amande, iris, pupille, cils
    vec2 e=vec2(x-.285,y-.002); e.y-=e.x*.13; float w=.132,u=e.x/w,k=max(0.,1.-u*u); float top=(.066+.009*uF.w)*pow(k,.62)*uG.z,bot=-.044*pow(k,.8); float in1=smoothstep(-pxl,pxl,top-e.y)*smoothstep(-pxl,pxl,e.y-bot)*step(abs(u),1.);
    vec2 ic=vec2(sign(q.x)*uG.x,.016+uG.y); float di=length(e-ic); float an=atan(e.y-ic.y,e.x-ic.x); vec3 ec=vec3(.64,.62,.60)*(1.-.28*smoothstep(.5,1.,abs(u))); ec=mix(ec,vec3(.62,.30,.25),.30*smoothstep(-.7,-1.,u));
    vec3 ir=uEye*(1.15+1.5*smoothstep(.02,.055,di)*n2(vec2(an*9.,2.))+.9*smoothstep(.04,-.04,e.y-ic.y)); ir*=1.-.75*smoothstep(.046,.061,di); ec=mix(ec,ir,smoothstep(.061+pxl,.061-pxl,di)); ec=mix(ec,vec3(.008),smoothstep(.026+pxl,.026-pxl,di)); ec*=.45+.55*smoothstep(.0,.045,top-e.y);
    al=mix(al,ec,in1*fr); eyeM=in1*fr;
    float lash=smoothstep(.011+.007*uF.w+pxl,.002,abs(e.y-top-.004))*step(abs(u),1.04)*smoothstep(1.05,.9,abs(u)); lash=max(lash,uF.w*smoothstep(.012,.0,abs(e.y-.052-(u-1.)*.07))*step(.80,u)*step(u,1.22)); al=mix(al,vec3(.012,.008,.007),lash*.92*fr*(1.-.0)); al*=1.-.30*fr*smoothstep(.010,.0,abs(e.y-top-.042))*step(abs(u),.95); al*=1.-.22*fr*smoothstep(.010,.0,abs(e.y-bot+.008))*step(abs(u),.95);
    // lèvres
    float lx=q.x/.195,m=y+.517-.036*lx*lx,lk=max(0.,1.-lx*lx); float ut=.060*uF.y*pow(lk,.75)*(1.-.26*g1(q.x,.045)),lb=-.074*uF.y*pow(lk,.62); float lip=smoothstep(-pxl-.006,pxl+.006,ut-m)*smoothstep(-pxl-.008,pxl+.008,m-lb)*step(abs(lx),1.); vec3 lc=uLip*(m>0.?.78:1.08)*(.9+.2*n2(vec2(q.x*70.,y*8.))); al=mix(al,lc,lip*fr*(.62+.30*uF.w)); gloss=mix(gloss,.6,lip*fr*.8);
    al*=1.-.78*fr*smoothstep(.010+pxl,.0,abs(m-.004*cos(q.x*22.)))*smoothstep(1.08,.92,abs(lx)); al*=1.-.85*fr*smoothstep(1.,.45,length((vec2(x,y)-vec2(.060,-.357))/vec2(.036,.017)));
  }
  if(eyeM>.01){ float s=q.x<0.?-1.:1.; vec3 en=normalize(vec3((q.x-s*.285)*3.2,y*3.2,1.)); N=normalize(mix(N,normalize(mat3(uM)*en),eyeM)); gloss=mix(gloss,1.,eyeM); }
  float nl=dot(N,uSun),s=shadow(p,normalize(n)); vec3 wr=mix(vec3(.34,.16,.10),vec3(.1),eyeM); vec3 df=max((vec3(nl)+wr)/(1.+wr),0.)*mix(vec3(s),vec3(1.),vec3(.16,.05,.03));
  vec3 c=al*(uSunC*df*.92+uAmb*(.66+.34*N.y)+lamps(p,N)+uNight*vec3(.34,.38,.52)*max(dot(N,V),0.)+uSunC*.10*vec3(.9,.95,1.)*max(-N.y,0.));
  vec3 H=normalize(uSun+V); float f=pow(1.-max(dot(N,V),0.),4.); c+=uSunC*s*step(0.,nl)*gloss*(pow(max(dot(N,H),0.),mix(22.,140.,eyeM))*mix(.17,1.6,eyeM)); c+=(uAmb*.40+uSunC*.06)*f*(.25+gloss*.4); if(eyeM>.01){ vec3 R=reflect(-V,N); c+=eyeM*(uAmb*.5+.25*uSunC)*smoothstep(.35,.85,R.y)*.22; }
  o=vec4(fog(c,p),1.); }`;
