/* ============================================================
   net.js : jeu en ligne de 2 à 6 joueurs avec un code de salle.
   Le serveur relaie les positions ; chaque appareil simule son rider.
   ============================================================ */
const Net = {
  ws: null, id: 0, code: '', room: null, on: {}, off: 0, rtt: 1e9, sentT: 0, pingT: 0,
  ALPHA: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  ready: () => !!(CONFIG.server && typeof WebSocket !== 'undefined'),
  newCode() { let s = ''; const r = new Uint32Array(5); crypto.getRandomValues(r); for (const v of r) s += Net.ALPHA[v % Net.ALPHA.length]; return s; },
  now: () => Date.now() + Net.off,
  // ouvre la connexion ; rejette avec 'down', 'nocode', 'full', 'started' ou 'busy'
  connect(code, create) {
    Net.close(true);
    return new Promise((ok, no) => {
      let ws, done = false; const fail = e => { if (done) return; done = true; clearTimeout(t); try { ws && ws.close(); } catch (x) { /* déjà fermé */ } no(e); };
      const t = setTimeout(() => fail('down'), 8000);
      try { ws = new WebSocket(`${CONFIG.server.replace(/\/$/, '')}/?code=${code}${create ? '&create=1' : ''}`); } catch (e) { return fail('down'); }
      Net.ws = ws; Net.code = code; Net.rtt = 1e9;
      ws.onmessage = e => {
        let m; try { m = JSON.parse(e.data); } catch (x) { return; }
        if (m.t === 'err') return fail(m.e);
        if (m.t === 'hi') { Net.id = m.id; Net.off = m.now - Date.now(); if (!done) { done = true; clearTimeout(t); ok(); } Net.ping(); return; }
        if (m.t === 'pong') { const now = Date.now(), r = now - m.c; if (r < Net.rtt * 1.3) { Net.rtt = Math.min(r, Net.rtt * 1.3 + 1); Net.off = m.now + r / 2 - now; } return; }
        if (m.t === 'room') Net.room = m;
        if (m.t === 's') return Net.snap(m);
        Net.on[m.t]?.(m);
      };
      ws.onclose = () => { const was = Net.ws === ws; if (!done) return fail('down'); if (was) { Net.ws = null; Net.room = null; Net.on.lost?.(); } };
      ws.onerror = () => fail('down');
    });
  },
  close(quiet) { const w = Net.ws; Net.ws = null; Net.room = null; Net.id = 0; if (w) { if (quiet) w.onclose = null; try { w.close(1000); } catch (e) { /* idem */ } } },
  send(o) { if (Net.ws && Net.ws.readyState === 1) Net.ws.send(JSON.stringify(o)); },
  ping() { Net.send({ t: 'ping', c: Date.now() }); },
  // appelé à chaque image : envoie ma position ~12 fois par seconde, et un ping toutes les 2 s
  tick(me) {
    const now = performance.now(); if (!Net.ws) return;
    if (now - Net.pingT > 2000) { Net.pingT = now; Net.ping(); }
    if (!W.online || W.state !== 'race' || now - Net.sentT < 80) return; Net.sentT = now;
    const r = me, f = (r.ground ? 1 : 0) | (r.grind ? 2 : 0) | (r.boost ? 4 : 0) | (r.grabOn ? 8 : 0) | (r.over > 0 ? 16 : 0) | (r.in.d ? 32 : 0) | (r.done ? 64 : 0), q = v => Math.round(v * 100) / 100;
    Net.send({ t: 's', r: W.run, d: [q(W.clock), q(r.z), q(r.x), q(r.y), q(r.yaw), q(r.v), q(r.spin), q(r.flip), q(r.lean), q(r.crouch), q(r.turn || 0), f, r.grabK || 0, q(Math.max(0, r.punch)), r.punchS, q(Math.max(0, r.crash)), Math.round(r.score), Math.round(r.meter), r.trick?.length || 0] });
  },
  snap(m) { if (m.r !== W.run || !W.online) return; const r = W.riders.find(o => o.net && o.id === m.f); if (!r) return; const b = r.buf || (r.buf = []); if (b.length && m.d[0] <= b[b.length - 1][0]) return; b.push(m.d); if (b.length > 40) b.splice(0, b.length - 40); },
  // place un rider distant : interpolation 0,12 s en arrière, courte extrapolation si les paquets manquent
  apply(r) {
    const b = r.buf; r.ph = W.t + r.id * 1.7; if (!b || !b.length) return;
    const t = W.clock - .12; let i = b.length - 1; while (i > 0 && b[i - 1][0] > t) i--;
    let s = b[i], k = 0, p = s;
    if (i > 0 && b[i][0] >= t) { p = b[i - 1]; k = clamp((t - p[0]) / Math.max(.001, s[0] - p[0]), 0, 1); }
    const L = (j) => lerp(p[j], s[j], k), over = Math.max(0, Math.min(.35, t - s[0])), ang = (a, c) => { let d = c - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };
    const yaw = ang(p[4], s[4]), zOld = r.z;
    const z = L(1), ez = over * s[5] * .9; r.z = z + ez; r.x = L(2) + (ez ? W.T.mid(z + ez) - W.T.mid(z) : 0); r.y = L(3); r.yaw = yaw; r.v = L(5);
    r.vy = s[0] > p[0] ? (s[3] - p[3]) / (s[0] - p[0]) : 0; r.vx = 0; r.vz = r.v;
    r.spin = s[6]; r.flip = s[7]; r.lean = L(8); r.crouch = L(9); r.turn = L(10);
    const f = s[11]; r.ground = !!(f & 1); r.grind = f & 2 ? (r.grind || {}) : null; r.grindT = (r.grindT || 0) + (r.grind ? .016 : 0); r.boost = !!(f & 4); r.grabOn = !!(f & 8); r.over = f & 16 ? 1 : 0; r.in.d = f & 32 ? 1 : 0;
    r.grabK = s[12]; r.punch = Math.max(0, s[13] - over); r.punchS = s[14]; r.crash = Math.max(0, s[15] - over); r.score = s[16]; r.meter = s[17];
    r.airT = r.ground ? 0 : (r.airT || 0) + .016;
    if (r.trail && r.ground && !r.crash) { const a = Math.max(0, zOld | 0), c = Math.min(W.T.N - 1, r.z | 0); if (c - a < 8) for (let z = a; z <= c; z++) r.trail[z] = r.x; }
  },
};
