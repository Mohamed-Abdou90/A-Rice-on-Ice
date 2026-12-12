/* ============================================================
   screen.js : le cadre du jeu.
   Sur téléphone tenu debout, tout le jeu est tourné de 90° :
   il reste toujours en paysage, même si la rotation est bloquée.
   ============================================================ */
const App = {
  el: document.getElementById('app'), w: innerWidth, h: innerHeight, rot: false, touch: matchMedia('(pointer: coarse)').matches,
  fit() {
    const a = document.activeElement; if (this.touch && a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type !== 'checkbox') return false;   // clavier affiché : on ne bouge rien
    const W0 = innerWidth, H0 = innerHeight, rot = this.touch && H0 > W0, w = rot ? H0 : W0, h = rot ? W0 : H0, same = w === this.w && h === this.h && rot === this.rot && this.done;
    Object.assign(this, { w, h, rot, done: true }); const s = this.el.style; s.width = w + 'px'; s.height = h + 'px'; s.transform = rot ? `translateX(${W0}px) rotate(90deg)` : 'none'; this.el.classList.toggle('rot', rot); return !same;
  },
  // déplacement du doigt à l'écran -> déplacement dans le jeu
  turn(dx, dy) { return this.rot ? [dy, -dx] : [dx, dy]; },
  // Android : plein écran et verrouillage en paysage, si le navigateur l'accepte
  async lock() { if (!this.touch) return; try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation.lock('landscape'); } catch (e) { /* la rotation par le jeu suffit */ } },
};
