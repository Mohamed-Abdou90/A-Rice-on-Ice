/* ============================================================
   sim.js : glisse, sauts, figures, rivaux, course en deux descentes
   Pas fixe de 1/120 s.  Droite à l'écran = -x.
   ============================================================ */
const GRAV = 21;
// niveau des cinq rivaux ; les personnages sont ceux que le joueur n'a pas choisis
const SLOTS = [{ lane: -.5, k: 1.0, trick: .8 }, { lane: .45, k: .992, trick: .5 }, { lane: .1, k: .984, trick: .9 }, { lane: -.2, k: .972, trick: .4 }, { lane: .7, k: .96, trick: .6 }];
const W = { T: null, riders: [], me: null, t: 0, state: 'menu', run: 0, clock: 0, count: 0, grooves: [], parts: [], board: BOARDS[0], slideZ: -999, sliding: false,
  shake: 0, stats: null, onHint: {}, finishN: 0 };
const Ev = { trick() {}, land() {}, crash() {}, gem() {}, jump() {}, hint() {}, go() {}, tick() {}, done() {}, slide() {}, grind() {}, hitRival() {}, pad() {}, punch() {}, mud() {} };

function newRider(o) {
  return { name: '', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, v: 0, yaw: 0, ground: true, airT: 0, spin: 0, flip: 0, sv: 0, fv: 0, lean: 0, crouch: 0, hold: 0, coyote: 9, grab: 0, grabK: 0, grabOn: 0,
    stance: 1, grind: null, grindT: 0, crash: 0, safe: 0, push: 0, meter: 0, over: 0, boost: false, chain: [], chainT: 0, score: 0, time: 0, done: 0, start: 0, trail: null, onGroove: 0, grooveT: 0, groundT: 0, gems: 0,
    stuck: 0, punch: 0, punchS: 1, hitCd: 0, in: { l: 0, r: 0, u: 0, d: 0, jump: 0, boost: 0, grab: 0, hit: 0 }, up: [0, 1, 0], ph: Math.random() * 9, ai: null, sp: 1, tu: 1, ro: 1, en: 1, ...o };
}

/* ---------- mise en place ---------- */
function startEvent(course, board, pi = 0, name = '', crew = null) {
  W.T = trackOf(course); W.board = board; W.grooves = []; W.online = !!crew;
  const me = newRider({ name, me: 1, who: PEOPLE[pi], bd: board, c: board.c, sp: board.sp, tu: board.tu, ro: board.ro, en: board.en }), bi = BOARDS.indexOf(board);
  if (crew) W.riders = [me, ...crew.map(p => { const b = BOARDS[p.bi] || BOARDS[0]; return newRider({ name: p.name, who: PEOPLE[p.pi] || PEOPLE[0], bd: b, c: b.c, net: 1, id: p.id, buf: [] }); })], me.id = crew.me;
  else W.riders = [me, ...PEOPLE.filter((p, i) => i !== pi).map((p, i) => { const b = BOARDS[(bi + 1 + i) % BOARDS.length]; return newRider({ ...SLOTS[i], name: p.name, who: p, bd: b, c: b.c, ai: { lane: SLOTS[i].lane, tx: 0, think: 0, want: null, spinDir: 0 } }); })]; W.me = me;
  W.stats = { score: 0, gems: 0, best: 0, bestName: '', groove: 0, crashes: 0, r1: 0 };
  startRun(0);
}
function startRun(n) {
  const T = W.T; W.run = n; W.t = 0; W.clock = 0; W.count = 3.6; W.state = 'count'; W.parts.length = 0; W.slideZ = -200; W.sliding = false; W.finishN = 0; W.shake = 0;
  T.gems.forEach(g => g.got = 0);
  // 2e descente : départ en poursuite selon les écarts de la première
  const best = Math.min(...W.riders.map(r => r.time || 0)), order = n ? [...W.riders].sort((a, b) => a.time - b.time || a.id - b.id) : W.online ? [...W.riders].sort((a, b) => a.id - b.id) : [W.riders[3], W.riders[1], W.riders[5], W.riders[0], W.riders[2], W.riders[4]];
  W.riders.forEach(r => {
    const i = order.indexOf(r), keep = { score: r.score, gems: r.gems }, gap = n ? Math.min(4, (r.time - best) * .6) : 0;
    const x = T.mid(12) + (i - (W.riders.length - 1) / 2) * 3.1; r.t1 = n ? r.time : 0;
    Object.assign(r, newRider({}), { name: r.name, me: r.me, net: r.net, id: r.id, buf: r.net ? [] : null, who: r.who, bd: r.bd, c: r.c, k: r.k, trick: r.trick, lane: r.lane, ai: r.ai, sp: r.sp, tu: r.tu, ro: r.ro, en: r.en, meter: r.me ? Math.max(25, n ? r.meter : 0) : 30, ...keep,
      x, z: 12, y: T.floor(x, 12), start: gap, trail: new Float32Array(T.N).fill(NaN) });
    r.yaw = T.dir(14);
  });
}
// après la 1re descente : les traces du joueur et du meilleur rival deviennent de la glace
function freezeGrooves() {
  const best = W.riders.filter(r => r !== W.me && r.trail).sort((a, b) => (a.time || 1e9) - (b.time || 1e9))[0] || W.me;
  const fill = t => { let l = -1; for (let i = 0; i < t.length; i++) if (!isNaN(t[i])) { if (l >= 0 && i - l > 1 && i - l < 6) for (let k = l + 1; k < i; k++) t[k] = lerp(t[l], t[i], (k - l) / (i - l)); l = i; } return t; };
  W.grooves = [{ x: fill(W.me.trail), me: 1, c: W.me.c }, { x: fill(best.trail), me: 0, c: best.c, name: best.name }];
}

/* ---------- figures ---------- */
const GRABS = ['indy', 'nose', 'tail', 'method', 'mute'];
function readTrick(r) {
  const out = [], sp = Math.round(Math.abs(r.spin) / Math.PI) * 180, fl = Math.round(Math.abs(r.flip) / TAU);
  if (fl) out.push({ k: r.flip > 0 ? 'front' : 'back', n: fl, p: 900 * fl * (1 + (fl - 1) * .35) });
  if (sp) out.push({ k: 'spin', n: sp, p: sp * 1.55 * (1 + sp / 1440) });
  if (r.grab > .22) out.push({ k: GRABS[r.grabK], n: 0, p: 260 + Math.min(r.grab, 2.5) * 520 });
  return out;
}
function bank(r, list, q) {            // q : qualité de réception
  for (const t of list) r.chain.push({ ...t, p: t.p * q });
  r.chainT = 2.1;
}
function cashIn(r) {
  if (!r.chain.length) return;
  const kinds = new Set(r.chain.map(t => t.k)).size, mult = 1 + (r.chain.length - 1) * .25 + (kinds - 1) * .25, pts = Math.round(r.chain.reduce((s, t) => s + t.p, 0) * mult * (r.over > 0 ? 2 : 1) / 10) * 10;
  r.score += pts; if (r.me) { Ev.trick(r.chain, pts, mult, true); if (pts > W.stats.best) W.stats.best = pts; } r.chain = [];
}
function crash(r, why) {
  if (r.crash > 0 || r.safe > 0) return;
  r.crash = 1.35; r.safe = 2.4; r.grind = null; r.chain = []; r.chainT = 0; r.meter *= .7; r.over = 0; r.sv = r.fv = 0; r.grab = 0; r.v *= .35; r.vx *= .35; r.vz *= .35;
  puff(r, 34, 5); if (r.me) { W.stats.crashes++; W.shake = 1; Ev.crash(why); }
}
/* ---------- coup de poing ou d'épaule sur le rider d'à côté ---------- */
const reach = (r, o) => o !== r && !o.done && o.crash <= 0 && Math.abs(o.z - r.z) < 2.6 && Math.abs(o.x - r.x) < 2.3 && Math.abs(o.y - r.y) < 1.8;
function punch(r) {
  r.hitCd = 1.1; r.punch = .32; const o = W.riders.filter(o => reach(r, o)).sort((a, b) => Math.hypot(a.x - r.x, a.z - r.z) - Math.hypot(b.x - r.x, b.z - r.z))[0];
  if (!o) { r.punchS = -r.punchS; return; }
  r.punchS = Math.sign((o.x - r.x) * Math.cos(r.yaw) - (o.z - r.z) * Math.sin(r.yaw)) || 1; r.meter = Math.min(100, r.meter + 8);
  if (o.net) { if (r.me) Ev.punch(o); return; }
  if (o.safe > 0) return; W.hitBy = r.name; crash(o, 'hit'); o.x += Math.sign(o.x - r.x || 1) * .8; if (r.me) { r.score += 300; Ev.hitRival(o.name); }
}
// tombé dans une crevasse : chute, puis on repart de l'autre bord
function pitFall(r, q) { r.safe = 0; crash(r, 'pit'); const T = W.T; r.z = q.z1 + 4; r.x = T.mid(r.z); r.y = T.floor(r.x, r.z); r.vy = 0; r.v = 13; r.yaw = T.dir(r.z); r.ground = true; r.airT = 0; r.grind = null; r.spin = r.flip = 0; if (r.trail) r.trail.fill(NaN, Math.max(0, q.z0 - 2 | 0), (q.z1 + 5) | 0); }
function puff(r, n, v) {
  if (Math.abs(r.z - W.me.z) > 70) return;
  for (let i = 0; i < n && W.parts.length < 900; i++) { const a = Math.random() * TAU, s = v * (.3 + Math.random());
    W.parts.push({ x: r.x, y: r.y + .2, z: r.z, vx: Math.cos(a) * s + r.vx * .45, vy: Math.random() * v * .9 + r.vy * .2, vz: Math.sin(a) * s + r.vz * .45, l: .5 + Math.random() * .6, m: 1.1, s: .12 + Math.random() * .4 }); }
}

/* ---------- physique d'un rider ---------- */
function ride(r, dt) {
  const T = W.T, I = r.in, fl = T.floor;
  r.ph += dt; r.safe -= dt; r.coyote += dt; r.onGroove = 0; r.hitCd -= dt; if (r.punch > 0) r.punch -= dt;
  if (I.hit && r.hitCd <= 0 && r.crash <= 0) punch(r);
  if (r.over > 0) r.over -= dt;
  const steer = I.l - I.r;                                        // +1 = gauche écran = +x

  if (r.crash > 0) {                                              // chute : on glisse puis on repart
    r.crash -= dt; r.v = Math.max(5, r.v * (1 - dt * .8)); r.yaw += (T.dir(r.z + 6) + clamp((T.mid(r.z + 14) - r.x) * .03, -.4, .4) - r.yaw) * dt * 3;
    if (r.crash <= 0) { r.spin = r.flip = 0; r.v = Math.max(r.v, 12); }
  }
  // saut : accroupi puis détente
  if (I.jump && r.crash <= 0) r.hold = Math.min(r.hold + dt, .55);
  else if (r.hold > 0) {
    const can = r.ground || r.grind || r.coyote < .16;
    if (can && r.crash <= 0) {
      const p = 4.6 + r.hold / .55 * 4.4; if (!r.ground && !r.grind) r.vy = Math.max(r.vy, 0) * .4 + Math.max(r.vy, 0) * .6 + p; else r.vy += p;
      if (r.grind) endGrind(r); if (r.ground) takeoff(r); r.y += .06; r.coyote = 9; if (r.me) Ev.jump(r.hold);
    }
    r.hold = 0;
  }
  r.crouch += ((r.hold > 0 ? 1 : I.u && r.ground ? .7 : 0) - r.crouch) * Math.min(1, dt * 12);

  // énergie
  r.boost = !!(I.boost && r.crash <= 0 && (r.meter > 0 || r.over > 0));
  if (r.boost && r.over <= 0) r.meter = Math.max(0, r.meter - 27 * dt);

  if (r.grind) {
    const q = r.grind; r.grindT += dt; r.v = Math.min(r.v + 2.2 * dt, 46) + (r.boost ? 8 * dt : 0); r.z += Math.cos(r.yaw) * r.v * dt;
    r.yaw = T.dir(r.z); const nx = T.mid(r.z) + q.u, ny = T.ground(nx, r.z) + q.h; r.vy = (ny - r.y) / dt; r.x = nx; r.y = ny; r.vx = Math.sin(r.yaw) * r.v; r.vz = Math.cos(r.yaw) * r.v;
    r.spin += steer * 5 * dt; r.meter = Math.min(100, r.meter + 15 * r.en * dt);
    if (r.me || Math.random() < .3) if (W.parts.length < 900) W.parts.push({ x: r.x, y: r.y, z: r.z, vx: (Math.random() - .5) * 5, vy: 2 + Math.random() * 3, vz: r.vz * .5, l: .35, m: .35, s: .07, hot: 1 });
    if (r.z > q.z1) { endGrind(r); r.vy = Math.max(r.vy, -2) + 3.2; r.y += .1; }
    return contact(r, dt);
  }

  const c0 = fl(r.x, r.z), e = Math.abs(r.x - T.mid(r.z)) - T.half(r.z);
  if (r.ground) {
    const sx = Math.sin(r.yaw), cz = Math.cos(r.yaw);
    const s = (T.ground(r.x + sx * 1.6, r.z + cz * 1.6) - T.ground(r.x - sx * .8, r.z - cz * .8)) / 2.4;
    const lat = (T.ground(r.x + cz * 1.1, r.z - sx * 1.1) - T.ground(r.x - cz * 1.1, r.z + sx * 1.1)) / 2.2;
    let kd = I.u ? .0050 : .0060; if (e > 1.5) kd *= 1.7; if (I.d) kd += .016;
    // trace glacée de la première descente
    for (const g of W.grooves) { const q = g.x[r.z | 0]; if (Math.abs(q - r.x) < 1.35) { r.onGroove = g.me ? 1 : 2; kd *= .76; r.meter = Math.min(100, r.meter + 3 * r.en * dt); break; } }
    if (r.me) { r.groundT += dt; if (r.onGroove) r.grooveT += dt; }
    let a = -s * 18.5 * r.sp - kd * r.v * r.v / (r.sp * r.sp) - Math.abs(r.lean) * r.v * .035 + (r.v < 9 ? 5 : 0);
    if (r.boost) a += 6.6;
    // boue : la planche s'enfonce et freine
    const mud = T.mud.length && T.mudAt(r.x, r.z); r.onMud = !!mud;
    if (mud) { a -= 4 + r.v * .32; if (r.me && !r.wasMud) Ev.mud(); if (Math.random() < .7 && W.parts.length < 900 && Math.abs(r.z - W.me.z) < 60) W.parts.push({ x: r.x - sx * .5, y: r.y + .1, z: r.z - cz * .5, vx: r.vx * .35 + (Math.random() - .5) * 5, vy: 1.5 + Math.random() * 3.5, vz: r.vz * .35 + (Math.random() - .5) * 3, l: .5, m: .5, s: .07 + Math.random() * .12, hot: 4 }); }
    r.wasMud = !!mud;
    // porte de vitesse : même effet pour le joueur et les rivaux
    if (r.push < 1.2 && r.crash <= 0) for (const q of T.pads) if (r.z > q.z && r.z < q.z + q.l && Math.abs(r.x - T.mid(r.z) - q.u) < q.w / 2 + .35) { if (r.push <= 0) { r.v += 4; if (r.me) Ev.pad(); } r.push = 1.7; break; }
    if (r.push > 0) { r.push -= dt; a += 10.5; if (Math.random() < .5 && W.parts.length < 900 && Math.abs(r.z - W.me.z) < 60) W.parts.push({ x: r.x - sx * .7, y: r.y + .1, z: r.z - cz * .7, vx: r.vx * .4 + (Math.random() - .5) * 3, vy: 1 + Math.random() * 2, vz: r.vz * .4, l: .35, m: .35, s: .06 + Math.random() * .06, hot: 2 }); }
    r.v = Math.max(0, r.v + a * dt); if (r.done) r.v *= 1 - dt * .9;
    const rate = lerp(1.75, 1.12, clamp(r.v / 40, 0, 1)) * r.tu * (I.d ? 1.35 : 1) * (I.u ? .82 : 1);
    r.lean += ((r.crash > 0 ? 0 : steer) - r.lean) * Math.min(1, dt * 7.5);
    r.yaw += r.lean * rate * dt - lat * 8 / Math.max(r.v, 9) * dt;
    if (Math.abs(steer) < .1) r.yaw += clamp(T.dir(r.z + r.v * .35) - r.yaw, -.5, .5) * .9 * dt;       // aide légère : on suit la pente
    const td = T.dir(r.z); r.yaw = clamp(r.yaw, td - 1.15, td + 1.15);
    if (e > 24) r.yaw += clamp(Math.sign(T.mid(r.z) - r.x) * .9 - r.yaw, -1, 1) * dt * 3;
    r.vx = Math.sin(r.yaw) * r.v; r.vz = Math.cos(r.yaw) * r.v; r.spin += (Math.round(r.spin / Math.PI) * Math.PI - r.spin) * Math.min(1, dt * 10); r.flip *= 1 - Math.min(1, dt * 12);
    // gerbe de neige
    if (r.v > 9 && W.parts.length < 900 && Math.abs(r.z - W.me.z) < 60 && Math.random() < (Math.abs(r.lean) * 1.5 + (I.d ? 1 : 0) + .14) * (r.me ? 1 : .4)) {
      const k = r.lean * -1; W.parts.push({ x: r.x - sx * .6, y: r.y + .08, z: r.z - cz * .6, vx: r.vx * .62 + cz * k * 6.5 + (Math.random() - .5) * 2, vy: 1.4 + Math.random() * 2.8 * (.4 + Math.abs(r.lean)), vz: r.vz * .62 - sx * k * 6.5 + (Math.random() - .5) * 2, l: .35 + Math.random() * .4, m: .75, s: .07 + Math.random() * .2 });
    }
    const zi = r.z | 0; if (r.trail && zi >= 0 && zi < T.N && !r.onMud) r.trail[zi] = r.x;
  } else {
    r.airT += dt; const x = r.airT > .12 && r.crash <= 0;
    // rotations
    const ss = x ? steer : 0, ff = x ? I.u - I.d : 0;
    r.sv += ss * 21 * r.ro * dt; r.fv += ff * 18 * r.ro * dt; r.sv = clamp(r.sv, -7.4 * r.ro, 7.4 * r.ro); r.fv = clamp(r.fv, -6.2 * r.ro, 6.2 * r.ro);
    const gap = r.y - c0, rel = r.vy + T.c.slope * r.vz, tl = (rel + Math.sqrt(Math.max(0, rel * rel + 2 * GRAV * Math.max(0, gap)))) / GRAV;   // temps avant réception
    if (!ss) { const tg = Math.round((r.spin + r.sv * Math.min(.22, tl)) / Math.PI) * Math.PI; r.sv += ((tg - r.spin) * 9 - r.sv) * Math.min(1, dt * 7); }
    if (!ff) { const tg = Math.round((r.flip + r.fv * Math.min(.3, tl)) / TAU) * TAU; r.fv += ((tg - r.flip) * 8 - r.fv) * Math.min(1, dt * 7); }
    r.spin += r.sv * dt; r.flip += r.fv * dt; r.lean *= 1 - dt * 4;
    if (I.grab && x) { if (!r.grabOn) { r.grabK = r.grab > .2 ? r.grabK : I.u ? 1 : I.d ? 2 : I.l ? 3 : I.r ? 4 : 0; r.grabOn = 1; } r.grab += dt; } else r.grabOn = 0;
    r.vx += steer * 3.2 * dt; if (r.boost) { r.vx += Math.sin(r.yaw) * 5 * dt; r.vz += Math.cos(r.yaw) * 5 * dt; }
    if (r.me && r.airT > .5) Ev.trick(readTrick(r), 0, 0, false);
  }
  r.x += r.vx * dt; r.z += r.vz * dt;
  if (T.pits.length) { const q = T.inPit(r.z, r.ground ? -.9 : 1.2); if (q && (r.y < T.base(r.z) - 2.5 || (!r.ground && r.y < T.ground(r.x, r.z) - 1))) return pitFall(r, q); }
  const f = fl(r.x, r.z), was = r.y;
  r.vy -= GRAV * (r.ground ? 1.9 : 1) * dt; r.y += r.vy * dt;
  if (r.ground) {
    if (r.y <= f) { // au contact : la vitesse verticale suit la pente
      const g = (f - was) / dt; r.y = f; if (g > 26) { const back = T.rampH(r.x, r.z) > .8; if (back) { r.y = f; } } r.vy = clamp(g, -40, 17);
    } else if (r.y - f > .34) { takeoff(r); r.coyote = 0; }
  } else {
    // accrocher une barre
    if (r.vy < 4 && r.crash <= 0) for (const q of T.rails) if (r.z > q.z - 1 && r.z < q.z1 - 4) {
      const X = T.mid(r.z) + q.u, Y = T.ground(X, r.z) + q.h; if (Math.abs(r.x - X) < 1.5 && r.y < Y + .45 && r.y > Y - .9) { land(r, true); r.grind = q; r.grindT = 0; r.v = Math.hypot(r.vx, r.vz); if (r.me) Ev.grind(true); return; }
    }
    if (r.y <= f) { r.y = f; const q = T.pits.length && T.inPit(r.z, -.9); if (q && r.y < T.base(r.z) - 2.5) return pitFall(r, q); land(r, false); }
  }
  contact(r, dt);
}
function takeoff(r) { r.ground = false; r.airT = 0; r.spin = r.stance < 0 ? 0 : 0; r.flip = 0; r.sv = r.fv = 0; r.grab = 0; r.grabOn = 0; }
function endGrind(r) {
  if (r.grindT > .25) bank(r, [{ k: 'grind', n: 0, p: 220 + r.grindT * 900 }], 1);
  r.grind = null; r.ground = false; r.airT = 0; r.spin = Math.round(r.spin / Math.PI) * Math.PI; r.stance = 1; r.sv = r.fv = 0; r.spin = 0; r.flip = 0; r.grab = 0; if (r.me) Ev.grind(false);
}
function land(r, rail) {
  const T = W.T, se = Math.abs(r.spin - Math.round(r.spin / Math.PI) * Math.PI), fe = Math.abs(r.flip - Math.round(r.flip / TAU) * TAU), air = r.airT;
  const s = (T.ground(r.x, r.z + 2) - T.ground(r.x, r.z)) / 2, hit = Math.max(0, s * r.vz - r.vy);
  r.ground = true; r.vy = s * r.vz; r.v = Math.hypot(r.vx, r.vz) * (1 - clamp((hit - 11) * .008, 0, .12)); r.yaw = Math.atan2(r.vx, Math.max(r.vz, .1));
  if (air < .3 && !r.flip) { r.airT = 0; return; }
  if (r.crash > 0) { puff(r, 14, 4); return; }
  if (fe > 1.0 || se > 1.2) return crash(r, 'land');
  const list = readTrick(r), perfect = fe < .22 && se < .25, sketchy = fe > .55 || se > .7, q = sketchy ? .5 : perfect ? 1.2 : 1;
  if (list.length) {
    const pts = list.reduce((a, t) => a + t.p, 0) * q; bank(r, list, q); r.meter = Math.min(100, r.meter + pts * .014 * r.en);
    if (r.meter >= 100 && r.over <= 0) { r.over = 8; if (r.me) Ev.hint('over'); }
  }
  if (sketchy) r.v *= .84; else if (list.length) r.v += perfect ? 3 : 1.2;
  if (!rail) { puff(r, Math.min(30, 6 + hit * 1.6) | 0, 3 + hit * .12); if (r.me) W.shake = Math.max(W.shake, clamp((hit - 5) * .05, 0, .6)); }
  if (r.me) Ev.land(sketchy ? 'sketchy' : perfect && list.length ? 'perfect' : 'ok', hit, air);
  r.airT = 0; r.grab = 0; r.sv = r.fv = 0; r.flip = 0;
}

/* ---------- obstacles, cristaux, rivaux ---------- */
function contact(r, dt) {
  const T = W.T;
  if (r.crash <= 0 && r.safe <= 0) for (let b = (r.z / 10 | 0) - 1; b <= (r.z / 10 | 0) + 1; b++) for (const o of T.bins[b] || []) {
    const dx = r.x - o.x, dz = r.z - o.z, d = Math.hypot(dx, dz); if (d > o.r + .42 || r.y > T.ground(o.x, o.z) + o.h) continue;
    const front = (-dx * r.vx - dz * r.vz) / (d * Math.max(r.v, 1) || 1);
    if (front > .72 && r.v > 10) { r.x += (dx || .5) * .6; crash(r, 'tree'); } else { r.x = o.x + dx / (d || 1) * (o.r + .5); r.yaw += Math.sign(dx) * .16; r.v *= .9; if (r.me) W.shake = Math.max(W.shake, .35); }
    break;
  }
  if (r.me && r.crash <= 0) for (const g of T.gems) if (!g.got && Math.abs(g.z - r.z) < 1.9 && Math.abs(g.x - r.x) < 1.8 && Math.abs(g.y - r.y - .7) < 2.2) { g.got = 1; r.gems++; W.stats.gems++; r.meter = Math.min(100, r.meter + 4 * r.en); r.score += 50; Ev.gem(); if (r.meter >= 100 && r.over <= 0) { r.over = 8; Ev.hint('over'); } }
  if (r.chainT > 0 && r.ground && !r.grind && (r.chainT -= dt) <= 0) cashIn(r);
  if (!r.done && r.z > T.len) { r.done = ++W.finishN; r.time = W.clock - 0; cashIn(r); if (r.me) W.endT = 0; }
  // coincé : on remet sur la piste
  r.stuck = r.v < 3.5 && !r.done && W.state === 'race' && W.clock > r.start + 3 ? r.stuck + dt : 0;
  if (r.stuck > 1.6) rescue(r);
}
function rescue(r) { const T = W.T; r.x = T.mid(r.z) + (Math.random() - .5) * 4; r.y = T.floor(r.x, r.z) + .05; r.yaw = T.dir(r.z); r.v = 11; r.vy = 0; r.ground = true; r.grind = null; r.crash = 0; r.safe = 2; r.stuck = 0; r.spin = r.flip = 0; r.chain = []; }

function think(r, dt) {                // pilotage des rivaux, avec les mêmes commandes que le joueur
  const T = W.T, A = r.ai, I = r.in, me = W.me; A.think -= dt;
  if (A.think < 0) {
    A.think = .25 + Math.random() * .2; const look = r.z + r.v * .95; let u = A.lane * T.half(look) * .72 + Math.sin(r.z * .011 + r.ph * .02 + A.lane * 9) * 2.5; A.ramp = 0;
    const q = T.ramps.find(k => k.z > r.z - 4 && k.z < r.z + 62); if (q && (r.trick > .55 || Math.abs(q.u - (r.x - T.mid(r.z))) < 6)) { u = clamp(u, q.u - q.w * .3, q.u + q.w * .3); A.ramp = q; }
    if (!q) for (const g of W.grooves) { const gx = g.x[Math.min(T.N - 1, look | 0)]; if (!isNaN(gx) && r.trick < .85 && (g.me ? r.trick > .55 : 1)) { u = gx - T.mid(look) + A.lane * .7; break; } }
    if (!q) { const cu = r.x - T.mid(r.z), pd = T.pads.find(k => k.z > r.z + 6 && k.z < r.z + 75 && Math.abs(k.u - cu) < 10); if (pd) u = pd.u; }
    for (const m of T.mud) if (m.z + m.l > r.z && m.z < look + 12 && m.w < T.half(m.z) * 1.6) { const d = m.u - u; if (Math.abs(d) < m.w / 2 + 1.5) u = m.u + (d > 0 ? -1 : 1) * (m.w / 2 + 2.2); }
    A.pit = T.pits.find(p => p.z0 > r.z - 1 && p.z0 < r.z + 40); if (A.pit) u *= .4;
    for (let b = (r.z / 10 | 0); b <= (look / 10 | 0) + 1; b++) for (const o of T.bins[b] || []) { const ou = o.x - T.mid(o.z), d = ou - u; if (Math.abs(d) < o.r + 2.2 && o.z > r.z) u = ou + (d > 0 ? -1 : 1) * (o.r + 2.6); }
    A.u = clamp(u, -T.half(look) + 1, T.half(look) - 1);
  }
  const L = 6 + r.v * .6, want = Math.atan2(T.mid(r.z + L) + (A.u || 0) - r.x, L), d = clamp((want - r.yaw) * 4.5, -1, 1);
  if (r.ground || r.grind) { I.l = Math.max(0, d); I.r = Math.max(0, -d); I.u = 1; I.d = 0; I.grab = 0; const q = A.ramp; I.jump = q && r.z > q.z + q.l * .25 && r.z < q.z + q.l * .86 && Math.abs(r.x - T.mid(r.z) - q.u) < q.w / 2 ? 1 : 0; A.plan = 0;
    const p = A.pit; if (p && r.z > p.z0 - Math.max(9, r.v * .55) && r.z < p.z0 - .5) I.jump = 1; }
  else {
    if (!A.plan && r.airT > .1) { A.plan = 1; const k = Math.random(); A.go = k < r.trick ? (k < r.trick * .45 ? 's' : k < r.trick * .7 ? 'f' : 'g') : ''; A.sd = Math.random() < .5 ? 1 : -1; }
    const gap = r.y - T.floor(r.x, r.z), on = r.airT < .75 && gap > 1.2 && !T.inPit(r.z, 14); I.l = on && A.go === 's' && A.sd > 0 ? 1 : 0; I.r = on && A.go === 's' && A.sd < 0 ? 1 : 0; I.u = 0; I.d = on && A.go === 'f' && r.vy > 1 ? 1 : 0; I.grab = gap > 1.5 && A.go ? 1 : 0; I.jump = 0;
  }
  // niveau du rival + élastique modéré autour du joueur
  const gap = r.z - me.z, skill = T.c.skill; r.sp = r.k * skill * (me.done ? 1 : 1 - clamp(gap / 120, -1, .9) * .07);
  I.hit = W.riders.some(o => o !== r && reach(r, o) && !o.done) && Math.random() < dt * 1.6 * (.4 + r.trick) ? 1 : 0;
  I.boost = r.meter > 35 && r.ground && gap < 35 && Math.sin(r.ph * .7) > .2 ? 1 : 0; if (r.meter < 100) r.meter += 4.5 * dt;
}

function step(dt) {
  W.t += dt; const T = W.T, me = W.me;
  if (W.state === 'count') {
    const was = Math.ceil(W.count); W.count -= dt; const c = Math.ceil(W.count);
    if (c !== was && c >= 1 && c <= 3) Ev.tick(c);
    for (const r of W.riders) { if (r.net && typeof Net !== 'undefined') Net.apply(r); r.ph += dt; r.crouch += ((r.in.jump || r.ai ? .7 : .25) - r.crouch) * dt * 5; }
    if (W.count <= 0) { W.state = 'race'; Ev.go(); } return parts(dt);
  }
  if (W.state !== 'race') return parts(dt);
  W.clock += dt;
  for (const r of W.riders) {
    if (r.net) { if (typeof Net !== 'undefined') Net.apply(r); continue; }
    if (W.clock < r.start) { r.crouch = .6; r.ph += dt; continue; }
    if (!r.pushed) { r.pushed = 1; r.v = 8; }
    if (r.me && W.demo) { const s = r.sp; r.ai = W.demo; r.k = 1; r.trick = .95; think(r, dt); r.ai = null; r.sp = s; }
    if (r.ai) think(r, dt); else if (r.done) Object.assign(r.in, { l: clamp((T.mid(r.z + 12) - r.x) * .12, 0, 1), r: clamp((r.x - T.mid(r.z + 12)) * .12, 0, 1), u: 0, d: 1, jump: 0, boost: 0, grab: 0, hit: 0 });
    ride(r, dt);
  }
  // contacts entre riders : le plus rapide, sous énergie, bouscule l'autre
  for (let i = 0; i < W.riders.length; i++) for (let j = i + 1; j < W.riders.length; j++) {
    const a = W.riders[i], b = W.riders[j]; if (a.net || b.net) continue; const dx = a.x - b.x, dz = a.z - b.z; if (Math.abs(dz) > 1.6 || Math.abs(dx) > 1.15 || Math.abs(a.y - b.y) > 1.5 || W.clock < 1.5) continue;
    const s = Math.sign(dx) || 1, p = (1.15 - Math.abs(dx)) * .5; a.x += s * p * .3; b.x -= s * p * .3;
    const me1 = a.me ? a : null; if (me1 && me1.boost && b.crash <= 0 && b.safe <= 0 && me1.v > b.v + 1.5) { crash(b, 'hit'); me1.meter = Math.min(100, me1.meter + 18); me1.score += 500; Ev.hitRival(b.name); }
  }
  // avalanche pendant la deuxième descente des montagnes instables
  if (T.c.slide && W.run === 1 && !me.done) {
    if (!W.sliding && me.z > T.len * .34) { W.sliding = true; W.slideZ = me.z - 130; Ev.slide(); }
    if (W.sliding) {
      const d = me.z - W.slideZ; W.slideZ += lerp(28.5, 43, smooth(40, 170, d)) * dt; W.shake = Math.max(W.shake, smooth(70, 5, d) * .35);
      if (d < 1 && me.safe <= 0) { crash(me, 'slide'); W.slideZ -= 75; }
    }
  }
  parts(dt);
  if (!W.online && me.done && (W.endT += dt) > 2.4) {
    // temps des rivaux encore en piste : estimé d'après leur vitesse moyenne
    for (const r of W.riders.filter(r => !r.done).sort((a, b) => b.z - a.z)) { r.time = W.clock + (T.len - r.z) / 31; r.done = ++W.finishN; }
    W.stats.groove = me.groundT ? me.grooveT / me.groundT : 0; W.stats.score = me.score; W.state = 'done'; if (W.run === 0) { W.stats.r1 = me.time; freezeGrooves(); } Ev.done(W.run);
  }
}
// fin d'une descente en ligne : le serveur donne les temps de chacun
function endOnline(times) {
  const me = W.me, T = W.T, late = Math.max(W.clock, ...W.riders.map(r => r.time || 0)) + 5;
  for (const r of W.riders) { const t = times[r.id]; r.time = t != null ? t : r.done ? r.time : late + (T.len - r.z) / 31; }
  [...W.riders].sort((a, b) => a.time - b.time).forEach((r, i) => { r.done = i + 1; });
  W.stats.groove = me.groundT ? me.grooveT / me.groundT : 0; W.stats.score = me.score; W.state = 'done'; if (W.run === 0) { W.stats.r1 = me.time; freezeGrooves(); }
}
function parts(dt) {
  W.shake *= 1 - dt * 4;
  for (const p of W.parts) { p.l -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 9 * dt; p.vx *= 1 - dt * 1.6; p.vz *= 1 - dt * 1.6; }
  if (W.parts.length) W.parts = W.parts.filter(p => p.l > 0);
}
const place = () => { const me = W.me; return me.done || 1 + W.riders.filter(r => r !== me && (r.done || r.z > me.z)).length; };
