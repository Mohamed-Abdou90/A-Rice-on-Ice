/* ============================================================
   account.js : comptes simples, gardés dans ce navigateur.
   Chaque compte a sa propre progression. Le mot de passe n'est
   jamais enregistré : seule son empreinte salée l'est.
   Pour changer d'appareil, on copie un code de progression.
   ============================================================ */
const Account = (() => {
  const KEY = 'a-race-on-ice-accounts'; let db = { users: {}, cur: null };
  const read = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && typeof d.users === 'object' && d.users) db = d; } catch (e) { /* vide ou indisponible */ } };
  const write = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch (e) { return false; } };

  /* SHA-256 en JavaScript pur : crypto.subtle manque quand le jeu est ouvert comme simple fichier */
  const K = [], H0 = []; for (let n = 2; K.length < 64; n++) { let p = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (p) { if (H0.length < 8) H0.push((Math.sqrt(n) % 1) * 4294967296 | 0); K.push((Math.cbrt(n) % 1) * 4294967296 | 0); } }
  function sha(bytes) {
    const l = bytes.length, n = ((l + 8) >> 6) + 1, b = new Uint8Array(n * 64); b.set(bytes); b[l] = 128; const dv = new DataView(b.buffer); dv.setUint32(n * 64 - 4, l * 8); const h = Int32Array.from(H0), w = new Int32Array(64), rot = (x, k) => (x >>> k) | (x << (32 - k));
    for (let i = 0; i < n; i++) {
      for (let t = 0; t < 64; t++) w[t] = t < 16 ? dv.getInt32(i * 64 + t * 4) : ((rot(w[t - 2], 17) ^ rot(w[t - 2], 19) ^ (w[t - 2] >>> 10)) + w[t - 7] + (rot(w[t - 15], 7) ^ rot(w[t - 15], 18) ^ (w[t - 15] >>> 3)) + w[t - 16]) | 0;
      let [a, c, d, e, f, g, k, m] = h; for (let t = 0; t < 64; t++) { const x = (m + (rot(f, 6) ^ rot(f, 11) ^ rot(f, 25)) + ((f & g) ^ (~f & k)) + K[t] + w[t]) | 0, y = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & c) ^ (a & d) ^ (c & d))) | 0; m = k; k = g; g = f; f = (e + x) | 0; e = d; d = c; c = a; a = (x + y) | 0; }
      [a, c, d, e, f, g, k, m].forEach((v, j) => { h[j] = (h[j] + v) | 0; });
    }
    const o = new Uint8Array(32); h.forEach((v, j) => new DataView(o.buffer).setInt32(j * 4, v)); return o;
  }
  const hex = u => [...u].map(v => v.toString(16).padStart(2, '0')).join(''), utf = s => new TextEncoder().encode(s);
  function digest(pass, salt) { let d = sha(utf(salt + '\n' + pass.normalize('NFKC'))); const s = utf(salt), b = new Uint8Array(32 + s.length); b.set(s, 32); for (let i = 0; i < 12000; i++) { b.set(d); d = sha(b); } return hex(d); }
  const id = n => '@' + n.trim().normalize('NFKC').toLowerCase();
  const goodName = n => /^[\p{L}\p{M}\p{N}_ .-]{3,14}$/u.test(n.trim());

  /* code de progression : données utiles + somme de contrôle */
  const pack = s => { const j = JSON.stringify({ s: s.stars, b: s.best, p: s.pi, d: s.bi, n: s.name }), t = btoa(String.fromCharCode(...utf(j))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return `ICE1.${t}.${hex(sha(utf(t))).slice(0, 8)}`; };
  function unpack(code, into, courses) {
    const m = /^ICE1\.([\w-]+)\.([0-9a-f]{8})$/.exec(code.replace(/\s+/g, '')); if (!m || hex(sha(utf(m[1]))).slice(0, 8) !== m[2]) return null;
    try { const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))), r = { ...into, stars: { ...into.stars }, best: { ...into.best } };
      for (const c of courses) { const a = o.s?.[c], b = r.stars[c] || [0, 0, 0], t = +o.b?.[c]; if (Array.isArray(a)) r.stars[c] = [0, 1, 2].map(i => a[i] || b[i] ? 1 : 0); if (t > 20 && t < 900) r.best[c] = Math.min(t, r.best[c] || 900); } return r; } catch (e) { return null; }
  }

  read();
  return {
    pack, unpack, get name() { return db.cur && db.users[db.cur] ? db.users[db.cur].name : null; }, get save() { return db.cur && db.users[db.cur] ? db.users[db.cur].save : null; }, get any() { return Object.keys(db.users).length > 0; },
    put(s) { read(); if (db.cur && db.users[db.cur]) { db.users[db.cur].save = s; write(); } },
    // renvoie null si tout va bien, sinon la clé du message d'erreur
    create(n, p, s) {
      read(); if (!goodName(n)) return 'badName'; if (p.length < 4) return 'badPass'; if (db.users[id(n)]) return 'taken';
      let salt = ''; try { salt = hex(crypto.getRandomValues(new Uint8Array(12))); } catch (e) { salt = Math.random().toString(36).slice(2) + Date.now(); }
      db.users[id(n)] = { name: n.trim(), salt, hash: digest(p, salt), save: s }; const old = db.cur; db.cur = id(n); if (!write()) { delete db.users[id(n)]; db.cur = old; return 'noStore'; } try { navigator.storage?.persist?.().catch(() => {}); } catch (e) { /* facultatif */ } return null;
    },
    login(n, p) { read(); const u = db.users[id(n)]; if (!u || digest(p, u.salt) !== u.hash) return 'wrong'; db.cur = id(n); return write() ? null : 'noStore'; },
    logout() { read(); db.cur = null; write(); }, _sha: t => hex(sha(utf(t))),
  };
})();
