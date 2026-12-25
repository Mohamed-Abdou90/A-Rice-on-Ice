/* ============================================================
   main.js : menus, commandes, affichage, sauvegarde, boucle
   ============================================================ */
{
  const $ = id => document.getElementById(id), KEY = 'double-descent-1', LANGS = { en: 'English', fr: 'Français', ar: 'العربية' };
  const fresh = () => ({ stars: {}, best: {}, lang: null, mute: false, seen: {}, ci: 0, bi: 0, pi: 0, name: '', night: 0 }), guest = () => { try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { return fresh(); } };
  const ACC = CONFIG.accounts; let save = ACC && Account.save ? { ...fresh(), ...Account.save } : guest();
  const store = () => { if (ACC && Account.name) return Account.put(save); try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* idem */ } };
  const nav = (navigator.language || 'en').slice(0, 2); let lang = LANGS[save.lang] ? save.lang : LANGS[nav] ? nav : 'en', T = TEXT[lang], mode = 'title', paused = false, ok = false;
  const fmt = n => Math.round(n).toLocaleString(lang === 'ar' ? 'ar-u-nu-latn' : lang), tm = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`, css = c => `rgb(${c.map(v => Math.round(Math.pow(clamp(v, 0, 1), .6) * 255))})`;
  const total = () => Object.values(save.stars).reduce((a, s) => a + s.filter(Boolean).length, 0), needC = i => i * 2, starRow = s => `<span class="stars">${[0, 1, 2].map(i => `<i class="${s && s[i] ? 'on' : ''}"></i>`).join('')}</span>`;
  const btn = (t, fn, alt) => { const b = document.createElement('button'); b.className = 'btn' + (alt ? ' alt' : ''); b.textContent = t; b.onclick = () => { Sound.start(); Sound.click(); fn(); }; return b; };
  function panel(html, btns = []) { const p = $('panel'); p.className = ''; p.innerHTML = html; p.hidden = false; $('hint').classList.remove('on'); document.body.classList.remove('race'); setTimeout(showTouch); if (btns.length) { const r = document.createElement('div'); r.className = 'row'; r.append(...btns); p.append(r); btns[0].focus({ preventScroll: true }); } }
  const close = () => { setTimeout(showTouch); $('panel').hidden = true; $('panel').innerHTML = ''; };
  const big = (t, s) => { $('big').innerHTML = ''; const e = document.createElement('span'); e.textContent = t; if (s) e.className = 's'; $('big').append(e); setTimeout(() => e.remove(), 900); };
  let hT; const hint = (k, once = true) => { if (W.demo || mode !== 'race' || paused || W.state === 'done' || (once && save.seen[k])) return; if (once) { save.seen[k] = 1; store(); } const h = $('hint'); h.innerHTML = words(T.hints[k]); h.classList.add('on'); clearTimeout(hT); hT = setTimeout(() => h.classList.remove('on'), 6000); };

  /* ---------- tactile : manche à gauche, trois boutons à droite ---------- */
  let touch = App.touch; const stick = { id: null, x: 0, y: 0, cx: 0, cy: 0 };
  const words = h => !touch ? h : h.replace(/<kbd>(Space|Espace)<\/kbd>/g, `<kbd>${T.touch.Space}</kbd>`).replace(/<kbd>C<\/kbd>/g, `<kbd>${T.touch.C}</kbd>`).replace(/<kbd>(Shift|Maj)<\/kbd>/g, `<kbd>${T.touch.Shift}</kbd>`).replace(/<kbd>F<\/kbd>/g, `<kbd>${T.touch.F}</kbd>`);
  function showTouch() { const on = touch && mode === 'race' && !paused; $('touch').hidden = !on; document.body.classList.toggle('touch', touch); for (const b of $('touch').querySelectorAll('[data-k]')) if (b.dataset.k !== 'pause') b.textContent = T.touch[{ Space: 'Space', KeyC: 'C', ShiftLeft: 'Shift', KeyF: 'F' }[b.dataset.k]]; if (!on) { stick.id = null; stick.x = stick.y = 0; $('stick').firstElementChild.style.transform = ''; } }
  const moveStick = e => { const R = $('stick').clientWidth * .38; let [x, y] = App.turn((e.clientX - stick.cx) / R, (e.clientY - stick.cy) / R); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; $('stick').firstElementChild.style.transform = `translate(${x * R}px, ${y * R}px)`; };
  $('stick').addEventListener('pointerdown', e => { e.preventDefault(); const q = $('stick').getBoundingClientRect(); stick.id = e.pointerId; stick.cx = q.left + q.width / 2; stick.cy = q.top + q.height / 2; try { $('stick').setPointerCapture(e.pointerId); } catch (x) { /* facultatif */ } moveStick(e); });
  $('stick').addEventListener('pointermove', e => { if (e.pointerId === stick.id) moveStick(e); });
  for (const k of ['pointerup', 'pointercancel']) $('stick').addEventListener(k, e => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; $('stick').firstElementChild.style.transform = ''; } });
  for (const b of $('touch').querySelectorAll('[data-k]')) { const k = b.dataset.k; b.addEventListener('pointerdown', e => { e.preventDefault(); if (k === 'pause') return pause(true); keys[k] = 1; try { b.setPointerCapture(e.pointerId); } catch (x) { /* facultatif */ } }); for (const u of ['pointerup', 'pointercancel']) b.addEventListener(u, () => { keys[k] = 0; }); }
  document.addEventListener('contextmenu', e => { if (touch) e.preventDefault(); }); addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !touch) { touch = App.touch = true; refit(); } }, true);

  /* ---------- titre et choix ---------- */
  const tidy = () => { save.bi = clamp(save.bi | 0, 0, BOARDS.length - 1); save.pi = clamp(save.pi | 0, 0, PEOPLE.length - 1); save.ci = clamp(save.ci | 0, 0, COURSES.length - 1); save.night = save.night ? 1 : 0; }; tidy();
  const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), myName = () => save.name || T.you, setup = () => startEvent(courseAt(save.ci, save.night), BOARDS[save.bi], save.pi, myName());
  let lobC = null; function demo() { W.pose = null; W.demo = { lane: .1 }; if (lobC) startEvent(courseAt(lobC[0], lobC[1]), BOARDS[save.bi], save.pi, myName()); else setup(); W.count = .01; View.cam.snap = true; }
  /* ---------- installer le jeu comme une application ---------- */
  let instEv = null; const standalone = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;
  const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function instShow() { const b = $('inst'); b.textContent = T.inst.btn; b.hidden = standalone() || !(instEv || iOS); }
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); instEv = e; instShow(); });
  addEventListener('appinstalled', () => { instEv = null; instShow(); big(T.inst.done, 1); });
  $('inst').onclick = async () => {
    Sound.click();
    if (instEv) { const e = instEv; instEv = null; e.prompt(); try { await e.userChoice; } catch (x) { /* fenêtre fermée */ } instShow(); return; }
    panel(`<h2>${T.inst.btn}</h2><ol class="ios"><li>${T.inst.ios[0]}</li><li>${T.inst.ios[1]}</li><li>${T.inst.ios[2]}</li></ol>`, [btn(T.closeB, title)]);
    $('title').hidden = true;
  };
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => { /* le jeu marche sans */ });
  function title() {
    mode = 'title'; close(); if (W.pose) W.demo = null; W.pose = null; paused = false; $('hud').hidden = true; $('tags').innerHTML = ''; $('title').hidden = false; document.body.classList.remove('race'); document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; $('lead').textContent = T.lead; showTouch(); $('play').textContent = T.ride; $('how').textContent = T.how; $('who').hidden = !ACC; $('who').textContent = ACC && Account.name ? `${Account.name}, ${T.acc.stars(total(), COURSES.length * 3)}` : T.acc.link; $('mute').textContent = T.sound[+Sound.muted]; $('qual').textContent = T.q[qm]; $('online').hidden = !Net.ready(); $('online').textContent = T.on.btn; instShow();
    $('langs').replaceChildren(...Object.keys(LANGS).filter(k => k !== lang).map(k => { const b = document.createElement('button'); b.className = 'txt'; b.lang = k; b.textContent = LANGS[k]; b.onclick = () => { lang = k; T = TEXT[k]; save.lang = k; store(); title(); }; return b; })); if (!W.demo) demo();
  }
  /* ---------- comptes ---------- */
  const enterAs = () => { const l = lang; save = { ...fresh(), ...Account.save }; tidy(); if (LANGS[save.lang]) { lang = save.lang; T = TEXT[lang]; } else save.lang = l; store(); W.demo = null; };
  function account(tab = Account.any ? 'in' : 'up') {
    $('title').hidden = true; const A = T.acc;
    if (Account.name) {
      panel(`<div class="box"><h2>${esc(A.hi(Account.name))}</h2><p>${A.stars(total(), COURSES.length * 3)}</p><h3>${A.move}</h3><p>${A.moveS}</p><textarea id="code" readonly rows="2" dir="ltr">${Account.pack(save)}</textarea><button class="btn alt" id="copy">${A.copy}</button><textarea id="in" rows="2" dir="ltr" aria-label="${A.paste}" placeholder="${A.paste}"></textarea><button class="btn alt" id="add">${A.add}</button><p class="msg" role="alert"></p></div>`, [btn(T.closeB, title), btn(A.out, () => { store(); Account.logout(); save = { ...fresh(), lang, mute: Sound.muted }; W.demo = null; store(); title(); }, true)]);
      const say = (t, good) => { const m = $('panel').querySelector('.msg'); m.textContent = t; m.classList.toggle('good', !!good); };
      $('copy').onclick = async () => { Sound.click(); $('code').select(); try { await navigator.clipboard.writeText($('code').value); say(A.copied, 1); } catch (e) { try { if (document.execCommand('copy')) say(A.copied, 1); } catch (x) { /* le texte reste sélectionné */ } } };
      $('add').onclick = () => { const r = Account.unpack($('in').value, save, COURSES.map(c => c.id)); if (!r) return say(A.bad); save = r; store(); Sound.horn(); account(); $('panel').querySelector('.msg').textContent = T.acc.added; $('panel').querySelector('.msg').classList.add('good'); }; return;
    }
    const up = tab === 'up'; panel(`<div class="box"><div class="seg">${['up', 'in'].map(k => `<button data-tab="${k}" aria-pressed="${k === tab}">${A[k]}</button>`).join('')}</div><label class="nm"><span>${A.user}</span><input id="u" maxlength="14" autocomplete="username" autocapitalize="none" spellcheck="false"></label><label class="nm"><span>${A.pass}</span><input id="p" type="password" maxlength="64" autocomplete="${up ? 'new-password' : 'current-password'}"></label><label class="chk"><input type="checkbox" id="sh">${A.show}</label><p class="msg" role="alert"></p>${up ? `<p class="note">${A.note}</p>` : ''}</div>`, [btn(A[tab], go), btn(T.back, title, true)]);
    function go() { const u = $('u').value, p = $('p').value, had = total() > 0, e = up ? Account.create(u, p, { ...save, name: save.name || u.trim(), lang, mute: Sound.muted }) : Account.login(u, p); if (e) { $('panel').querySelector('.msg').textContent = A[e]; $(e === 'badPass' ? 'p' : 'u').focus(); return; } if (up) { try { localStorage.removeItem(KEY); } catch (x) { /* idem */ } } enterAs(); title(); }
    $('panel').querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { Sound.click(); account(b.dataset.tab); }); $('sh').onchange = e => { $('p').type = e.target.checked ? 'text' : 'password'; }; for (const k of ['u', 'p']) $(k).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); k === 'u' ? $('p').focus() : go(); } }; $('u').focus({ preventScroll: true });
  }
  $('who').onclick = () => { Sound.start(); Sound.click(); account(); };

  /* ---------- vidéo « comment jouer » : sous-titres et touches synchronisés ---------- */
  function guide(dev = touch ? 'ph' : 'pc') {
    $('title').hidden = true; mode = 'guide'; const name = k => /^m\d$/.test(k) ? T.courses[COURSES[k[1]].id] : T.g[k], K = { Space: [16, lang === 'fr' ? 'Espace' : 'Space'], Shift: [32, lang === 'fr' ? 'Maj' : 'Shift'], C: [64, 'C'], F: [128, 'F'] }, need = { steer: 3, speed: 12, jump: 16, spin: 3, flip: 12, grab: 64, rail: 16, energy: 32, punch: 128, pit: 16 };
    panel(`<div class="gd"><div class="vid"><video id="vd" src="${GUIDE.src}" poster="${GUIDE.poster}" playsinline muted controls controlslist="nodownload noremoteplayback" disablepictureinpicture></video></div><div class="inf"><div class="seg">${['pc', 'ph'].map(k => `<button data-d="${k}" aria-pressed="${k === dev}">${T[k]}</button>`).join('')}</div><div id="cap" aria-live="polite"><b></b><p></p></div><div id="ctl" dir="ltr" class="${dev}">${dev === 'pc' ? `<span class="ar"><kbd data-m="4">↑</kbd><kbd data-m="1">←</kbd><kbd data-m="8">↓</kbd><kbd data-m="2">→</kbd></span>${Object.values(K).map(([m, t]) => `<kbd data-m="${m}">${t}</kbd>`).join('')}` : `<span class="st"><i></i></span>${Object.entries(K).map(([k, [m]]) => `<span class="tb" data-m="${m}">${T.touch[k]}</span>`).join('')}`}</div></div><ol class="chs">${GUIDE.ch.map(([k, t], i) => `<li><button data-t="${t}">${name(k)[0]}</button></li>`).join('')}</ol></div>`, [btn(T.ride, () => { mode = 'title'; crew(); }), btn(T.closeB, title, true)]);
    const v = $('vd'), p = $('panel'); p.classList.add('gdp'); let last = -1; v.onerror = () => { $('cap').lastElementChild.textContent = T.noVid; };
    (function sync() { if (!v.isConnected) return; requestAnimationFrame(sync); const t = v.currentTime + .02; let c = 0; GUIDE.ch.forEach((q, i) => { if (t >= q[1]) c = i; }); let m = 0; for (const [a, b] of GUIDE.keys) { if (a > t) break; m = b; } const k = GUIDE.ch[c][0];
      if (c !== last) { last = c; const n = name(k); $('cap').firstElementChild.textContent = n[0]; $('cap').lastElementChild.textContent = n[1]; p.querySelectorAll('.chs button').forEach((b, i) => { b.setAttribute('aria-current', i === c); if (i === c) { const o = b.closest('ol'), x = b.parentElement; o.scrollTo?.({ left: x.offsetLeft - o.clientWidth / 2 + x.offsetWidth / 2, top: x.offsetTop - o.clientHeight / 2 }); } }); p.querySelectorAll('[data-m]').forEach(e => e.classList.toggle('need', !!((need[k] || 0) & e.dataset.m))); p.querySelector('.st')?.classList.toggle('need', !!((need[k] || 0) & 15)); }
      p.querySelectorAll('[data-m]').forEach(e => e.classList.toggle('on', !!(m & e.dataset.m))); const s = p.querySelector('.st i'); if (s) s.style.transform = `translate(${((m & 2 ? 1 : 0) - (m & 1 ? 1 : 0)) * 20}px, ${((m & 8 ? 1 : 0) - (m & 4 ? 1 : 0)) * 20}px)`; })();
    p.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { v.currentTime = +b.dataset.t + .01; v.play().catch(() => {}); }); p.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { const t = v.currentTime; guide(b.dataset.d); $('vd').currentTime = t; }); v.play().catch(() => {});
  }
  $('how').onclick = () => { Sound.start(); Sound.click(); guide(); };
  const mute = () => { save.mute = Sound.toggle(); store(); $('mute').textContent = T.sound[+Sound.muted]; };
  $('mute').onclick = () => { Sound.start(); mute(); }; const QK = 'a-race-on-ice-quality'; let qm = 'auto'; try { qm = ['auto', 'high', 'fast'].find(k => k === localStorage.getItem(QK)) || qm; } catch (e) { /* idem */ } View.setQuality(qm);
  $('qual').onclick = () => { Sound.click(); qm = { high: 'auto', auto: 'fast', fast: 'high' }[qm]; try { localStorage.setItem(QK, qm); } catch (e) { /* idem */ } View.setQuality(qm); $('qual').textContent = T.q[qm]; };
  let flow = 'solo'; $('play').onclick = () => { flow = 'solo'; App.lock(); Sound.start(); Sound.click(); Sound.play(true); crew(); };
  $('online').onclick = () => { flow = 'online'; App.lock(); Sound.start(); Sound.click(); Sound.play(true); crew(); };
  /* ---------- choix du rider, du nom et de la planche ---------- */
  let faces = null; const decks = BOARDS.map(b => { const c = document.createElement('canvas'); c.width = 60; c.height = 260; const x = c.getContext('2d'), v = boardMesh(b); for (let i = 0; i < v.length; i += 60) { if (v[i + 4] <= 0 || Math.abs(v[i + 3]) > .99) continue; const P = [0, 1, 2, 5].map(k => [30 + v[i + k * 10] * 150, 130 - v[i + k * 10 + 2] * 150]); x.fillStyle = x.strokeStyle = css([v[i + 6], v[i + 7], v[i + 8]]); x.beginPath(); P.forEach(p => x.lineTo(...p)); x.closePath(); x.fill(); x.stroke(); } return c.toDataURL(); });
  function stand() { const t = W.t; W.demo = null; startEvent(courseAt(save.ci, 0), BOARDS[save.bi], save.pi, myName()); W.t = t; W.state = 'menu'; W.pose = 'stand'; const me = W.me, s = W.T.c.sun, a = Math.atan2(-s[2], s[0]) + .75; Object.assign(me, { x: W.T.mid(52), z: 52, yaw: a, up: [0, 1, 0] }); me.y = W.T.ground(me.x, me.z) - .03; W.side = App.w > 760 ? (lang === 'ar' ? -1 : 1) : 0; View.cam.snap = true; }
  function crew() {
    mode = 'pick'; $('title').hidden = true; $('hud').hidden = true; W.zoom = 1; stand(); faces ||= View.portraits();
    panel(`<div class="crew"><h2>${T.who}</h2><div class="ppl">${PEOPLE.map((p, i) => `<button class="pp" data-p="${i}" aria-pressed="${i === save.pi}"><img src="${faces[i]}" alt=""><b>${p.name}</b></button>`).join('')}</div><label class="nm"><span>${T.nameL}</span><input id="nm" maxlength="14" autocomplete="off" spellcheck="false" placeholder="${T.nameP}" value="${esc(save.name)}"></label><div class="dks">${BOARDS.map((b, i) => `<button class="dk" data-b="${i}" aria-pressed="${i === save.bi}" aria-label="${T.boards[b.id][0]}"><img src="${decks[i]}" alt=""></button>`).join('')}</div><p id="dkT"></p></div>`);
    const p = $('panel'), row = document.createElement('div'), say = () => { const b = T.boards[BOARDS[save.bi].id]; $('dkT').innerHTML = `<b>${b[0]}</b><br>${b[1]}`; }; row.className = 'row'; row.append(btn(T.next, () => { keep(); flow === 'online' ? online() : pick(); }), btn(T.back, () => { keep(); title(); }, true)); p.firstElementChild.append(row); p.className = 'side'; say();
    const keep = () => { save.name = $('nm').value.trim().slice(0, 14); store(); }; $('nm').oninput = keep; $('nm').onfocus = () => { W.zoom = 1; }; $('nm').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('nm').blur(); } };
    const mark = (k, i) => p.querySelectorAll(`[data-${k}]`).forEach(e => e.setAttribute('aria-pressed', +e.dataset[k] === i)); const swap = () => { store(); W.me.who = PEOPLE[save.pi]; W.me.bd = BOARDS[save.bi]; };
    p.querySelectorAll('[data-p]').forEach(e => e.onclick = () => { Sound.click(); save.pi = +e.dataset.p; W.zoom = 1; mark('p', save.pi); swap(); }); p.querySelectorAll('[data-b]').forEach(e => e.onclick = () => { Sound.click(); save.bi = +e.dataset.b; W.zoom = 0; mark('b', save.bi); swap(); say(); });
  }
  const peak = (c, i) => { const r = makeRng(c.seed), pts = (b, a, n) => { let d = `M0 160`; for (let k = 0; k <= n; k++) d += `L${(k * 200 / n).toFixed(0)} ${(b - (k % 2 ? 1 : .25) * a * (.6 + r() * .6)).toFixed(0)}`; return d + 'L200 160Z'; };
    return `<svg viewBox="0 0 200 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="g${i}" x2="0" y2="1"><stop stop-color="${css(c.skyT)}"/><stop offset=".8" stop-color="${css(c.skyH)}"/></linearGradient></defs><rect width="200" height="160" fill="url(#g${i})"/><circle cx="${c.sun[0] < 0 ? 48 : 152}" cy="38" r="13" fill="${c.night ? '#e8eeff' : css(c.sunC.map(v => v * .75))}"/><path d="${pts(112, 70, 6)}" fill="${css(c.fog.map((v, k) => v * .55 + c.skyT[k] * .3))}"/><path d="${pts(140, 62, 4)}" fill="${c.rock === 1 ? '#b8603c' : css(c.fog.map((v, k) => v * .3 + c.amb[k] * .55))}"/><path d="M0 160V132Q60 104 106 120T200 110V160Z" fill="${c.night ? '#8fa6e0' : '#f6f9ff'}"/><path d="M118 118Q88 130 112 140T92 160" fill="none" stroke="#f2321b" stroke-width="4"/><path d="M126 118Q97 130 121 140T102 160" fill="none" stroke="#ffc914" stroke-width="4"/>${[18, 34, 168, 184].map((x, k) => `<path d="M${x} ${112 + k % 2 * 7}l9 26h-18z" fill="${css(c.tree.map(v => v * .7))}"/>`).join('')}</svg>`; };
  function pick() {
    mode = 'title'; $('tags').innerHTML = ''; if (!W.demo || W.pose || W.T.c !== courseAt(save.ci, save.night)) demo(); $('title').hidden = true; $('hud').hidden = true; const n = total(); if (needC(save.ci) > n) save.ci = 0; const c = COURSES[save.ci];
    panel(`<h2>${T.pick}</h2><div class="mts">${COURSES.map((q, i) => courseAt(i, save.night)).map((c, i) => { const l = needC(i) > n; return `<button class="mt" data-i="${i}" aria-pressed="${i === save.ci}" ${l ? 'disabled' : ''}>${peak(c, i)}<b>${T.courses[c.id][0]}</b><small>${l ? T.need(needC(i)) : T.courses[c.id][1]}</small>${save.best[c.id] ? `<small>${T.best(tm(save.best[c.id]))}</small>` : ''}${starRow(save.stars[c.id])}</button>`; }).join('')}</div>
      <div class="seg" role="group" aria-label="${T.when}">${[T.day, T.nightB].map((t, i) => `<button data-n="${i}" aria-pressed="${i === save.night}"><svg viewBox="0 0 24 24" aria-hidden="true">${i ? '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>' : '<circle cx="12" cy="12" r="5"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4M4.2 4.2 7 7M17 17l2.8 2.8M19.8 4.2 17 7M7 17l-2.8 2.8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'}</svg>${t}</button>`).join('')}</div>`, [btn(T.go, race), btn(T.back, crew, true)]);
    $('panel').querySelectorAll('[data-i]').forEach(e => e.onclick = () => { const i = +e.dataset.i; Sound.click(); if (save.ci === i) return race(); save.ci = i; store(); W.demo = null; pick(); }); $('panel').querySelectorAll('[data-n]').forEach(e => e.onclick = () => { Sound.click(); save.night = +e.dataset.n; store(); pick(); $('panel').querySelector(`[data-n="${save.night}"]`).focus({ preventScroll: true }); });
  }

  /* ---------- course ---------- */
  function enter() { mode = 'race'; close(); $('title').hidden = true; $('hud').hidden = false; document.body.classList.add('race'); document.activeElement?.blur(); View.cam.snap = true; paused = false; $('map').innerHTML = '<i class="end"></i>' + W.riders.map((r, i) => `<i data-r="${i}" class="${r.me ? 'me' : ''}" style="background:${css(r.me ? r.c : r.who.jacket)}"></i>`).join('') + '<i class="sl" hidden></i>'; $('runL').textContent = T.run(W.run + 1); trick('', ''); for (const k in keys) keys[k] = 0; gemK = 0; showTouch(); }
  function race() { W.demo = null; W.pose = null; setup(); tagsInit(); Sound.song(save.ci); Sound.play(true); enter(); setTimeout(() => mode === 'race' && W.run === 0 && hint('steer'), 400); }
  function second() { startRun(1); tagsInit(); enter(); setTimeout(() => mode === 'race' && hint('groove', false), 400); }
  function quit() { Sound.suspend(false); paused = false; pick(); }
  const board = () => { const L = [...W.riders].sort((a, b) => a.done - b.done), b = L[0].time; return `<table>${L.map((r, i) => `<tr class="${r.me ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td dir="ltr">${i ? '+' + (r.time - b).toFixed(2) : tm(r.time)}</td></tr>`).join('')}</table>`; };
  Ev.done = run => {
    if (W.demo) return demo(); mode = 'end'; $('tags').innerHTML = ''; tagE = []; View.cam.orbit = 2.6; View.cam.snap = true; $('hud').hidden = true; const me = W.me, c = W.T.c;
    if (run === 0) return panel(`<h2>${T.mid}</h2>${board()}<p class="sub">${T.midS}</p>`, [btn(T.midB, second), btn(T.quit, quit, true)]);
    const before = total(), old = save.stars[c.id] || [0, 0, 0], got = [me.done <= 3, me.done === 1, me.score >= c.target], now = old.map((v, i) => v || got[i] ? 1 : 0), fresh = now.filter((v, i) => v && !old[i]).length; save.stars[c.id] = now; const bt = Math.min(me.t1, me.time - me.start), nb = !save.best[c.id] || bt < save.best[c.id]; if (nb) save.best[c.id] = bt; store();
    const n = total(), un = COURSES.filter((q, i) => needC(i) > before && needC(i) <= n).map(q => T.courses[q.id][0]);
    if (me.done === 1) Sound.horn();
    panel(`<h2>${me.done === 1 ? T.win : me.done <= 3 ? T.pod(me.done) : T.lose(me.done)}</h2><div class="res">${board()}<div><ul class="goals">${T.goals(fmt(c.target)).map((g, i) => `<li class="${now[i] && !old[i] ? 'new' : ''}"><span class="stars"><i class="${now[i] ? 'on' : ''}"></i></span>${g}</li>`).join('')}</ul></div><dl><dt>${T.st.score}</dt><dd>${fmt(me.score)}</dd><dt>${T.st.best}</dt><dd>${fmt(W.stats.best)}</dd><dt>${T.st.groove}</dt><dd>${Math.round(W.stats.groove * 100)}%</dd><dt>${T.st.gems}</dt><dd>${W.stats.gems}</dd></dl></div>${un.length ? `<p class="sub"><b>${T.unlock}: ${un.join(lang === 'ar' ? '، ' : ', ')}</b></p>` : ''}`, [btn(T.map, pick), btn(T.again, race, true)]); if (ACC && !Account.name && n) { const b = document.createElement('button'); b.className = 'txt'; b.textContent = T.acc.keep; b.onclick = () => { W.demo = null; demo(); mode = 'title'; account('up'); }; $('panel').append(b); }
  };
  function pause(v) { if (W.online && v) return; if (mode !== 'race' || W.state === 'done' || v === paused) return; paused = v; Sound.suspend(v); if (!v) { close(); document.body.classList.add('race'); last = performance.now(); return; } panel(`<h2>${T.pause}</h2><dl class="keys">${(touch ? T.keys.slice(0, 6).map(([k, d], i) => [i < 2 ? k : Object.values(T.touch)[i - 2], d]) : T.keys).map(([k, d]) => `<dt dir="ltr">${k.split(' ').map(q => `<kbd>${q}</kbd>`).join(' ')}</dt><dd>${d}</dd>`).join('')}</dl>${touch ? '' : `<p class="sub">${T.alt}</p>`}`, [btn(T.cont, () => pause(false)), btn(T.restart, () => { Sound.suspend(false); race(); }, true), btn(T.quit, quit, true)]); }

  /* ---------- évènements de la simulation ---------- */
  let tT, gemK = 0, gemT = 0, lastTrick = ''; const trick = (a, b, o) => { $('trick').firstElementChild.textContent = a; $('trick').lastElementChild.textContent = b; $('trick').className = ''; if (o) { void $('trick').offsetWidth; $('trick').className = 'ok'; } };
  const nameOf = l => l.map(t => typeof T.tr[t.k] === 'function' ? T.tr[t.k](t.n) : T.tr[t.k]).join(' + '), quiet = f => (...a) => { if (!W.demo) f(...a); };
  Ev.trick = quiet((l, p, m, cash) => { if (!cash) { const s = nameOf(l); if (s !== lastTrick && s) { lastTrick = s; clearTimeout(tT); trick(s, ''); } return; } trick(l.length > 4 ? `${T.combo} ×${l.length}` : nameOf(l), '+' + fmt(p), 1); Sound.cash(p); lastTrick = ''; clearTimeout(tT); tT = setTimeout(() => trick('', ''), 1900); });
  Ev.land = quiet((q, h, air) => { Sound.land(q, h); lastTrick = ''; if (q !== 'ok') big(T[q], 1); if (air > .6) setTimeout(() => hint('air'), 700); }); Ev.crash = quiet(why => { Sound.crash(); big(why === 'pit' ? T.pitT : why === 'hit' && W.hitBy ? T.hitBy(W.hitBy) : T.crashT, 1); W.hitBy = ''; trick('', ''); lastTrick = ''; }); Ev.jump = quiet(p => Sound.jump(p)); Ev.hitRival = quiet(n => big(T.hit(n), 1)); Ev.hint = quiet(k => { hint(k); big(T.over, 1); });
  Ev.gem = quiet(() => { gemK = W.t - gemT < 1.2 ? gemK + 1 : 0; gemT = W.t; Sound.gem(gemK); }); Ev.tick = quiet(c => { big(c); Sound.count(); }); Ev.go = quiet(() => { Sound.count(1); if (W.me.start > .3) big(T.wait(W.me.start.toFixed(1)), 1); else big(T.cnt); }); Ev.slide = quiet(() => { Sound.alarm(); big(T.slide); }); Ev.pad = quiet(() => { Sound.pad(); big(T.pad, 1); }); Ev.mud = quiet(() => { Sound.land('sketchy', 1); big(T.mudT, 1); hint('mud'); }); Ev.punch = o => Net.send({ t: 'hit', to: o.id }); Ev.grind = quiet(v => { if (v) trick(T.tr.grind, ''); else lastTrick = ''; });

  /* ---------- commandes ---------- */
  const keys = {}; addEventListener('keydown', e => { if (/^(INPUT|TEXTAREA|VIDEO)$/.test(e.target.tagName)) return; if (e.ctrlKey && e.code !== 'ControlLeft' || e.metaKey || e.altKey) return; keys[e.code] = 1; if (mode === 'race' && !paused && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault(); if (e.repeat) return; if (e.code === 'Escape' || e.code === 'KeyP') pause(!paused); if (e.key.toLowerCase() === 'm') mute(); if (e.code === 'KeyV' && W.online && Voice.mic) micTap(); if (e.code === 'KeyR' && mode === 'race' && W.state === 'race' && !paused && W.me.pushed && !W.me.done) rescue(W.me); });
  addEventListener('keyup', e => { keys[e.code] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; pause(true); }); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); }); const refit = () => { const n = App.fit(); showTouch(); if (n && ok) View.resize(); }; addEventListener('resize', refit); addEventListener('orientationchange', () => setTimeout(refit, 250)); document.addEventListener('focusout', () => setTimeout(refit, 300)); refit(); $('cv').addEventListener('pointerdown', () => Sound.start());
  let padP = false; function input() {
    const I = W.me.in, g = [...(navigator.getGamepads?.() || [])].find(Boolean), K = (...a) => a.some(k => keys[k]) ? 1 : 0; let l = K('ArrowLeft', 'KeyA'), r = K('ArrowRight', 'KeyD'), u = K('ArrowUp', 'KeyW'), d = K('ArrowDown', 'KeyS'), j = K('Space'), b = K('ShiftLeft', 'ShiftRight', 'KeyK'), c = K('KeyC', 'KeyJ'), hit = K('KeyF', 'KeyL');
    if (g) { const x = g.axes[0] || 0, y = g.axes[1] || 0, B = i => g.buttons[i]?.pressed ? 1 : 0; l = Math.max(l, x < -.18 ? -x : 0, B(14)); r = Math.max(r, x > .18 ? x : 0, B(15)); u = u || (y < -.5 ? 1 : 0) || B(12); d = d || (y > .5 ? 1 : 0) || B(13); j = j || B(0); b = b || B(7) || B(1); c = c || B(2) || B(5); hit = hit || B(3); if (B(9) && !padP) pause(!paused); padP = !!B(9); }
    if (stick.id !== null) { const x = stick.x, y = stick.y; l = Math.max(l, x < -.15 ? -x : 0); r = Math.max(r, x > .15 ? x : 0); u = u || (y < -.55 ? 1 : 0); d = d || (y > .55 ? 1 : 0); }
    if (paused || W.demo || W.me.done) return; Object.assign(I, { l, r, u, d, jump: j, boost: b, grab: c, hit });
  }

  /* ---------- affichage ---------- */
  let ht = 0; function hud() {
    const me = W.me, p = place(), N = W.riders.length; $('pos').firstElementChild.textContent = p; $('pos').lastElementChild.textContent = '/' + N; $('pts').firstElementChild.textContent = fmt(me.score); $('spd').firstElementChild.textContent = Math.round(me.v * 3.1); $('spd').children[1].textContent = T.kmh;
    $('bar').firstElementChild.style.transform = `scaleX(${me.over > 0 ? me.over / 8 : me.meter / 100})`; $('bar').className = me.over > 0 ? 'over' : ''; $('map').querySelectorAll('[data-r]').forEach(e => { e.style.top = clamp(W.riders[e.dataset.r].z / W.T.len, 0, 1) * 100 + '%'; });
    const s = $('map').querySelector('.sl'); s.hidden = !W.sliding; s.style.top = clamp(W.slideZ / W.T.len, 0, 1) * 100 + '%'; $('warn').textContent = W.sliding && !me.done ? T.slideD(Math.max(0, Math.round(me.z - W.slideZ))) : '';
    if (W.state === 'race' && me.ground && W.T.pits.some(k => k.z0 > me.z + 15 && k.z0 < me.z + 75)) hint('pit');
    else if (W.state === 'race' && W.T.mud.some(k => k.z > me.z + 10 && k.z < me.z + 60)) hint('mud');
    else if (W.state === 'race' && me.z > 80 && W.riders.some(o => o !== me && !o.done && Math.abs(o.z - me.z) < 3 && Math.abs(o.x - me.x) < 2.6)) hint('punch');
    else if (W.state === 'race' && me.ground) { const q = W.T.ramps.find(k => k.z > me.z + 18 && k.z < me.z + 85); const pd = W.T.pads.find(k => k.z > me.z + 12 && k.z < me.z + 90); if (q && me.z > 60) hint('jump'); else if (pd && me.z > 60) hint('pad'); else if (me.meter > 45 && save.seen.air) hint('boost'); else if (save.seen.boost && W.T.rails.find(k => k.z > me.z + 18 && k.z < me.z + 70)) hint('rail'); }
  }
  /* noms au-dessus des riders */
  let tagE = []; function tagsInit() { $('tags').innerHTML = ''; tagE = W.riders.map(r => { if (r.me) return null; const e = document.createElement('span'); e.textContent = r.name; $('tags').append(e); return e; }); }
  function tags() { const M = View.vp; W.riders.forEach((r, i) => { const e = tagE[i]; if (!e) return; const x = r.x, y = r.y + 2.65, z = r.z, w = M[3] * x + M[7] * y + M[11] * z + M[15], on = w > 4 && w < 75; e.style.opacity = on ? smooth(75, 45, w) : 0; if (on) e.style.transform = `translate(${((M[0] * x + M[4] * y + M[8] * z + M[12]) / w * .5 + .5) * App.w}px, ${(.5 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / w * .5) * App.h}px) translate(-50%, -100%)`; }); }
  let last = 0, acc = 0; const DT = 1 / 120;
  function loop(now) {
    requestAnimationFrame(loop); const ms = now - last; last = now; input(); if (paused) return; if (mode === 'guide') return Sound.tick(W.me, false, 0); const dt = W.online ? Math.min(ms / 1000, .25) * (W.speed || 1) : Math.min(ms / 1000, .05);
    if (mode === 'pick') { W.t += dt; W.me.ph += dt; } else if (mode !== 'end' || W.state !== 'done') { acc += dt; while (acc >= DT) { step(DT); acc -= DT; } } else { W.t += dt; W.me.ph += dt; W.me.v *= .97; W.me.vx = W.me.vy = W.me.vz = 0; W.me.crash = 0; W.me.lean *= .9; }
    View.frame(dt, Math.min(ms, 100), mode); if (mode === 'race') tags(); if (Net.ws) online.tick(now); Sound.tick(W.me, mode === 'race' && W.state === 'race', W.sliding && mode === 'race' ? smooth(130, 10, W.me.z - W.slideZ) : 0); if (mode === 'race' && now - ht > 50) { ht = now; hud(); }
  }
  /* ---------- jeu entre amis ---------- */
  let finAt = 0, nextSent = false, midT = 0;
  function online(err = '') {
    mode = 'title'; lobC = null; if (!W.demo || W.pose) demo(); $('title').hidden = true; $('hud').hidden = true; const O = T.on;
    panel(`<div class="onl"><h2>${O.title}</h2><div class="pair"><div class="card"><h3>${O.make}</h3><p class="sub">${O.share}</p><button class="btn" id="mk">${O.make}</button></div>
      <div class="card"><h3>${O.join}</h3><label><span class="sub">${O.codeL}</span><input class="code" id="cd" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr" placeholder="${O.codeP}"></label><button class="btn" id="jn">${O.joinB}</button></div></div>
      <p class="msg" role="alert">${esc(err)}</p></div>`, [btn(T.back, () => { Net.close(true); crew(); }, true), btn(O.solo, () => { Net.close(true); flow = 'solo'; pick(); }, true)]);
    const say = t => { $('panel').querySelector('.msg').textContent = t; }, busy = v => { $('mk').disabled = $('jn').disabled = v; if (v) say(O.link); };
    const join = async (code, create, tries = 0) => { busy(true); try { await Net.connect(code, create); Net.send({ t: 'hello', name: myName(), pi: save.pi, bi: save.bi }); lobby(); } catch (e) { if (e === 'busy' && tries < 4) return join(Net.newCode(), true, tries + 1); if (!$('mk')) return; busy(false); say(O[e] || O.down); } };
    $('mk').onclick = () => { Sound.click(); join(Net.newCode(), true); };
    $('jn').onclick = () => { Sound.click(); const c = $('cd').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 5) return say(O.bad); join(c, false); };
    $('cd').oninput = () => { const v = $('cd').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (v !== $('cd').value) $('cd').value = v; };
    $('cd').onkeydown = e => { if (e.key === 'Enter') $('jn').click(); };
  }
  function lobby() {
    const R = Net.room, O = T.on; mode = 'lobby'; if (!R) return; faces ||= View.portraits(); $('title').hidden = true; $('hud').hidden = true; $('tags').innerHTML = '';
    const host = R.host === Net.id, want = [R.course, R.night]; if (!lobC || lobC[0] !== want[0] || lobC[1] !== want[1] || !W.demo || W.pose) { lobC = want; W.demo = null; demo(); }
    const cs = COURSES.map((q, i) => courseAt(i, R.night));
    panel(`<div class="lob"><div><p class="sub">${O.codeL}</p><p class="code" dir="ltr">${esc(Net.code)}</p><button class="btn alt" id="cp">${O.copy}</button><p class="sub">${O.share}</p>
      <ul class="crewL">${R.players.map(p => `<li data-v="${p.id}"><img src="${faces[p.pi] || faces[0]}" alt=""><b>${esc(p.name)}</b>${p.vo ? '<i class="vo" aria-hidden="true">🎤</i>' : ''}${p.id === R.host ? `<small>${O.host}</small>` : ''}</li>`).join('')}</ul>${Voice.ok() ? `<button class="btn alt" id="vo">${O.micOff}</button><p class="sub">${O.micS}</p>` : ''}</div>
      <div>${host ? `<h2>${T.pick}</h2><p class="sub">${O.all}</p><div class="mts">${cs.map((c, i) => `<button class="mt" data-i="${i}" aria-pressed="${i === R.course}">${peak(c, i)}<b>${T.courses[c.id][0]}</b><small>${T.courses[c.id][1]}</small></button>`).join('')}</div>
      <div class="seg" role="group" aria-label="${T.when}">${[T.day, T.nightB].map((t, i) => `<button data-n="${i}" aria-pressed="${i === R.night}">${t}</button>`).join('')}</div><p class="sub">${O.speedL}</p><div class="seg" role="group" aria-label="${O.speedL}">${O.speeds.map((t, i) => `<button data-s="${i}" aria-pressed="${i === (R.speed ?? 1)}">${t}</button>`).join('')}</div><p class="sub">${O.speedS}</p>`
      : `<h2>${T.courses[cs[R.course].id][0]}</h2><p class="sub">${T.courses[cs[R.course].id][1]}, ${R.night ? T.nightB : T.day}, ${O.speedL}: ${O.speeds[R.speed ?? 1]}</p><p class="sub">${R.started ? O.started : O.wait}</p>`}</div></div>`,
      [...(host ? [btn(R.players.length < 2 ? O.need2 : O.start, () => Net.send({ t: 'go' }))] : []), btn(O.back, leave, true)]);
    const p = $('panel'); if (host && R.players.length < 2) p.querySelector('.row .btn').disabled = true;
    p.querySelectorAll('[data-i]').forEach(e => e.onclick = () => { Sound.click(); Net.send({ t: 'set', course: +e.dataset.i, night: R.night, speed: R.speed ?? 1 }); });
    p.querySelectorAll('[data-n]').forEach(e => e.onclick = () => { Sound.click(); Net.send({ t: 'set', course: R.course, night: +e.dataset.n, speed: R.speed ?? 1 }); });
    p.querySelectorAll('[data-s]').forEach(e => e.onclick = () => { Sound.click(); Net.send({ t: 'set', course: R.course, night: R.night, speed: +e.dataset.s }); });
    if ($('vo')) { $('vo').onclick = micTap; micShow(); }
    $('cp').onclick = async () => { Sound.click(); try { await navigator.clipboard.writeText(Net.code); $('cp').textContent = O.copied; } catch (e) { /* le code reste affiché */ } };
  }
  function leave() { Voice.stop(); Net.close(true); lobC = null; W.online = false; title(); }
  function mapInit() { $('map').innerHTML = '<i class="end"></i>' + W.riders.map((r, i) => `<i data-r="${i}" class="${r.me ? 'me' : ''}" style="background:${css(r.me ? r.c : r.who.jacket)}"></i>`).join('') + '<i class="sl" hidden></i>'; }
  const byId = id => W.riders.find(r => r.net && r.id === id);
  function goRun(m) { setTimeout(micShow, 0);
    finAt = 0; nextSent = false; const sp = W.speed || 1; W.count = clamp((m.at - Net.now()) / 1000 * sp, .4, 9);
    tagsInit(); enter(); W.count = clamp((m.at - Net.now()) / 1000 * sp, .4, 9);
  }
  Net.on.room = () => { Voice.sync(Net.room); if (mode === 'lobby') lobby(); };
  Net.on.rtc = m => Voice.signal(m);
  // micro : un clic l'ouvre (le navigateur demande l'autorisation), les clics suivants le coupent ou le rallument
  async function micTap() {
    const O = T.on; Sound.click();
    try { if (!Voice.mic) await Voice.start(); else Voice.setMute(!Voice.muted); } catch (e) { big(O.micNo, 1); const b = $('vo'); if (b) b.textContent = O.micNo; return; }
    micShow();
  }
  function micShow() {
    const O = T.on, t = !Voice.mic ? O.micOff : Voice.muted ? O.micMuted : O.micOn;
    const b = $('vo'); if (b) { b.textContent = t; b.setAttribute('aria-pressed', !!Voice.mic && !Voice.muted); }
    const h = $('mic'); h.hidden = !(W.online && Voice.ok()); h.textContent = Voice.mic && !Voice.muted ? '🎤' : '🔇'; h.title = t; h.classList.toggle('off', !Voice.mic || Voice.muted);
  }
  $('mic').onclick = micTap;
  Net.on.go = m => {
    if (m.run === 0) {
      const R = Net.room, crewL = (R ? R.players : []).filter(p => p.id !== Net.id); crewL.me = Net.id; lobC = null;
      W.demo = null; W.pose = null; startEvent(courseAt(m.course, m.night), BOARDS[save.bi], save.pi, myName(), crewL); W.speed = [1, .85, .7][m.speed ?? 0] || 1; Sound.song(m.course); Sound.play(true); goRun(m);
      setTimeout(() => mode === 'race' && W.run === 0 && hint('steer'), 400); return;
    }
    if (!W.online) return; endOnline(m.times || {}); mode = 'end'; $('tags').innerHTML = ''; tagE = []; View.cam.orbit = 2.6; View.cam.snap = true; $('hud').hidden = true;
    panel(`<h2>${T.mid}</h2>${board()}<p class="sub">${T.midS}</p><p class="sub" id="cdn"></p>`, [btn(T.on.back, leave, true)]);
    clearInterval(midT); midT = setInterval(() => { const s = (m.at - Net.now()) / 1000 - 3.6; if ($('cdn')) $('cdn').textContent = `${T.midB}: ${Math.max(0, Math.ceil(s))}`; if (s <= 0) { clearInterval(midT); if (!W.online) return; startRun(1); goRun(m); setTimeout(() => mode === 'race' && hint('groove', false), 400); } }, 100);
  };
  Net.on.fin = m => { const r = byId(m.f); if (r && m.r === W.run && W.online) { r.time = m.time; r.done ||= ++W.finishN; } };
  Net.on.hit = m => { const me = W.me, r = byId(m.f); if (mode !== 'race' || !W.online || W.state !== 'race' || me.done || me.crash > 0 || me.safe > 0) return; W.hitBy = r ? r.name : ''; crash(me, 'hit'); me.x += r ? Math.sign(me.x - r.x || 1) * .8 : 0; };
  Net.on.left = m => { big(T.on.left(m.name), 1); const r = byId(m.id); if (!r || !W.online) return; W.riders.splice(W.riders.indexOf(r), 1); if (mode === 'race') { tagsInit(); mapInit(); } };
  Net.on.end = m => {
    clearInterval(midT); if (!W.online) return; endOnline(m.times || {}); const me = W.me; mode = 'end'; $('tags').innerHTML = ''; tagE = []; View.cam.orbit = 2.6; View.cam.snap = true; $('hud').hidden = true; W.online = false;
    if (me.done === 1 && !m.stop) Sound.horn();
    panel(`<h2>${m.stop ? T.on.title : me.done === 1 ? T.win : me.done <= 3 ? T.pod(me.done) : T.lose(me.done)}</h2><div class="res">${board()}<dl><dt>${T.st.score}</dt><dd>${fmt(me.score)}</dd><dt>${T.st.best}</dt><dd>${fmt(W.stats.best)}</dd><dt>${T.st.gems}</dt><dd>${W.stats.gems}</dd></dl></div>`, [btn(T.again, lobby), btn(T.on.back, leave, true)]);
  };
  Net.on.lost = () => {
    clearInterval(midT); Voice.stop(true);
    if (mode === 'race' && W.online) { W.online = false; W.riders = W.riders.filter(r => !r.net); tagsInit(); mapInit(); big(T.on.lost, 1); return; }
    if (mode === 'lobby' || (mode === 'end' && W.online)) { W.online = false; online(T.on.lost); }
  };
  online.tick = now => {
    Net.tick(W.me);
    if (Voice.pcs.size || Voice.mic) {
      if (mode === 'race') W.riders.forEach((r, i) => { if (tagE[i] && r.net) tagE[i].classList.toggle('talk', Voice.talking(r.id)); });
      if (mode === 'lobby') document.querySelectorAll('.crewL [data-v]').forEach(e => e.classList.toggle('talk', Voice.talking(+e.dataset.v === Net.id ? 0 : +e.dataset.v)));
      if (mode === 'race') $('mic').classList.toggle('talk', Voice.talking(0));
    } const me = W.me; if (!W.online || mode !== 'race' || W.state !== 'race' || !me.done) return;
    if (!finAt) { finAt = now; Net.send({ t: 'fin', r: W.run, time: me.time }); setTimeout(() => mode === 'race' && W.online && big(T.on.waitF, 1), 1500); }
    else if (!nextSent && Net.room && Net.room.host === Net.id && now - finAt > 45000) { nextSent = true; Net.send({ t: 'next' }); }
  };
  Sound.muted = save.mute; try { ok = View.init($('cv')); } catch (e) { console.error(e); }
  if (!ok) panel(`<h2>A Race on Ice</h2><p class="sub">${T.noGl}</p>`); else { title(); requestAnimationFrame(t => { last = t; loop(t); }); }
}
