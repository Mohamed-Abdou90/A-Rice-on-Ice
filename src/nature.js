/* ============================================================
   nature.js : sapins à vraies branches, rochers, massif lointain
   ============================================================ */
/* ---------- texture de branche enneigée, dessinée au démarrage ---------- */
function branchTexture() {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d', { willReadFrequently: true }), r = makeRng(12), B = S * .86; x.lineCap = 'round';
  const needles = (ax, ay, bx, by, len, dens) => { const L = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / L, dy = (by - ay) / L; for (let d = 0; d < L; d += dens) { const px = ax + dx * d, py = ay + dy * d, k = 1 - d / L * .45; for (const s of [-1, 1]) { const a = Math.atan2(dy, dx) + s * (.55 + r() * .5), l = len * k * (.7 + r() * .5), g = 60 + r() * 70 | 0; x.strokeStyle = `rgb(${g * .42 | 0},${g},${g * .50 | 0})`; x.lineWidth = 1.5 + r() * 1.5; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); } } };
  const snow = []; x.strokeStyle = '#3a2a1c'; x.lineWidth = 7; x.beginPath(); x.moveTo(0, S / 2); x.lineTo(B * .95, S / 2); x.stroke();
  for (let i = 0; i < 17; i++) { const t = .02 + i / 17 * .9, px = B * t, l = S * .50 * Math.pow(1 - t, .62) * (.82 + r() * .25) + 14; for (const s of [-1, 1]) { const a = s * (.82 + r() * .22), ex = Math.min(B - 8, px + Math.cos(a) * l), ey = clamp(S / 2 + Math.sin(a) * l, 10, S - 10); x.strokeStyle = '#33271a'; x.lineWidth = 3; x.beginPath(); x.moveTo(px, S / 2); x.lineTo(ex, ey); x.stroke(); needles(px, S / 2, ex, ey, 25, 3.2); snow.push([px, S / 2, ex, ey]); } }
  needles(B * .2, S / 2, B * .97, S / 2, 27, 3);
  for (const q of snow) for (let k = 0; k < 13; k++) { const t = .12 + r() * .80, R = (3 + r() * 10) * (1.15 - t * .5), g = 226 + r() * 29 | 0; x.fillStyle = `rgba(${g - 8},${g - 3},${g},.93)`; x.beginPath(); x.ellipse(lerp(q[0], q[2], t) + (r() - .5) * 9, lerp(q[1], q[3], t) + (r() - .5) * 9, R * 1.35, R * .8, Math.atan2(q[3] - q[1], q[2] - q[0]), 0, TAU); x.fill(); }
  // écorce dans la bande de droite
  for (let i = 0; i < 900; i++) { const g = 34 + r() * 52; x.fillStyle = `rgb(${g * 1.12 | 0},${g * .86 | 0},${g * .66 | 0})`; x.fillRect(S * .885 + r() * S * .115, r() * S, 2 + r() * 5, 10 + r() * 40); }
  const im = x.getImageData(0, 0, S, S), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 12) { d[i] = 62; d[i + 1] = 92; d[i + 2] = 66; } return { S, data: new Uint8Array(d.buffer) };
}
/* ---------- sapin : tronc + verticilles ; 9 réels par sommet (pos, normale, uv, ombre) ---------- */
function firTree(seed, hi) {
  const r = makeRng(seed), v = [], H = 8.3, n = hi ? 15 : 8, P = (p, nn, u, w, ao) => v.push(...p, ...nn, u, w, ao);
  const quad = (a, b, c, d, nn, u0, u1, ao0, ao1) => { P(a, nn, u0, 0, ao0); P(b, nn, u1, 0, ao1); P(c, nn, u1, 1, ao1); P(a, nn, u0, 0, ao0); P(c, nn, u1, 1, ao1); P(d, nn, u0, 1, ao0); };
  const sd = hi ? 7 : 4; for (let i = 0; i < sd; i++) { const a = i / sd * TAU, b = (i + 1) / sd * TAU, A = [Math.cos(a), 0, Math.sin(a)], B = [Math.cos(b), 0, Math.sin(b)], m = (q, R, y) => [q[0] * R, y, q[2] * R], u0 = .90 + .08 * i / sd, u1 = u0 + .08 / sd; for (const [q, y, R, u] of [[A, -.6, .21, u0], [B, -.6, .21, u1], [B, H * .9, .03, u1], [A, -.6, .21, u0], [B, H * .9, .03, u1], [A, H * .9, .03, u0]]) P(m(q, R, y), q, u, clamp(y / H, 0, 1), .5); }
  for (let j = 0; j < n; j++) {
    const t = j / (n - 1), y = lerp(.95, H * .95, Math.pow(t, .94)), L = (Math.pow(1 - t, .86) * 2.05 + .24) * (.9 + r() * .2), k = hi ? (t > .8 ? 4 : 6) : 4, a0 = r() * TAU;
    for (let i = 0; i < k; i++) {
      const a = a0 + (i + (r() - .5) * .5) / k * TAU, dx = Math.cos(a), dz = Math.sin(a), l = L * (.82 + r() * .3), w = l * (hi ? .46 : .62) + .06, tx = -dz, tz = dx, yy = y + (r() - .5) * .22, dr = lerp(.46, .12, t) + r() * .12;
      const at = (f, s, up) => { const D = l * f, py = yy + .10 * l * Math.sin(f * 2.2) - dr * l * f * f; return [dx * D + tx * s * w, py + up * w, dz * D + tz * s * w]; }, nn = V3.n([dx * .62, .75, dz * .62]), sg = hi ? 2 : 1;
      for (let s = 0; s < sg; s++) { const f0 = s / sg, f1 = (s + 1) / sg, o0 = lerp(.30, 1, f0), o1 = lerp(.30, 1, f1), sag = .16; quad(at(f0, -1, -sag), at(f1, -1, -sag), at(f1, 1, -sag), at(f0, 1, -sag), nn, f0 * .86, f1 * .86, o0, o1); if (hi ? i % 2 === 0 : true) quad(at(f0, 0, -.62), at(f1, 0, -.62), at(f1, 0, .42), at(f0, 0, .42), V3.n([dx * .5 + tx * .5, .5, dz * .5 + tz * .5]), f0 * .86, f1 * .86, o0 * .85, o1 * .9); }
    }
  }
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI, c = Math.cos(a) * .24, s = Math.sin(a) * .24; quad([-c, H * .86, -s], [0 - c * .2, H * 1.04, -s * .2], [c * .2, H * 1.04, s * .2], [c, H * .86, s], [0, 1, 0], 0, .84, .8, 1); }
  return new Float32Array(v);
}
/* ---------- rocher déformé, neige sur le dessus ---------- */
function rockMesh(col) {
  const f = (a, b, c) => noise2(a + c * .7 + 20, b - c * .6 + 20), o = gridSurf(20, 26, (j, i) => { const t = j * Math.PI, p = i * TAU, d = [Math.sin(t) * Math.cos(p), Math.cos(t), Math.sin(t) * Math.sin(p)], k = .72 + .42 * Math.abs(f(d[0] * 1.6, d[1] * 1.6, d[2] * 1.6) * 2 - 1) + .20 * f(d[0] * 4, d[1] * 4, d[2] * 4) + .07 * f(d[0] * 11, d[1] * 11, d[2] * 11); return [d[0] * k, d[1] * k * .85 + .3, d[2] * k]; }, () => col);
  for (let i = 0; i < o.length; i += 10) { const s = smooth(.38, .62, o[i + 4] + (noise2(o[i] * 5 + 9, o[i + 2] * 5 + 9) - .5) * .4), g = .55 + .8 * noise2(o[i] * 7 + 30, o[i + 1] * 9 + 30); for (let k = 0; k < 3; k++) o[i + 6 + k] = lerp(col[k] * g, [.90, .93, .97][k], s); } return o;
}
/* ---------- massif lointain : vrai relief sur une grille polaire autour de la caméra ---------- */
function rangeMesh(seed, sharp) {
  const A = 560, R = 120, r0 = 850, r1 = 6800, V = new Float32Array((A + 1) * (R + 1) * 6), Hh = [], P = [];
  // relief « érodé » : crêtes larges, puis arêtes de plus en plus fines concentrées près des sommets
  const ridge = (x, z) => { const qx = x + (noise2(x * 1.3 + 9 + seed, z * 1.3) - .5) * .55 + (noise2(x * 4 + seed, z * 4 + 7) - .5) * .14, qz = z + (noise2(x * 1.3, z * 1.3 + 31 + seed) - .5) * .55 + (noise2(x * 4 + 13, z * 4 + seed) - .5) * .14; let s = 0, a = .56, f = 1, w = 1; for (let o = 0; o < 8; o++) { const c = Math.cos(o * 1.1), q = Math.sin(o * 1.1), n = 1 - Math.abs(noise2((qx * c - qz * q) * f + seed * 3.1 + o * 17 + 99, (qx * q + qz * c) * f + seed * 1.7 + o * 9 + 99) * 2 - 1); s += n * a * w; w = clamp(.25 + n * n * 1.1, 0, 1); a *= .47; f *= 2.03; } return s; };
  for (let j = 0; j <= R; j++) { const r = r0 * Math.pow(r1 / r0, j / R); for (let i = 0; i <= A; i++) { const a = (i % A) / A * TAU, x = Math.sin(a) * r, z = Math.cos(a) * r, e = smooth(r0, 2900, r), h = Math.pow(ridge(x / 1750 + 40, z / 1750 + 40), 1.9) * (960 + sharp * 260) * (.08 + .92 * e) * (1 + .45 * smooth(2600, 6000, r)) - 300 * (1 - e) - 190; P.push([x, h, z]); } }
  const C = A + 1; for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) { const q = j * C + i, l = P[j * C + (i ? i - 1 : A - 1)], r = P[j * C + (i < A ? i + 1 : 1)], d = P[Math.max(0, j - 1) * C + i], u = P[Math.min(R, j + 1) * C + i]; let n = V3.n(V3.x(V3.s(u, d), V3.s(r, l))); if (n[1] < 0) n = n.map(v => -v); V.set([...P[q], ...n], q * 6); }
  const I = new Uint32Array(A * R * 6); let o = 0; for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * C + i, b = a + C; I.set([a, b, a + 1, a + 1, b, b + 1], o); o += 6; } return { V, I };
}
const TREE_VS = `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec3 aU;layout(location=3) in vec4 iT;layout(location=4) in vec2 iR; `;
const TREE_T = `float C=cos(iR.x),S=sin(iR.x); mat3 R=mat3(C,0.,-S,0.,1.,0.,S,0.,C); vec3 w=R*(aP*vec3(1.-.12*iR.y,1.,1.-.12*iR.y))*iT.w+iT.xyz; `;
const TREE_MAIN = `out vec3 p,n; out vec3 u; out float t; void main(){ ${TREE_T} w.xz+=vec2(sin(uT*1.3+iT.x),cos(uT*1.1+iT.z))*.012*aP.y*iT.w; p=w; n=R*aN; u=aU; t=iR.y; gl_Position=uVP*vec4(w,1.); }`;
const TREE_FS = `in vec3 p,n,u; in float t; uniform sampler2D uTex; uniform vec3 uGreen; out vec4 o;
void main(){ float D=length(uCam-p); if(D<7.5&&h2(floor(gl_FragCoord.xy))>smoothstep(3.,7.5,D)) discard; vec4 x=texture(uTex,u.xy); float a=u.x>.88?1.:clamp((x.a-.36)/max(fwidth(x.a),.06)+.5,0.,1.); if(a<.12) discard;
  vec3 k=x.rgb*x.rgb; float sn=smoothstep(.42,.66,k.b); vec3 al=mix(k*uGreen*(1.+t*.8),vec3(.90,.93,.98),sn); if(u.x>.88) al=k*.9; vec3 N=normalize(n),V=normalize(uCam-p); float nl=dot(N,uSun),s=shadow(p,N);
  float ao=u.z*u.z*.75+.25; float tr=pow(max(dot(-V,uSun),0.),3.)*.35*(1.-sn); vec3 c=al*(uSunC*(max(nl*.75+.25,0.)+tr)*s*mix(ao,1.,.3)+uAmb*(.62+.38*N.y)*ao+lamps(p,N)); o=vec4(fog(c,p),a); }`;
const RANGE_VS = `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN; uniform vec3 uO; out vec3 p,n,l; void main(){ l=aP; p=aP+uO; n=aN; gl_Position=uVP*vec4(p,1.); }`;
const RANGE_FS = `in vec3 p,n,l; uniform float uVis; uniform vec3 uRock; out vec4 o;
void main(){ float D=length(l); vec3 N=normalize(n); vec2 q=l.xz; float e1=n2(q*.012),ex=n2(q*.012+vec2(.06,0.)),ez=n2(q*.012+vec2(0.,.06)),f1=n2(q*.04+l.y*.02),fx=n2(q*.04+vec2(.12,0.)+l.y*.02),fz=n2(q*.04+vec2(0.,.12)+l.y*.02); vec3 M=normalize(N+vec3(e1-ex,0.,e1-ez)*3.4+vec3(f1-fx,0.,f1-fz)*1.3*smoothstep(6000.,1200.,D));
  float st=N.y+(f1-.5)*.28+(n2(q*.11)-.5)*.16; float sn=smoothstep(.50,.66,st+smoothstep(0.,900.,l.y)*.07); float ly=n2(vec2(l.y*.045+e1*3.,q.x*.004)); vec3 rk=uRock*(.45+.75*ly)*(.7+.6*f1); vec3 al=mix(rk,vec3(.90,.93,.98),sn);
  float fo=smoothstep(60.,-90.,l.y+(e1-.5)*210.)*smoothstep(.45,.62,N.y); al=mix(al,vec3(.035,.062,.052)+.16*step(.60,n2(q*.16)),fo*.85);
  float nl=max(dot(M,uSun),0.)*smoothstep(-.15,.25,dot(N,uSun)+.1); vec3 c=al*(uSunC*nl*1.05+uAmb*(.50+.35*M.y)); vec3 v=normalize(p-uCam); vec3 fc=uFog+uSunC*.30*pow(max(dot(v,uSun),0.),6.)*(1.-uNight);
  float h=1.-exp(-D/uVis*(1.+1.3*smoothstep(330.,-160.,l.y))); o=vec4(mix(c,mix(fc,uFog*.75+uAmb*.28,.35),clamp(h,0.,1.)),1.); o.rgb=mix(o.rgb,fc,smoothstep(-40.,-190.,l.y)); }`;
