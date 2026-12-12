/* ============================================================
   audio.js : musique et bruitages entièrement synthétisés.
   La musique s'allège en l'air puis retombe à la réception.
   ============================================================ */
const Sound = (() => {
  let ac, out, mus, hp, fx, nb, wind, wg, edge, eg, rum, rg, next = 0, stp = 0, bar = 0, root = 45, muted = false, live = 0, playing = false;
  const f = m => 440 * Math.pow(2, (m - 69) / 12);
  const PROG = [[0, 0, 5, 7], [0, 8, 3, 10], [0, 3, 8, 7], [0, 10, 8, 5], [0, 0, 8, 10]]; let pr = PROG[0], bpm = 132;
  const KICK = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0], KIC2 = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0], SN = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], BASS = [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0], ARP = [0, 7, 12, 15, 7, 19, 12, 7, 3, 12, 15, 19, 12, 7, 15, 12];
  const env = (t, a, d, v, dst) => { const g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(dst); return g; };
  function osc(type, fr, t, d, v, dst = mus, to, cut) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(fr, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d * .8); let g = env(t, .004, d, v, dst); if (cut) { const q = ac.createBiquadFilter(); q.type = 'lowpass'; q.Q.value = 6; q.frequency.setValueAtTime(cut, t); q.frequency.exponentialRampToValueAtTime(Math.max(90, cut * .25), t + d); q.connect(g); g = q; } o.connect(g); o.start(t); o.stop(t + d + .05); }
  function noise(t, d, v, type, fr, dst = mus, to, Q = .8) { const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; const q = ac.createBiquadFilter(); q.type = type; q.Q.value = Q; q.frequency.setValueAtTime(fr, t); if (to) q.frequency.exponentialRampToValueAtTime(to, t + d); s.connect(q).connect(env(t, .003, d, v, dst)); s.start(t, Math.random()); s.stop(t + d + .05); }
  function beat(t) {
    const s = stp, n = root + pr[(bar >> 1) % 4], full = live > .4, B = bar % 8;
    if ((live > .75 ? KIC2 : KICK)[s]) osc('sine', 150, t, .24, .85, mus, 42);
    if (SN[s] && (full || B > 1)) { noise(t, .17, .42, 'highpass', 1500); osc('triangle', 210, t, .1, .3, mus, 130); }
    if (full || s % 4 === 2) noise(t, s % 4 === 2 ? .09 : .035, s % 4 === 2 ? .14 : .08, 'highpass', 8000);
    if (BASS[s]) osc('sawtooth', f(n - 12 + (s === 13 ? 12 : 0)), t, .17, .34, mus, 0, 380 + live * 1100);
    if (full && (B > 3 || live > .75)) osc('square', f(n + 12 + ARP[(s + bar * 3) % 16] % 24), t, .13, .075, mus, 0, 2600);
    if (s === 0 || s === 6 || (s === 11 && full)) for (const k of [0, 3 + (pr[(bar >> 1) % 4] === 8 || pr[(bar >> 1) % 4] === 3 || pr[(bar >> 1) % 4] === 10 ? 1 : 0), 7]) osc('sawtooth', f(n + 12 + k), t, .24, .065, mus, 0, 1500 + live * 1800);
    if (s === 0 && B === 0) noise(t, 1.1, .2, 'highpass', 5000);
    if (++stp > 15) { stp = 0; bar++; }
  }
  return {
    start() {
      if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
      try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; return; }
      out = ac.createGain(); out.gain.value = muted ? 0 : .75; const cp = ac.createDynamicsCompressor(); out.connect(cp).connect(ac.destination);
      hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 20; mus = ac.createGain(); mus.gain.value = .5; mus.connect(hp).connect(out); fx = ac.createGain(); fx.gain.value = .75; fx.connect(out);
      nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const loop = (type, fr, q) => { const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = fr; b.Q.value = q; const g = ac.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(fx); s.start(); return [b, g]; };
      [wind, wg] = loop('bandpass', 500, .6); [edge, eg] = loop('highpass', 2200, .7); [rum, rg] = loop('lowpass', 130, 1); next = ac.currentTime + .1;
    },
    song(i) { pr = PROG[i % 5]; root = [45, 43, 41, 46, 40][i % 5]; bpm = [128, 132, 136, 130, 142][i % 5]; bar = 0; stp = 0; },
    play(v) { playing = v; if (ac) next = Math.max(next, ac.currentTime + .05); },
    toggle() { muted = !muted; if (ac) out.gain.setTargetAtTime(muted ? 0 : .75, ac.currentTime, .05); return muted; }, set muted(v) { muted = v; }, get muted() { return muted; },
    suspend(v) { if (ac) (v ? ac.suspend() : ac.resume()).catch(() => {}); },
    tick(r, racing, slide) {
      if (!ac || ac.state !== 'running') return; const t = ac.currentTime, air = racing && !r.ground && !r.grind && r.airT > .3;
      live += ((racing ? (r.over > 0 ? 1 : r.boost ? .85 : .55) : .25) - live) * .03; hp.frequency.setTargetAtTime(air ? 900 : 20, t, air ? .18 : .03);
      const v = racing ? r.v : 0; wind.frequency.setTargetAtTime(300 + v * 26, t, .1); wg.gain.setTargetAtTime(clamp(v / 45, 0, 1) * (air ? .42 : .2), t, .08);
      eg.gain.setTargetAtTime(racing && r.ground && r.crash <= 0 ? clamp(v / 40, 0, 1) * (.05 + Math.abs(r.lean) * .2 + r.in.d * .2) : r.grind ? .22 : 0, t, .04); edge.frequency.setTargetAtTime(r.grind ? 5200 : r.onGroove ? 4200 : 2000, t, .05); rg.gain.setTargetAtTime(slide * 1.5, t, .2);
      if (playing) while (next < t + .14) { if (next < t - .3) next = t; beat(next); next += 60 / bpm / 4 * (stp % 2 ? 1.06 : .94); }
    },
    jump(p) { if (ac) { noise(ac.currentTime, .22, .3, 'bandpass', 900, fx, 3000); osc('sine', 180, ac.currentTime, .18, .25, fx, 420); } },
    land(q, h) { if (!ac) return; const t = ac.currentTime; osc('sine', 120, t, .22, clamp(h * .05, .15, .7), fx, 38); noise(t, .3, clamp(h * .03, .12, .5), 'lowpass', 1600, fx, 300); if (q === 'perfect') [0, 7, 12, 19].forEach((k, i) => osc('triangle', f(root + 36 + k), t + i * .045, .3, .2, fx)); },
    crash() { if (ac) { const t = ac.currentTime; noise(t, .7, .8, 'lowpass', 1500, fx, 150); osc('square', 160, t, .3, .2, fx, 45); } },
    gem(k) { if (ac) { const t = ac.currentTime; osc('triangle', f(root + 36 + [0, 3, 7, 12, 15, 19, 24][k % 7]), t, .18, .2, fx); osc('sine', f(root + 48 + [0, 3, 7, 12, 15, 19, 24][k % 7]), t + .03, .22, .12, fx); } },
    cash(p) { if (ac) { const t = ac.currentTime; for (let i = 0; i < Math.min(6, 2 + p / 2500); i++) osc('square', f(root + 24 + [0, 7, 12, 15, 19, 24][i]), t + i * .05, .2, .09, fx, 0, 3500); } },
    count(g) { if (ac) osc('square', g ? 880 : 440, ac.currentTime, g ? .5 : .16, .16, fx, 0, 3000); },
    horn() { if (ac) for (const k of [0, 4, 7]) osc('sawtooth', f(57 + k), ac.currentTime, .9, .09, fx, 0, 1800); },
    pad() { if (ac) { const t = ac.currentTime; osc('sawtooth', 180, t, .5, .16, fx, 900, 3200); noise(t, .5, .3, 'bandpass', 600, fx, 4200); osc('triangle', f(root + 36), t, .2, .2, fx, f(root + 48)); } },
    click() { if (ac) osc('triangle', 660, ac.currentTime, .07, .2, fx, 880); }, alarm() { if (ac) for (let i = 0; i < 3; i++) osc('sawtooth', 300, ac.currentTime + i * .32, .28, .14, fx, 520, 1500); },
  };
})();
