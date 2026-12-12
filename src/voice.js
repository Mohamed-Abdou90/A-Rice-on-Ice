/* ============================================================
   voice.js : les joueurs d'une salle s'entendent (WebRTC, audio seul).
   Chaque paire de joueurs a une connexion directe ; le serveur ne fait
   que transmettre les messages d'établissement (offre, réponse, ICE).
   Le micro ne s'ouvre qu'après un clic du joueur ; tout le monde entend.
   ============================================================ */
const Voice = {
  pcs: new Map(), mic: null, on: false, muted: false, deaf: false, ac: null, lvl: new Map(),
  ICE: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }],
  ok: () => !!(window.RTCPeerConnection && navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
  ctx() { if (!Voice.ac) try { Voice.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* pas de niveau sonore */ } if (Voice.ac && Voice.ac.state === 'suspended') Voice.ac.resume(); return Voice.ac; },
  // ouvre le micro (après un clic) ; rejette si le joueur refuse
  async start() {
    if (Voice.mic) { Voice.setMute(false); return; }
    Voice.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    Voice.on = true; Voice.muted = false; Voice.ctx();
    for (const p of Voice.pcs.values()) Voice.attach(p);
    Voice.meter(0, Voice.mic); Net.send({ t: 'vo', on: 1 });
  },
  setMute(v) { Voice.muted = v; if (Voice.mic) for (const t of Voice.mic.getAudioTracks()) t.enabled = !v; Net.send({ t: 'vo', on: Voice.mic && !v ? 1 : 0 }); },
  setDeaf(v) { Voice.deaf = v; for (const p of Voice.pcs.values()) if (p.el) p.el.muted = v; },
  attach(p) { const t = Voice.mic && Voice.mic.getAudioTracks()[0]; if (t && p.tx && p.tx.sender.track !== t) p.tx.sender.replaceTrack(t).catch(() => {}); },
  // garde une connexion avec chaque autre joueur de la salle
  sync(room) {
    if (!room || !Voice.ok()) return Voice.stop(true);
    const ids = new Set(room.players.map(p => p.id).filter(id => id !== Net.id));
    for (const id of [...Voice.pcs.keys()]) if (!ids.has(id)) Voice.drop(id);
    for (const id of ids) if (!Voice.pcs.has(id)) Voice.peer(id);
  },
  peer(id) {
    const pc = new RTCPeerConnection({ iceServers: Voice.ICE }), p = { pc, id, q: [], tx: null, el: null };
    Voice.pcs.set(id, p);
    pc.onicecandidate = e => { if (e.candidate) Net.send({ t: 'rtc', to: id, d: { ice: e.candidate.toJSON() } }); };
    pc.ontrack = e => {
      const st = e.streams[0] || new MediaStream([e.track]);
      if (!p.el) { p.el = new Audio(); p.el.autoplay = true; p.el.playsInline = true; p.el.muted = Voice.deaf; }
      p.el.srcObject = st; p.el.play().catch(() => {}); Voice.meter(id, st);
    };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && Net.id < id) pc.restartIce?.(); };
    // le joueur au plus petit numéro fait l'offre : pas de collision
    if (Net.id < id) {
      p.tx = pc.addTransceiver('audio', { direction: 'sendrecv' }); Voice.attach(p);
      pc.onnegotiationneeded = async () => { try { await pc.setLocalDescription(await pc.createOffer()); Net.send({ t: 'rtc', to: id, d: { sdp: pc.localDescription.toJSON() } }); } catch (e) { /* réessai au prochain état */ } };
    }
    return p;
  },
  async signal(m) {
    const p = Voice.pcs.get(m.f) || (Net.room && Net.room.players.some(x => x.id === m.f) ? Voice.peer(m.f) : null); if (!p) return;
    const { pc } = p, d = m.d;
    try {
      if (d.sdp) {
        await pc.setRemoteDescription(d.sdp);
        if (d.sdp.type === 'offer') {
          p.tx = pc.getTransceivers().find(t => t.receiver.track && t.receiver.track.kind === 'audio') || p.tx;
          if (p.tx) p.tx.direction = 'sendrecv'; Voice.attach(p);
          await pc.setLocalDescription(await pc.createAnswer()); Net.send({ t: 'rtc', to: m.f, d: { sdp: pc.localDescription.toJSON() } });
        }
        for (const c of p.q.splice(0)) await pc.addIceCandidate(c).catch(() => {});
      } else if (d.ice) { if (pc.remoteDescription) await pc.addIceCandidate(d.ice).catch(() => {}); else p.q.push(d.ice); }
    } catch (e) { /* message ignoré */ }
  },
  // niveau sonore : pour afficher qui parle
  meter(id, st) {
    const ac = Voice.ctx(); if (!ac) return;
    try { const an = ac.createAnalyser(); an.fftSize = 256; ac.createMediaStreamSource(st).connect(an); Voice.lvl.set(id, { an, buf: new Uint8Array(an.fftSize), v: 0 }); } catch (e) { /* navigateur sans analyse */ }
  },
  talking(id) {
    const L = Voice.lvl.get(id); if (!L) return false;
    if (id === 0 && (Voice.muted || !Voice.mic)) return false;
    L.an.getByteTimeDomainData(L.buf); let s = 0; for (const b of L.buf) s += (b - 128) * (b - 128);
    L.v = Math.max(Math.sqrt(s / L.buf.length), L.v * .9); return L.v > 6;
  },
  drop(id) { const p = Voice.pcs.get(id); if (!p) return; try { p.pc.close(); } catch (e) { /* déjà fermée */ } if (p.el) p.el.srcObject = null; Voice.pcs.delete(id); Voice.lvl.delete(id); },
  stop(keepMic) { for (const id of [...Voice.pcs.keys()]) Voice.drop(id); if (!keepMic && Voice.mic) { for (const t of Voice.mic.getTracks()) t.stop(); Voice.mic = null; Voice.on = false; Voice.lvl.delete(0); } },
};
