/* ============================================================
   render.js : moteur 3D WebGL2 écrit à la main.
   Ombres portées, HDR + MSAA, neige, ciel, traces, particules, post-traitement.
   ============================================================ */
/* ---------- petites matrices 4x4 (colonnes) ---------- */
const M4 = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  basis: (x, y, z, p) => new Float32Array([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, p[0], p[1], p[2], 1]),
  rx(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); },
  ry(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); },
  rz(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); },
  tr: (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]),
  persp(f, a, n, r) { const t = 1 / Math.tan(f / 2); return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]); },
  ortho: (w, h, n, f) => new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]),
  look(e, f, up) { const r = V3.n(V3.x(f, up)), u = V3.x(r, f); return new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -V3.d(r, e), -V3.d(u, e), V3.d(f, e), 1]); },
};
const V3 = { x: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], d: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  n: a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, s: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], a: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k] };

/* ---------- constructeur de maillages à facettes ---------- */
class Mesh {
  constructor() { this.v = []; }
  tri(a, b, c, k, e = 0) { const n = V3.n(V3.x(V3.s(b, a), V3.s(c, a))); for (const p of [a, b, c]) this.v.push(...p, ...n, ...k, e); return this; }
  quad(a, b, c, d, k, e) { return this.tri(a, b, c, k, e).tri(a, c, d, k, e); }
  box(c, s, k, rot = 0, e = 0) {
    const C = Math.cos(rot), S = Math.sin(rot), P = (x, y, z) => { x *= s[0] / 2; z *= s[2] / 2; return [c[0] + x * C + z * S, c[1] + y * s[1] / 2, c[2] - x * S + z * C]; };
    const A = P(-1, -1, -1), B = P(1, -1, -1), D = P(1, -1, 1), E = P(-1, -1, 1), F = P(-1, 1, -1), G = P(1, 1, -1), H = P(1, 1, 1), I = P(-1, 1, 1);
    return this.quad(A, F, G, B, k, e).quad(D, H, I, E, k, e).quad(E, I, F, A, k, e).quad(B, G, H, D, k, e).quad(F, I, H, G, k, e).quad(A, B, D, E, k, e);
  }
  beam(a, b, r, k, n = 6, e = 0, r2 = r) {
    const d = V3.n(V3.s(b, a)), x = V3.n(V3.x(d, Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), y = V3.x(d, x), P = (o, R, i) => { const t = i / n * TAU; return V3.a(V3.a(o, x, Math.cos(t) * R), y, Math.sin(t) * R); };
    for (let i = 0; i < n; i++) { this.quad(P(a, r, i), P(a, r, i + 1), P(b, r2, i + 1), P(b, r2, i), k, e); this.tri(b, P(b, r2, i), P(b, r2, i + 1), k, e); } return this;
  }
}

/* ---------- shaders ---------- */
const COMMON = `#version 300 es
precision highp float; precision highp sampler2DShadow;
uniform vec3 uCam,uSun,uSunC,uAmb,uFog; uniform float uFogD,uT,uNight; uniform mat4 uVP,uL; uniform vec3 uLamp[6]; uniform sampler2DShadow uSh;
float h2(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
`;
const LIGHT = `
float shadow(vec3 p,vec3 n){ vec4 q=uL*vec4(p+n*.09,1.); vec3 s=q.xyz*.5+.5; float ed=max(abs(q.x),abs(q.y)); if(ed>.98||s.z>1.) return 1.;
  float a=0.; for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) a+=texture(uSh,vec3(s.xy+vec2(i,j)/2048.*1.2,s.z-.0012)); return mix(a/9.,1.,smoothstep(.8,.98,ed)); }
vec3 lamps(vec3 p,vec3 n){ vec3 c=vec3(0.); if(uNight<.5) return c; for(int i=0;i<6;i++){ vec3 d=uLamp[i]-p; float l=length(d); c+=vec3(1.5,1.12,.66)*max(dot(n,d/l)*.8+.2,0.)*26./(16.+l*l)*smoothstep(46.,20.,l); } return c; }
vec3 fog(vec3 c,vec3 p){ vec3 v=p-uCam; float d=length(v); float f=1.-exp(-pow(d/uFogD,1.5)); vec3 fc=uFog+uSunC*.32*pow(max(dot(v/d,uSun),0.),6.)*(1.-uNight); return mix(c,fc,f); }
`;
const SH = {
  obj: [COMMON + `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aC;layout(location=3) in vec4 iT;layout(location=4) in vec2 iR;
uniform mat4 uM; out vec3 p,n,lp; out vec4 c;
void main(){ lp=aP; float C=cos(iR.x),S=sin(iR.x); mat3 R=mat3(C,0.,-S,0.,1.,0.,S,0.,C); vec4 w=uM*vec4(R*aP*iT.w+iT.xyz,1.); p=w.xyz; mat3 m3=mat3(uM); n=m3*((R*aN)/vec3(dot(m3[0],m3[0]),dot(m3[1],m3[1]),dot(m3[2],m3[2]))); c=vec4(aC.rgb*(1.+iR.y),aC.a); gl_Position=uVP*w; }`,
  COMMON + LIGHT + `in vec3 p,n,lp; in vec4 c; uniform vec4 uTint; out vec4 o;
void main(){  vec3 N=normalize(n),V=normalize(uCam-p); if(dot(N,V)<0.&&uTint.a<.5) N=-N; vec3 al=c.rgb*uTint.rgb;
  if(uTint.a>.5&&uTint.a<1.5){ // tissu : plis et trame
    vec2 w=vec2(atan(lp.x,lp.z)*1.6,lp.y*5.); float f0=n2(w*1.7+al.xy*20.),f1=n2(w*1.7+vec2(.18,0.)+al.xy*20.),f2=n2(w*1.7+vec2(0.,.18)+al.xy*20.); N=normalize(N+(vec3(f0-f1)*vec3(1.,0.,-1.)+vec3(0.,f0-f2,0.))*.75*smoothstep(0.,.25,1.-abs(N.y))); al*=.91+.16*f0; }
  float fill=uTint.a>.5?uNight:0.; float nl=max(dot(N,uSun),0.); float s=nl>0.?shadow(p,N):0.;
  vec3 col=al*(uSunC*nl*s+uAmb*(.62+.38*N.y)+lamps(p,N)+fill*vec3(.34,.38,.52)*(.4+.6*max(dot(N,V),0.))); float fr=pow(1.-max(dot(N,V),0.),3.); col+=(uAmb*.45+uSunC*.12*s)*fr*(.3+al);
  if(uTint.a>1.5){ vec3 R=reflect(-V,N); col+=uSunC*s*pow(max(dot(reflect(-uSun,N),V),0.),60.)*.9+(uAmb*.5+uFog*.12)*smoothstep(-.1,.7,R.y)*.22; } else if(uTint.a>.5) col+=uSunC*s*pow(max(dot(reflect(-uSun,N),V),0.),12.)*.07;
  col=mix(col,c.rgb*(1.6+1.2*uNight),c.a); o=vec4(fog(col,p),1.); }`],
  ter: [COMMON + `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aU; out vec3 p,n; out vec2 u; void main(){p=aP;n=aN;u=aU;gl_Position=uVP*vec4(aP,1.);}`,
  COMMON + LIGHT + `in vec3 p,n; in vec2 u; uniform vec3 uRock; uniform float uRk; uniform vec4 uMud[16],uPit[10]; uniform int uNm,uNp; out vec4 o;
void main(){ vec3 N=normalize(n); float D=length(p-uCam),e=abs(u.x)-u.y,on=smoothstep(1.,-1.,e); float near=smoothstep(70.,8.,D);
  // relief fin : neige damée sur la piste, poudreuse dehors
  vec2 q=p.xz; float a=n2(q*1.7),b=n2(q*1.7+vec2(.25,0.)),c=n2(q*1.7+vec2(0.,.25)); vec3 m=N+vec3(a-b,0.,a-c)*(.55+.5*(1.-on))*near;
  float g=n2(q*.16),g1=n2(q*.16+vec2(.12,0.)),g2=n2(q*.16+vec2(0.,.12)); m+=vec3(g-g1,0.,g-g2)*.9;
  float fw=fwidth(u.x*16.); m.x+=cos(u.x*16.)*.16*on*smoothstep(2.4,.5,fw)*step(.3,n2(vec2(u.x*.13,p.z*.013))); N=normalize(m);
  float nl=dot(N,uSun); float s=shadow(p,normalize(n)); float lit=max(nl*.86+.14,0.);
  vec3 al=mix(vec3(.90,.94,1.),vec3(.97,.97,.98),a*.5+.25);
  float st=smoothstep(.80,.66,normalize(n).y+(n2(q*.22)-.5)*.22)*step(2.,e)*uRk; // parois rocheuses
  float ly=n2(vec2(p.y*.55+n2(q*.1)*3.,q.x*.03)); al=mix(al,uRock*(.55+.8*ly),st);
  // boue : flaques brunes et luisantes aux bords irréguliers
  float mu=0.; for(int i=0;i<16;i++){ if(i>=uNm) break; vec4 M=uMud[i]; float t=(p.z-M.x)/M.y; if(t<-.1||t>1.1) continue; float ed=M.w*.5*(1.-.25*pow(abs(t*2.-1.),4.))-abs(u.x-M.z)+(n2(q*.6)-.5)*1.6; mu=max(mu,smoothstep(-.3,.6,ed)*smoothstep(-.05,.04,t)*smoothstep(1.05,.96,t)); }
  if(mu>0.){ float bl=n2(q*2.3)*.6+n2(q*7.)*.4; al=mix(al,mix(vec3(.20,.13,.07),vec3(.36,.25,.14),bl),mu); N=normalize(mix(N,normalize(n),mu*.7)); }
  // crevasse : parois de glace bleue, de plus en plus sombre vers le fond
  float pv=0.; for(int i=0;i<10;i++){ if(i>=uNp) break; vec4 Q=uPit[i]; if(p.z>Q.x-.6&&p.z<Q.y+.6){ pv=max(pv,smoothstep(.3,1.2,Q.w-p.y)*(.35+.65*smoothstep(1.,8.,Q.w-p.y))); } }
  if(pv>0.){ float cr=n2(vec2(p.x*.35+p.z,p.y*1.6))*.6+n2(vec2(p.x*1.7,p.y*4.))*.4; al=mix(al,mix(vec3(.62,.86,.98),vec3(.05,.20,.42),smoothstep(.35,1.,pv))*(.75+.5*cr),smoothstep(0.,.35,pv)); }
  vec3 col=al*(uSunC*lit*s+uAmb*(.55+.3*N.y)+lamps(p,N));
  if(mu>0.){ vec3 R2=reflect(-normalize(uCam-p),normalize(n)); col+=mu*(uSunC*s*pow(max(dot(R2,uSun),0.),40.)*.8+uAmb*.08); }
  col+=al*vec3(.02,.07,.16)*(1.-s*max(nl,0.))*(1.-uNight)*(1.-st);                 // ombres bleutées de la neige
  float dye=smoothstep(.16,.08,abs(abs(u.x)-u.y+.7))*step(.22,fract(p.z*.16)); col=mix(col,vec3(.05,.24,.82)*(uSunC*lit*s+uAmb),dye*.75*smoothstep(160.,40.,D));
  vec2 sp=floor(p.xz*26.); float k=h2(sp); vec3 V=normalize(uCam-p); float gl=step(.985,k)*pow(abs(sin(k*900.+dot(V,vec3(37.,11.,29.))*3.)),22.); col+=uSunC*gl*2.6*s*smoothstep(26.,4.,D)*(1.-st);
  o=vec4(fog(col,p),1.); }`],
  sha: [`#version 300 es
precision highp float; layout(location=0) in vec3 aP;layout(location=3) in vec4 iT;layout(location=4) in vec2 iR; uniform mat4 uM,uL;
void main(){ float C=cos(iR.x),S=sin(iR.x); gl_Position=uL*uM*vec4(mat3(C,0.,-S,0.,1.,0.,S,0.,C)*aP*iT.w+iT.xyz,1.); }`, `#version 300 es
precision mediump float; void main(){}`],
  sky: [`#version 300 es
precision highp float; out vec2 q; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); q=p*2.-1.; gl_Position=vec4(q,.99999,1.); }`,
  COMMON + `in vec2 q; out vec4 o; uniform vec3 uF,uR,uU,uTop,uHor; uniform vec2 uTan; uniform float uStorm;
float fb(vec2 p){return n2(p)*.5+n2(p*2.03+3.)*.27+n2(p*4.1+7.)*.15+n2(p*8.3)*.08;}
void main(){ vec3 d=normalize(uF+uR*q.x*uTan.x+uU*q.y*uTan.y); float y=d.y; float az=atan(d.x,d.z);
  vec3 c=mix(uHor,uTop,pow(clamp(y*1.7+.06,0.,1.),.55)); float sd=max(dot(d,uSun),0.);
  if(uNight<.5){ c+=uSunC*(pow(sd,900.)*14.+pow(sd,60.)*.35+pow(sd,7.)*.16)*(1.-uStorm*.8); }
  else { vec2 g=vec2(az*60.,y*70.); float h=h2(floor(g)); c+=vec3(.8,.9,1.2)*smoothstep(.16,.0,length(fract(g)-.5))*step(.93,h)*(.6+.4*sin(uT*2.+h*80.))*smoothstep(.04,.3,y);
    float md=length(d-uSun); c+=vec3(1.,1.05,1.2)*(smoothstep(.042,.038,md)*1.7+exp(-md*9.)*.2);
    for(int i=0;i<3;i++){ float k=float(i); float b=.34+.1*k+.07*sin(az*3.+uT*.08+k*2.)+.03*sin(az*9.-uT*.2); float a=smoothstep(-.012,.03,y-b)*exp(-max(0.,y-b)*9.)*(.35+.65*n2(vec2(az*34.+uT*.35,k*9.))); c+=mix(vec3(.08,.95,.55),vec3(.5,.2,.95),clamp((y-b)*5.,0.,1.))*a*.6; } }
  if(y>.0){ vec2 cp=d.xz/(y+.16)*1.25+uT*.006; float cl=smoothstep(.56-.26*uStorm,.86,fb(cp)); float cs=smoothstep(.45,.9,fb(cp+uSun.xz*.14)); c=mix(c,mix(uHor*1.08+uSunC*.16,uTop*.75+uHor*.3,cs),cl*smoothstep(.02,.2,y)*(uNight>.5?.25:.8)); }
  c=mix(c,uFog+uSunC*.3*pow(sd,6.)*(1.-uNight),smoothstep(.03,-.1,y)); o=vec4(c,1.); }`],
  rib: [COMMON + `layout(location=0) in vec3 aP;layout(location=1) in vec2 aU;layout(location=2) in vec4 aC; out vec2 u; out vec4 c; out vec3 p; void main(){u=aU;c=aC;p=aP;gl_Position=uVP*vec4(aP,1.);gl_Position.z-=.0006*gl_Position.w;}`,
  COMMON + LIGHT + `in vec2 u; in vec4 c; in vec3 p; out vec4 o;
void main(){ float x=abs(u.x),D=length(p-uCam); if(c.a>1.5){ float v=fract(u.y*.42+x*.55-uT*1.9),ar=smoothstep(.40,.46,v)*smoothstep(.98,.92,v)*smoothstep(.86,.80,x),ed2=smoothstep(.88,.91,x); vec3 k2=c.rgb*(1.5+.9*uNight); o=vec4(mix(c.rgb*.25+uAmb*.3,k2,max(ar,ed2)),max(max(ar,ed2),.42)*smoothstep(330.,220.,D)); return; } if(c.a<.5){ float a=smoothstep(1.,.55,x)*.5; vec3 k=uAmb*vec3(.62,.72,.9)+uSunC*.22; o=vec4(fog(k,p),a*smoothstep(130.,40.,D)); return; }
  float ed=smoothstep(.72,.84,x)*smoothstep(1.,.93,x); float ch=smoothstep(.42,.5,abs(fract(u.y*.16-x*.35-uT*1.4)-.5)+.02); vec3 ice=mix(vec3(.42,.78,.98),c.rgb,.25)*(uSunC*.55+uAmb*1.1);
  vec3 k=mix(ice,c.rgb*1.5+.25,max(ed,ch*.5*step(x,.7))); float a=max(ed,max(.62*smoothstep(1.,.9,x),ch*.5)); o=vec4(mix(fog(k,p),k,.35),a*smoothstep(240.,120.,D)); }`],
  par: [COMMON + `layout(location=0) in vec4 iP;layout(location=1) in vec2 iA; uniform vec3 uR,uU; out vec2 q; out float a,h; out vec3 p;
void main(){ q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; p=iP.xyz+(uR*q.x+uU*q.y)*iP.w; a=iA.x;h=iA.y; gl_Position=uVP*vec4(p,1.); }`,
  COMMON + LIGHT + `in vec2 q; in float a,h; in vec3 p; out vec4 o; void main(){ float r=length(q); float s=smoothstep(1.,.25,r+(h>1.5&&h<2.5?n2(q*2.4+p.xz*.2)*.6:0.)); if(s*a<.01) discard; vec3 c=h>3.5?vec3(.23,.15,.08)*(uSunC*.7+uAmb*1.2):h>2.5?vec3(.35,3.,1.5):h>.5&&h<1.5?vec3(3.,1.7,.5):(uSunC*(.55+.2*q.y)+uAmb*.95+lamps(p,vec3(0.,1.,0.))*.6)*.96; if(h>1.5&&h<2.5){ float b=n2(q*1.9+p.xz*.15)*.5+n2(q*4.3+p.zx*.2)*.3; c*=mix(vec3(.34,.40,.56),vec3(1.12),smoothstep(-.55,.75,q.y*.75+b-.25)); } o=vec4(fog(c,p),s*a); }`],
  fla: [COMMON + `uniform vec3 uV; out float a; void main(){ float i=float(gl_VertexID); vec3 s=fract(sin(vec3(i*12.9898,i*78.233,i*39.425)+1.7)*43758.5453)*vec3(36.,22.,44.); s+=vec3(sin(uT*.7+i)*.7,-uT*(1.6+h2(vec2(i,4.)))*uV.x,-uT*uV.y); vec3 b=vec3(36.,22.,44.); vec3 p=mod(s-uCam,b)-b*.5+uCam; gl_Position=uVP*vec4(p,1.); float w=gl_Position.w; gl_PointSize=clamp(uV.z/w,1.,9.); a=smoothstep(.6,3.,w)*.75; }`,
  `#version 300 es
precision mediump float; in float a; out vec4 o; void main(){ float r=length(gl_PointCoord-.5); o=vec4(1.,1.,1.,smoothstep(.5,.1,r)*a); }`],
  skin: [COMMON + SKIN_VS, COMMON + LIGHT + SKIN_FS],
  tre: [COMMON + TREE_VS + TREE_MAIN, COMMON + LIGHT + TREE_FS],
  rng: [COMMON + RANGE_VS, COMMON + RANGE_FS],
  tsh: [`#version 300 es
precision highp float; uniform mat4 uL; ${TREE_VS} out vec2 q; void main(){ ${TREE_T} q=aU.xy; gl_Position=uL*vec4(w,1.); }`, `#version 300 es
precision highp float; in vec2 q; uniform sampler2D uTex; void main(){ if(q.x<.88&&texture(uTex,q).a<.4) discard; }`],
  post: [`#version 300 es
precision highp float; out vec2 q; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); q=p; gl_Position=vec4(p*2.-1.,0.,1.); }`, `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform sampler2D uC; uniform float uSpeed,uWhite,uOver,uT2,uMips;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){ vec2 d=q-vec2(.5,.52); float r=length(d*vec2(1.5,1.)); vec3 c=textureLod(uC,q,0.).rgb; float k=uSpeed*smoothstep(.28,.95,r)*.055;
  if(k>.0005){ float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5); for(int i=0;i<9;i++) c+=textureLod(uC,q-d*k*(float(i)+j)*.25,0.).rgb; c/=10.; }
  vec3 b=textureLod(uC,q,3.).rgb*.4+textureLod(uC,q,4.6).rgb*.35+textureLod(uC,q,6.).rgb*.25; c+=max(b-.82,0.)*.5; c=mix(c,b,.05);
  c=aces(c*.74); c=pow(c,vec3(1./1.12)); float l=dot(c,vec3(.3,.6,.1)); c=mix(vec3(l),c,1.34);
  c*=1.-smoothstep(.55,1.25,r)*.28; c+=vec3(1.,.72,.2)*uOver*smoothstep(.55,1.1,r)*.28*(.8+.2*sin(uT2*9.)); c=mix(c,vec3(.95,.97,1.),uWhite*smoothstep(.1,.95,r+uWhite*.3)); o=vec4(c,1.); }`],
};

const View = (() => {
  let holes = { nm: 0, np: 0 }, gl, cv, P = {}, fb = {}, meshes = {}, chunks = [], inst = {}, stat, ribB, parB, gemB, idx, empty, quality = 1, lvl = 0, qMode = 'auto', odd = 0, w = 0, h = 0, hdr = false, built = null, range = null;
  const ID = M4.tr(0, 0, 0), cam = { p: [0, 5, -10], f: [0, 0, 1], yaw: 0, fov: 1.15, up: [0, 1, 0], snap: true, orbit: 0 };
  let VP, LVP, sun, env, R, U;

  function prog(k) {
    const p = gl.createProgram(); SH[k].forEach((s, i) => { const o = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(o, App.touch ? s.replace('for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) a+=texture(uSh,vec3(s.xy+vec2(i,j)/2048.*1.2,s.z-.0012)); return mix(a/9.,', 'for(int i=0;i<2;i++) for(int j=0;j<2;j++) a+=texture(uSh,vec3(s.xy+(vec2(i,j)-.5)/2048.*1.4,s.z-.0012)); return mix(a/4.,') : s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(k + ': ' + gl.getShaderInfoLog(o)); gl.attachShader(p, o); });
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(k + ': ' + gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); } return { p, u };
  }
  const buf = (d, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, use); return b; };
  const attr = (l, n, st, of, div = 0) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, st, of); gl.vertexAttribDivisor(l, div); };
  function upload(m) { const d = new Float32Array(m.v), b = buf(d), vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); attr(0, 3, 40, 0); attr(1, 3, 40, 12); attr(2, 4, 40, 24); gl.bindVertexArray(null); return { vao, b, n: d.length / 10 }; }

  /* ---------- modèles ---------- */
  function models() {
    meshes.flag = [[.05, .25, .85], [.95, .15, .1]].map(c => new Mesh().beam([0, -.3, 0], [0, 2.1, 0], .035, [.95, .85, .2], 5).quad([0, 2.05, 0], [0, 1.3, 0], [.02, 1.35, .85], [.02, 2, .85], c).quad([0, 2.05, 0], [.02, 2, .85], [.02, 1.35, .85], [0, 1.3, 0], c)).map(upload);
    meshes.lamp = upload(new Mesh().beam([0, -1, 0], [0, 7.4, 0], .13, [.15, .18, .26], 6).box([0, 7.5, 0], [1.9, .5, .4], [.18, .2, .3]).box([0, 7.42, 0], [1.6, .34, .6], [1, .82, .48], 0, 1));
    const g = new Mesh(), q = [[.42, 0, 0], [0, 0, .42], [-.42, 0, 0], [0, 0, -.42]]; for (let i = 0; i < 4; i++) { const c = i % 2 ? [.15, .85, 1] : [.5, .97, 1]; g.tri([0, .68, 0], q[(i + 1) % 4], q[i], c, .85); g.tri([0, -.68, 0], q[i], q[(i + 1) % 4], c.map(v => v * .7), .85); } meshes.gem = upload(g);
    // corps : tubes lisses, colorés par hauteur
    const tube = (prof, seg, col = () => [1, 1, 1]) => { const v = []; gridSurf(prof.length - 1, seg, (a, b) => { const [y, r] = prof[Math.round(a * (prof.length - 1))], t = b * TAU; return [Math.cos(t) * r, y, Math.sin(t) * r]; }, (a, b) => col(prof[Math.round(a * (prof.length - 1))][0], b * TAU), v); return upload({ v }); };
    const fine = (pts, n) => Array.from({ length: n + 1 }, (_, k) => { const t = k / n * (pts.length - 1), i = Math.min(pts.length - 2, t | 0), f = t - i, p = j => pts[clamp(j, 0, pts.length - 1)], cr = q => { const a = p(i - 1)[q], b = p(i)[q], c = p(i + 1)[q], d = p(i + 2)[q]; return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); }; return [cr(0), Math.max(0, cr(1))]; });
    meshes.limb = tube(fine([[-.09, 0], [-.06, .62], [.02, .93], [.28, 1.05], [.6, 1], [.94, .88], [1.05, .58], [1.09, 0]], 18), 14);
    // veste : empiècement et fermeture (couleur multipliée par « trim » via un second dessin)
    const body = [[-.03, 0], [-.022, .62], [.0, .95], [.03, 1.10], [.14, 1.07], [.30, .98], [.46, .94], [.64, 1.02], [.80, 1.05], [.90, .90], [.965, .60], [1.015, .42], [1.03, 0]];
    meshes.torso = tube(fine(body, 34), 64, (y, t) => Math.abs(Math.sin(t)) < .02 && Math.cos(t) > 0 ? [.25, .25, .25] : Math.abs(y - .035) < .02 ? [.6, .6, .6] : [1, 1, 1]); meshes.yoke = tube(fine(body, 60).filter(p => p[0] > .70 && p[0] < .99).map(p => [p[0], p[1] * 1.018 + .004]), 64, (y, t) => Math.abs(Math.sin(t)) < .02 && Math.cos(t) > 0 ? [.25, .25, .25] : [1, 1, 1]);
    const sp = []; for (let j = 0; j <= 12; j++) { const t = Math.PI * (1 - j / 12); sp.push([Math.cos(t), Math.sin(t)]); } meshes.ball = tube(sp, 18);
    meshes.boards = new Map(BOARDS.map(b => [b, upload({ v: boardMesh(b) })])); meshes.who = new Map(PEOPLE.map(q => [q, [1, 0].map(hi => ({ head: upload({ v: headMesh(q, hi) }), gear: upload({ v: gearMesh(q, hi) }), gog: q.hat === 'band' && q.hairS === 'curly' ? null : upload({ v: goggleMesh(q, hi) }) }))]));
    // sapins : trois silhouettes, deux niveaux de détail
    const tv = d => { const b = buf(d), vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); attr(0, 3, 36, 0); attr(1, 3, 36, 12); attr(2, 3, 36, 24); gl.bindVertexArray(null); return { vao, b, n: d.length / 9 }; }; meshes.fir = [5, 8].map(k => [tv(firTree(k, 1)), tv(firTree(k, 0))]);
    const bt = branchTexture(); fb.bt = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, fb.bt); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, bt.S, bt.S, 0, gl.RGBA, gl.UNSIGNED_BYTE, bt.data); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }
  /* ---------- une montagne -> GPU ---------- */
  function build(T) {
    if (built === T) return; built = T; const c = T.c;
    for (const k of chunks) { gl.deleteBuffer(k.b); gl.deleteVertexArray(k.vao); } chunks = [];
    for (const k in inst) { gl.deleteBuffer(inst[k].ib); gl.deleteBuffer(inst[k].m.b); } if (stat) gl.deleteBuffer(stat.b);
    const us = [0]; let s = 1.25; for (let u = 0; u < 118;) { u += s; if (u > 27) s *= 1.17; us.push(u); us.unshift(-u); }
    const C = us.length, rows = 28, dz = CHUNK / rows, X0 = -80;
    const hs = [], Nn = Math.ceil((T.N - X0 - 10) / CHUNK), tot = Nn * rows + 3, H = new Float32Array(tot * C), X = new Float32Array(tot * C);
    for (let j = 0; j < tot; j++) { const z = X0 + (j - 1) * dz, m = T.mid(z); for (let i = 0; i < C; i++) { const x = m + us[i]; X[j * C + i] = x; H[j * C + i] = T.ground(x, Math.max(z, 0)) + (z < 0 ? -z * .1 : 0); } }
    if (!idx || idx.C !== C) { const I = []; for (let j = 0; j < rows; j++) for (let i = 0; i < C - 1; i++) { const a = j * C + i, b = a + C; I.push(a, b, a + 1, a + 1, b, b + 1); } idx = { C, n: I.length, b: gl.createBuffer() }; gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx.b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW); }
    for (let k = 0; k < Nn; k++) {
      const v = new Float32Array((rows + 1) * C * 8); let o = 0;
      for (let j = 0; j <= rows; j++) { const J = k * rows + j + 1, z = X0 + (J - 1) * dz, hw = T.half(z); for (let i = 0; i < C; i++) { const q = J * C + i, l = i ? q - 1 : q, r = i < C - 1 ? q + 1 : q, hx = (H[r] - H[l]) / (X[r] - X[l]), sk = (X[q + C] - X[q - C]) / (2 * dz), hz = (H[q + C] - H[q - C]) / (2 * dz) - hx * sk, n = V3.n([-hx, 1, -hz]); v.set([X[q], H[q], z, n[0], n[1], n[2], us[i], hw], o); o += 8; } }
      const b = buf(v), vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); attr(0, 3, 32, 0); attr(1, 3, 32, 12); attr(2, 2, 32, 24); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx.b); gl.bindVertexArray(null); chunks.push({ z: X0 + k * CHUNK, vao, b });
    }
    // instances triées par z : on dessine une plage contiguë
    const mk = (key, mesh, list, tint = 0) => { list = [...list].sort((a, b) => a.z - b.z); const rr = makeRng(3), d = new Float32Array(list.length * 6); list.forEach((t, i) => d.set([t.x, t.y, t.z, t.s || 1, t.rot || 0, (rr() - .5) * tint], i * 6)); inst[key] = { m: mesh, ib: buf(d), z: list.map(t => t.z), n: list.length }; };
    const rockC = c.rock ? (c.storm ? [.30, .31, .35] : [.56, .27, .17]) : [.33, .32, .34]; inst = {};
    mk('p0', { b: null }, T.trees.filter(t => !t.k), 1); mk('p1', { b: null }, T.trees.filter(t => t.k), 1); mk('rk', upload({ v: rockMesh(rockC) }), T.rocks, .3);
    const fl = T.flags.map(f => ({ ...f, rot: f.s > 0 ? Math.PI * .5 : -Math.PI * .5 })); mk('f0', { ...meshes.flag[0], b: null }, fl.filter(f => f.s > 0)); mk('f1', { ...meshes.flag[1], b: null }, fl.filter(f => f.s < 0)); mk('lp', { ...meshes.lamp, b: null }, T.lamps);
    if (!range || range.id !== c.id) { if (range) { gl.deleteBuffer(range.b); gl.deleteBuffer(range.i); gl.deleteVertexArray(range.vao); } const g = rangeMesh(c.seed, c.rock || 0), vao = gl.createVertexArray(), b = buf(g.V); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); attr(0, 3, 24, 0); attr(1, 3, 24, 12); const i = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.I, gl.STATIC_DRAW); gl.bindVertexArray(null); range = { id: c.id, vao, b, i, n: g.I.length }; }
    stat = upload(props(T)); env = { ...c, rockC, sunN: V3.n(c.sun) };
    holes = { m: new Float32Array(64), p: new Float32Array(40), nm: 0, np: 0, all: T };
  }
  function props(T) {
    const m = new Mesh(), c = T.c, RED = [.95, .13, .08], YEL = [1, .78, .06], WH = [.95, .96, 1], WO = [.42, .25, .13], gy = (x, z) => T.ground(x, z);
    for (const q of T.ramps) {                       // tremplins à chevrons
      const S = 14, Cn = 6, pt = (i, j, up = .05) => { const z = q.z + q.l * i / S, x = T.mid(z) + q.u + (j / Cn - .5) * q.w, t = i / S; return [x, gy(x, z) + q.h * t * t * (1.35 - .35 * t) + up, z]; }, dn = p => [p[0], gy(p[0], p[2]) - .5, p[2]];
      for (let i = 0; i < S; i++) { for (let j = 0; j < Cn; j++) { const v = (i - Math.abs(j - 2.5) + 20) | 0, k = i >= S - 1 ? YEL : v % 5 === 0 && i > 2 ? (q.big ? RED : [.08, .36, .95]) : [.80, .91, 1]; m.quad(pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1), k, c.night && k !== RED && i >= S - 1 ? .7 : 0); }
        for (const j of [0, Cn]) { const a = pt(i, j), b = pt(i + 1, j); j ? m.quad(a, b, dn(b), dn(a), [.55, .72, .9]) : m.quad(b, a, dn(a), dn(b), [.55, .72, .9]); } }
      const a = pt(S, 0), b = pt(S, Cn); m.quad(a, dn(a), dn(b), b, q.big ? [.8, .1, .07] : [.06, .25, .7]);
      for (const j of [0, Cn]) { const p = pt(S, j); m.beam(p, [p[0], p[1] + 2.4, p[2]], .05, YEL, 5).quad([p[0], p[1] + 2.4, p[2]], [p[0], p[1] + 1.6, p[2]], [p[0], p[1] + 1.7, p[2] + .9], [p[0], p[1] + 2.3, p[2] + .9], RED); }
    }
    for (const q of T.rails) { const k = q.log ? WO : YEL; let p = null; for (let z = q.z; z <= q.z1 + .1; z += (q.z1 - q.z) / 12) { const x = T.mid(z) + q.u, y = gy(x, z) + q.h - .1, n = [x, y, z]; if (p) m.beam(p, n, q.log ? .26 : .1, k, 8, c.night && !q.log ? .6 : 0); m.beam([x, y, z], [x, y - 1.3, z], .07, [.2, .22, .28], 5); p = n; } }
    for (const q of T.pads) for (const s of [-1, 1]) { const z = q.z + .4, x = T.mid(z) + q.u + s * (q.w / 2 + .55), y = gy(x, z); m.beam([x, y - .4, z], [x, y + 2.6, z], .07, [.10, .12, .15], 8).beam([x, y + .5, z], [x, y + 2.5, z], .105, [.10, 1, .45], 8, .9); }
    for (const q of T.pits) { const z = q.z0 - .3, a = T.mid(z), w = T.half(z); for (const s of [-1, 1]) { const x = a + s * (w + .8), y = gy(x, z); m.beam([x, y - .3, z], [x, y + 2.2, z], .09, [.1, .1, .12], 6); for (let i = 0; i < 4; i++) m.beam([x, y + i * .55, z], [x, y + i * .55 + .5, z], .12, i % 2 ? WH : RED, 6, c.night ? .5 : 0); m.box([x - s * .9, y + 2.1, z], [1.8, .5, .08], [1, .55, .05]); }
      for (let i = 0; i < Math.ceil(w * 2 / 1.2); i++) { const x0 = a - w + i * 1.2, x1 = Math.min(a + w, x0 + 1.2), y0 = gy(x0, z) + .06, y1 = gy(x1, z) + .06; m.quad([x0, y0, z - .5], [x1, y1, z - .5], [x1, y1, z + .1], [x0, y0, z + .1], i % 2 ? WH : RED); } }
    const arch = (z, k) => { const a = T.mid(z), w = T.half(z) + 2; for (const s of [-1, 1]) { const x = a + s * w, y = gy(x, z); m.box([x, y + 3.6, z], [1.5, 9, 1.5], k); m.box([x, y + .9, z], [2.2, 1.8, 2.2], WH); } const y = gy(a, z) + 7.6; m.box([a, y, z], [w * 2 + 1.5, 1.9, 1.3], k);
      for (let i = 0; i < w * 2; i++) for (let j = 0; j < 2; j++) m.box([a - w + .5 + i, y - .4 + j * .8, z - .68], [1, .8, .06], (i + j) % 2 ? WH : [.08, .09, .14]); };
    arch(26, RED); arch(T.len, [.06, .28, .9]);
    // banderoles dans les virages serrés
    for (let z = 120; z < T.len - 40; z += 4) { const b = T.bank[z]; if (Math.abs(b) < .085) continue; const s = b > 0 ? -1 : 1, P = k => { const x = T.mid(k) + s * (T.half(k) + 2.4); return [x, gy(x, k), k]; }, A = P(z), B = P(z + 4), k = (z / 4 | 0) % 2 ? RED : WH, up = p => [p[0], p[1] + 1.25, p[2]]; m.quad(A, B, up(B), up(A), k).quad(A, up(A), up(B), B, k); }
    // remontée mécanique sur un côté
    let pv = null; for (let z = 30; z < T.len + 200; z += 78) { const x = T.mid(z) + T.half(z) + 25, y = gy(x, z), tp = y + 15; m.beam([x, y - 2, z], [x, tp, z], .42, [.32, .37, .45], 8, 0, .26).box([x, tp, z], [6, .45, .7], [.32, .37, .45]);
      const n = [x, tp, z]; if (pv) for (const s of [-2.8, 2.8]) { let o = null; for (let i = 0; i <= 6; i++) { const t = i / 6, p = [lerp(pv[0], n[0], t) + s, lerp(pv[1], n[1], t) - Math.sin(t * Math.PI) * 2.2, lerp(pv[2], n[2], t)]; if (o) m.beam(o, p, .05, [.12, .13, .18], 3); if (i === 3) { m.beam(p, [p[0], p[1] - 2, p[2]], .05, [.2, .2, .25], 4).box([p[0], p[1] - 3, p[2]], [1.9, 2, 2.3], s > 0 ? RED : YEL).box([p[0], p[1] - 2.75, p[2]], [1.96, .85, 1.9], [.1, .16, .26], 0, c.night ? .5 : 0); } o = p; } } pv = n; }
    // chalets
    const rr = makeRng(c.seed); for (let i = 0; i < 11; i++) { const z = i < 4 ? T.len + 50 + i * 32 : rr.range(100, T.len), s = i < 4 ? (i % 2 ? 1 : -1) : rr() < .7 ? -1 : 1, x = T.mid(z) + s * (T.half(z) + 11 + rr() * 5), y = gy(x, z) + 1, rt = rr() - .5, C = Math.cos(rt), S = Math.sin(rt), Q = (a, b, d) => [x + a * C + d * S, y + b, z - a * S + d * C];
      m.box([x, y, z], [7, 5, 6], WO, rt).box([x, y - 2, z], [7.5, 2, 6.5], [.5, .5, .55], rt); for (const t of [-1, 1]) for (const a of [-2, 0, 2]) m.box(Q(a, .6, t * 3.02), [1, 1.1, .1], [1, .72, .3], rt, .85);
      for (const t of [-1, 1]) { m.quad(Q(0, 5.3, -4), Q(0, 5.3, 4), Q(t * 4.6, 2.1, 4), Q(t * 4.6, 2.1, -4), WH); m.tri(Q(0, 5, t * 3), Q(-3.5, 2.5, t * 3), Q(3.5, 2.5, t * 3), WO); } m.box(Q(1.8, 5.2, 1), [.8, 2, .8], [.45, .4, .4], rt); }
    // public à l'arrivée et au départ
    for (let i = 0; i < 190; i++) { const st = i > 140, z = st ? rr.range(14, 60) : T.len - 30 + rr() * 90, s = rr() < .5 ? -1 : 1, x = T.mid(z) + s * (T.half(z) + 3 + rr() * 5), y = gy(x, z), k = [[.95, .2, .12], [.1, .4, .9], [1, .75, .1], [.1, .62, .48], [.9, .9, .92], [.6, .2, .65]][rr() * 6 | 0]; m.box([x, y + .45, z], [.4, .9, .35], [.1, .12, .2], rr() * 3).box([x, y + 1.15, z], [.6, .75, .42], k, rr() * 3).box([x, y + 1.72, z], [.32, .36, .32], [.75, .52, .38], rr() * 3).box([x, y + 1.93, z], [.38, .18, .38], k); if (rr() < .4) m.box([x + .35, y + 1.9, z], [.14, .9, .14], k); }
    // piste de nuit : guirlandes au sol près des bords
    if (c.night) for (let z = 30; z < T.len; z += 5) for (const s of [-1, 1]) { const x = T.mid(z) + s * (T.half(z) + .4); m.box([x, gy(x, z) + .15, z], [.18, .3, .5], s > 0 ? [.1, .6, 1] : [1, .25, .5], 0, 1); }
    return m;
  }

  function init(canvas) {
    cv = canvas; gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!gl) return false;
    hdr = !!gl.getExtension('EXT_color_buffer_float') && !!gl.getExtension('OES_texture_float_linear') || !!gl.getExtension('EXT_color_buffer_half_float');
    for (const k in SH) P[k] = prog(k); empty = gl.createVertexArray(); models();
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 2048, 2048); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    fb.st = t; fb.s = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb.s); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]);
    ribB = { b: buf(40000 * 36, gl.DYNAMIC_DRAW), vao: gl.createVertexArray(), d: new Float32Array(40000 * 9) }; gl.bindVertexArray(ribB.vao); gl.bindBuffer(gl.ARRAY_BUFFER, ribB.b); attr(0, 3, 36, 0); attr(1, 2, 36, 12); attr(2, 4, 36, 20);
    parB = { b: buf(1500 * 24, gl.DYNAMIC_DRAW), vao: gl.createVertexArray(), d: new Float32Array(1500 * 6) }; gl.bindVertexArray(parB.vao); gl.bindBuffer(gl.ARRAY_BUFFER, parB.b); attr(0, 4, 24, 0, 1); attr(1, 2, 24, 16, 1);
    gemB = { b: buf(200 * 24, gl.DYNAMIC_DRAW), d: new Float32Array(200 * 6) }; gl.bindVertexArray(null); gl.enable(gl.DEPTH_TEST); resize(); return true;
  }
  function resize() {
    const W0 = Math.max(320, App.w), H0 = Math.max(200, App.h), ph = Math.min(H0 * Math.min(devicePixelRatio || 1, 3), (App.touch ? (qMode === 'high' ? 1100 : 880) : qMode === 'high' ? 1440 : 1200)) * quality; h = Math.round(ph); w = Math.round(ph * W0 / H0); cv.width = w; cv.height = h;
    for (const k of ['cr', 'dr']) if (fb[k]) gl.deleteRenderbuffer(fb[k]); if (fb.t) gl.deleteTexture(fb.t); if (fb.m) gl.deleteFramebuffer(fb.m); if (fb.r) gl.deleteFramebuffer(fb.r);
    const F = hdr ? (App.touch && gl.getExtension('EXT_color_buffer_float') ? gl.R11F_G11F_B10F : gl.RGBA16F) : gl.RGBA8, sm = Math.min(App.touch ? (lvl > 1 ? 0 : 2) : lvl > 1 ? 2 : 4, gl.getParameter(gl.MAX_SAMPLES)); fb.cr = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, fb.cr); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, sm, F, w, h); fb.dr = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, fb.dr); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, sm, gl.DEPTH_COMPONENT24, w, h);
    fb.m = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb.m); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, fb.cr); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, fb.dr);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && hdr) { hdr = false; return resize(); }
    fb.t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, fb.t); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, F, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    fb.r = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb.r); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fb.t, 0);
  }
  /* Qualité adaptative. On allège d'abord les effets (niveaux 1 et 2), la netteté seulement en dernier.
     Si alléger n'accélère rien (écran bridé à 30 images/s, économie d'énergie), on revient en arrière. */
  const Q = { sum: 0, n: 0, wait: 120, before: 0, undo: null, lock: 0, good: 0, up: 0 }, floorQ = () => ({ high: App.touch ? .8 : .85, auto: App.touch ? .7 : .6, fast: .5 })[qMode];
  const settle = (l, q) => { const r = (l > 1) !== (lvl > 1) || q !== quality; lvl = l; quality = q; Q.sum = Q.n = 0; Q.wait = 40; if (r) resize(); };
  function adapt(ms) {
    if (ms > 90) return; if (Q.wait > 0) { Q.wait--; return; } Q.sum += ms; if (++Q.n < 70) return; const a = Q.sum / Q.n; Q.sum = Q.n = 0;
    if (Q.undo) { const u = Q.undo; Q.undo = null; if (a > Q.before * .94) { Q.lock++; return settle(...u); } }
    if (a > 23 && Q.lock < (App.touch ? 4 : 2)) { const u = [lvl, quality]; Q.good = 0; if (lvl < 2) { Q.before = a; Q.undo = u; settle(lvl + 1, quality); } else if (quality > floorQ() + .01) { Q.before = a; Q.undo = u; settle(lvl, Math.max(floorQ(), quality - .12)); } }
    else if (a < 17.6 && ++Q.good > 8 && Q.up < 1 && quality < 1 && qMode !== 'fast') { Q.up++; Q.good = 0; settle(lvl, Math.min(1, quality + .12)); }
  }
  function setQuality(m) { qMode = m; Object.assign(Q, { sum: 0, n: 0, wait: 120, undo: null, lock: 0, good: 0, up: 0 }); lvl = m === 'fast' ? 2 : App.touch ? 1 : 0; quality = m === 'fast' ? .7 : 1; if (gl) resize(); }

  /* ---------- caméra ---------- */
  function camera(dt, mode) {
    const r = W.me, T = W.T; let f, want, look;
    if (mode === 'face' || mode === 'free') return;
    if (mode === 'pick') { // présentation : de plain-pied ou gros plan, décalée pour laisser la place au menu
      const F = [Math.cos(r.yaw), 0, -Math.sin(r.yaw)], z = cam.zoom = (cam.zoom || 0) + ((W.zoom || 0) - (cam.zoom || 0)) * Math.min(1, dt * 4 + (cam.snap ? 1 : 0)), d = lerp(4.0, 1.75, z), yy = lerp(1.06, 1.80, z), a = Math.sin(W.t * .35) * .22 * (1 - z * .4) + .18, C = Math.cos(a), S = Math.sin(a), D = [F[0] * C + F[2] * S, 0, F[2] * C - F[0] * S]; r.turn = a * .75;
      cam.p = [r.x + D[0] * d, r.y + yy + .10, r.z + D[2] * d]; const rt = V3.x(D.map(v => -v), [0, 1, 0]), sh = (W.side || 0) * d * .29; look = [r.x + rt[0] * sh, r.y + yy, r.z + rt[2] * sh]; cam.p = V3.a(cam.p, rt, sh); cam.f = V3.n(V3.s(look, cam.p)); cam.up = [0, 1, 0]; cam.fov = .62; cam.snap = false; return; }
    if (mode === 'title') { cam.orbit += dt * .16; const a = r.yaw + Math.PI + Math.sin(cam.orbit) * 1.25 + .5, d = 8; want = [r.x + Math.sin(a) * d, r.y + 2.5, r.z + Math.cos(a) * d]; look = [r.x, r.y + 1.5, r.z]; }
    else if (mode === 'end') { cam.orbit += dt * .4; const a = r.yaw + cam.orbit, d = 6; want = [r.x + Math.sin(a) * d, r.y + 2, r.z + Math.cos(a) * d]; look = [r.x, r.y + 1.1, r.z]; }
    else {
      const dy = r.yaw - cam.yaw; cam.yaw += dy * Math.min(1, dt * (r.ground ? 4.6 : 2.4)); const air = r.ground || r.grind ? 0 : Math.min(1, r.airT * 1.6); cam.air = (cam.air || 0) + (air - (cam.air || 0)) * Math.min(1, dt * 3);
      const d = 5.7 + cam.air * 2.6 + r.v * .022, hh = 2.5 + cam.air * 1.4; want = [r.x - Math.sin(cam.yaw) * d, r.y + hh, r.z - Math.cos(cam.yaw) * d]; const sl = T.base(r.z + 14) - T.base(r.z); look = [r.x + Math.sin(cam.yaw) * 7, r.y + 1.35 + sl * .42 * (1 - cam.air * .4), r.z + Math.cos(cam.yaw) * 7];
    }
    want[1] = Math.max(want[1], T.floor(want[0], want[2]) + 1.15);
    const k = cam.snap ? 1 : 1 - Math.exp(-dt * (mode === 'race' ? 17 : 4.5)); cam.p = mode === 'race' && !cam.snap ? [lerp(cam.p[0], want[0], k), lerp(cam.p[1], want[1], 1 - Math.exp(-dt * 13)), want[2] + (cam.p[2] - want[2]) * 0] : [lerp(cam.p[0], want[0], k), lerp(cam.p[1], want[1], k), lerp(cam.p[2], want[2], k)]; if (cam.snap) cam.yaw = r.yaw;
    if (mode !== 'race') cam.p = cam.snap ? want : cam.p.map((v, i) => v + [r.vx, r.vy, r.vz][i] * dt * (1 - k)); cam.p[1] = Math.max(cam.p[1], T.floor(cam.p[0], cam.p[2]) + .8);
    cam.snap = false; f = V3.n(V3.s(look, cam.p)); const s = calm ? 0 : W.shake * .05; cam.f = V3.n([f[0] + Math.sin(W.t * 57) * s, f[1] + Math.cos(W.t * 71) * s, f[2]]);
    const tf = mode === 'race' ? 1.06 + clamp((r.v - 18) / 40, 0, 1) * .42 + (r.boost ? .1 : 0) : .92; cam.fov += (tf - cam.fov) * Math.min(1, dt * 3.5);
    cam.up = V3.n([-(calm ? 0 : r.lean) * .05 * (mode === 'race' ? -Math.cos(cam.yaw) : 0), 1, 0]);
  }

  /* ---------- rider articulé ---------- */
  let cur;
  const part = (m, mat, c, spec = 1) => { if (cur.u.uTint) gl.uniform4f(cur.u.uTint, c[0], c[1], c[2], spec); gl.uniformMatrix4fv(cur.u.uM, false, mat); gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.n); };
  function rider(r) {
    const T = W.T, g = r.ground && !r.grind, sx = Math.sin(r.yaw), cz = Math.cos(r.yaw);
    let up = g ? V3.n([-(T.floor(r.x + .5, r.z) - T.floor(r.x - .5, r.z)), 1, -(T.ground(r.x, r.z + .6) - T.ground(r.x, r.z - .6)) / 1.2]) : V3.n([-sx * clamp(r.vy / 60, -.3, .25) * 1, 1, -cz * clamp(r.vy / 60, -.3, .25)]);
    if (g && T.rampH(r.x, r.z) > .05) up = V3.n([-sx * .35, 1, -cz * .35]);
    const kk = g ? .25 : .12; r.up = V3.n([lerp(r.up[0], up[0], kk), lerp(r.up[1], up[1], kk), lerp(r.up[2], up[2], kk)]);
    const X = V3.n(V3.x(r.up, [sx, 0, cz])), Z = V3.x(X, r.up); let B = M4.basis(X, r.up, Z, [r.x, r.y, r.z]); const tum = r.crash > 0 ? r.crash : 0;
    B = M4.mul(B, M4.rz(-r.lean * .62)); B = M4.mul(B, M4.tr(0, 1, 0)); if (r.flip || tum) B = M4.mul(B, M4.rx(r.flip + (tum ? (1.35 - tum) / 1.35 * TAU * 2 : 0))); if (tum) B = M4.mul(B, M4.rz(Math.sin(tum * 5) * .8)); if (r.spin || r.lean) B = M4.mul(B, M4.ry(r.spin + (g ? r.lean * .3 : 0) + (r.in.d && g ? .9 : 0) + (r.grind ? Math.PI * .5 * Math.min(1, r.grindT * 5) : 0))); B = M4.mul(B, M4.tr(0, -1, 0));
    const S = 1.2; B = M4.mul(B, new Float32Array([S, 0, 0, 0, 0, S, 0, 0, 0, 0, S, 0, 0, 0, 0, 1]));
    const bone = (a, b, ra, c, rz = ra, m = meshes.limb) => { const y = V3.s(b, a), d = V3.n(y), x = V3.n(V3.x(d, Math.abs(d[2]) > .9 ? [1, 0, 0] : [0, 0, 1])), z = V3.x(x, d); part(m, M4.mul(B, M4.basis(x.map(v => v * ra), y, z.map(v => v * rz), a)), c); };
    const ball = (p, s, c) => part(meshes.ball, M4.mul(B, M4.basis([s[0], 0, 0], [0, s[1], 0], [0, 0, s[2]], p)), c);
    const joint = (a, b, l1, l2, pole) => { const d = V3.s(b, a), L = Math.min(Math.hypot(...d), l1 + l2 - .005), n = V3.n(d), A = (l1 * l1 - l2 * l2 + L * L) / (2 * L), H = Math.sqrt(Math.max(0, l1 * l1 - A * A)), pl = V3.n(V3.a(pole, n, -V3.d(pole, n))); return V3.a(V3.a(a, n, A), pl, H); };
    // pose : accroupi, en l'air, grab, équilibre ; « stand » = présentation, planche à la main
    const st = W.pose && r.me, q = r.who, bd = meshes.boards.get(r.bd), far = !st && Math.hypot(r.x - cam.p[0], r.y - cam.p[1], r.z - cam.p[2]) > 17;
    const air = !r.ground && !r.grind ? Math.min(1, r.airT * 4) : 0, gr = r.grabOn ? 1 : 0; r.gp = (r.gp || 0) + (gr - (r.gp || 0)) * .18; r.ap = (r.ap || 0) + (air - (r.ap || 0)) * .15;
    const G0 = st ? 0 : r.gp, cr = st ? 0 : clamp(r.crouch * .9 + r.ap * .45 + G0 * .6 + Math.abs(r.lean) * .35, 0, 1.15), sw = Math.sin(r.ph * 1.7) * (st ? .004 : .015), hipY = (st ? .935 : .87) - cr * .3 + sw, ly = st ? .06 : .1;
    const J = q.jacket, J2 = J.map(v => v * .88), Pn = q.pants, bt = [.035, .035, .042], k = r.grabK, fw = q.f ? .90 : 1;
    const hip = st ? [0, hipY, 0] : [-.12 - cr * .13, hipY, -.02], ch = st ? [.015, hipY + .42, 0] : [.02 + cr * .17, hipY + .42 - cr * .09, .04 + cr * .05], sp = V3.n(V3.s(ch, hip)), nk = V3.a(ch, sp, .125), hd = V3.a(V3.a(nk, sp, .045), [.014 + cr * .02, .102, .0], 1);
    if (st) part(bd, M4.mul(B, M4.mul(M4.tr(.02, .86, .50), new Float32Array([0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1]))), W3, 2); else part(bd, B, W3, 2);
    for (const s of [-1, 1]) { const ft = [0, ly, s * (st ? .13 : .27)], hp = [hip[0], hip[1] - .02, hip[2] + s * .095], kn = joint(hp, ft, .44, .43, [1, .1, s * (st ? .1 : .35)]); bone(hp, kn, (st ? .074 : .098) * fw, Pn, (st ? .088 : .096) * fw); bone(kn, [ft[0], ft[1] + .07, ft[2]], .080, Pn); bone([ft[0] - .08, ly + .01, ft[2]], [ft[0] + .155, ly - .015, ft[2] + s * .02], .058, bt); bone([ft[0], ly, ft[2]], [ft[0], ly + .20, ft[2]], .072, bt); if (!st) bone([ft[0] - .01, ly + .06, ft[2] - .075], [ft[0] - .01, ly + .06, ft[2] + .075], .088, [.10, .10, .11]); }
    ball([hip[0], hip[1] - .035, hip[2]], [st ? .08 : .112, .10, .155 * fw], Pn); const t0 = V3.a(hip, sp, st ? -.235 : -.10), dep = q.f ? .118 : .125, wid = q.f ? .172 : .200; bone(t0, nk, dep, J, wid, meshes.torso); bone(t0, nk, dep * 1.01, q.trim, wid * 1.01, meshes.yoke); ball(V3.a(nk, [-.075, -.02, 0]), [.085, .062, .115], J2);
    const bal = Math.sin(r.ph * 3) * .04, hands = [[.12 + cr * .1 - r.lean * .1, hipY + .2 + r.ap * .3 + bal, .60], [.05 + r.lean * .15, hipY + .24 + r.ap * .38 - bal, -.58]];
    if (st) { hands[0] = [.06, 1.13, .435]; hands[1] = [.07, hipY - .06 + sw, -.275]; }
    if (G0 > .02) { const tg = k === 1 ? [0, .08, .78] : k === 2 ? [0, .08, -.78] : k === 3 ? [-.18, .06, .12] : k === 4 ? [.17, .06, .14] : [.17, .06, -.05], w = k === 2 || k === 0 ? 1 : 0; hands[w] = hands[w].map((v, i) => lerp(v, tg[i], G0)); hands[1 - w] = [lerp(hands[1 - w][0], -.15, G0), lerp(hands[1 - w][1], hipY + .95, G0), hands[1 - w][2] * 1.05]; }
    if (r.punch > 0 && !st) { const k = Math.sin(Math.PI * clamp(1 - r.punch / .32, 0, 1)), tg = r.punchS > 0 ? [.82, hipY + .55, .12] : [-.66, hipY + .5, .1]; hands[0] = hands[0].map((v, i) => lerp(v, tg[i], k)); }
    if (!st && W.state === 'done' && r.me && place() <= 3) { hands[0] = [.1, hipY + 1.15 + bal * 2, .35]; hands[1] = [.1, hipY + 1.15 - bal * 2, -.3]; }
    hands.forEach((hn, i) => { const s = i ? -1 : 1, sh = V3.a(V3.a(ch, sp, .012), [0, 0, s * (wid - .036)]), el0 = V3.s(hn, sh), L = Math.hypot(...el0); if (L > .585) hn = V3.a(sh, el0, .585 / L); const el = joint(sh, hn, .30, .29, [-.7, -.7, s * .35]), fd = V3.n(V3.s(hn, el)); ball(sh, [.064, .062, .064], q.trim); bone(sh, el, .066 * fw, J); bone(el, hn, .054 * fw, J2); bone(V3.a(hn, fd, -.045), V3.a(hn, fd, .02), .056, q.trim); bone(hn, V3.a(hn, fd, .105), .043, bt, .050); });
    // cou, tête, cheveux et couvre-chef
    const L2 = meshes.who.get(q)[far ? 1 : 0], yaw = r.look != null ? r.look : st ? Math.PI / 2 + (r.turn || 0) : W.state === 'done' && r.me ? .9 : .14 + r.lean * -.15, hs = q.f ? .112 : .118, HM = M4.mul(B, M4.mul(M4.tr(...hd), M4.mul(M4.ry(yaw), M4.mul(M4.rx(st ? -.05 + Math.sin(r.ph * .6) * .02 : .05 + cr * .04), new Float32Array([hs, 0, 0, 0, 0, hs, 0, 0, 0, 0, hs, 0, 0, 0, 0, 1])))));
    bone(nk.map((v, i) => v - sp[i] * .03), [hd[0] - .012, hd[1] - .035, hd[2]], .049, q.skin.map(v => v * .9), .052); bone(V3.a(nk, sp, -.035), V3.a(nk, sp, .032), .071, J2, .076);
    if (cur === P.sha) part(L2.head, HM, W3); else heads.push([L2.head, HM, r]); part(L2.gear, HM, W3, q.hat === 'helmet' ? 2 : 1); if (L2.gog) part(L2.gog, HM, W3, 2);
  }
  let heads = [];
  function faces() {
    if (!heads.length) return; setCommon(P.skin); const u = cur.u; for (const [m, M, r] of heads) { const q = r.who, b = (r.ph * .29 + q.skin[0] * 9) % 1; gl.uniformMatrix4fv(u.uM, false, M); gl.uniform3fv(u.uSkin, q.skin); gl.uniform3fv(u.uHair, q.hair); gl.uniform3fv(u.uEye, q.eye); gl.uniform3fv(u.uLip, q.lip); gl.uniform4f(u.uF, q.brow, q.lips, q.beard, q.f); gl.uniform3f(u.uG, W.pose ? Math.sin(r.ph * .5) * .006 : 0, 0, b > .965 && !W.still ? .12 : 1); gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.n); } heads = [];
  }

  /* ---------- boucle de dessin ---------- */
  function setCommon(p) {
    const u = p.u, c = env; gl.useProgram(p.p); cur = p; const f3 = (k, v) => u[k] && gl.uniform3fv(u[k], v); f3('uCam', cam.p); f3('uSun', c.sunN); f3('uSunC', c.sunC); f3('uAmb', c.amb); f3('uFog', c.fog); f3('uR', R); f3('uU', U);
    u.uFogD && gl.uniform1f(u.uFogD, c.storm ? 210 : c.night ? 400 : 470); u.uT && gl.uniform1f(u.uT, W.t % 900); u.uNight && gl.uniform1f(u.uNight, c.night ? 1 : 0); u.uVP && gl.uniformMatrix4fv(u.uVP, false, VP); u.uL && gl.uniformMatrix4fv(u.uL, false, LVP); u.uSh && gl.uniform1i(u.uSh, 1); u.uLamp && gl.uniform3fv(u.uLamp, lampA); u.uM && gl.uniformMatrix4fv(u.uM, false, ID); u.uTint && gl.uniform4f(u.uTint, 1, 1, 1, 0);
  }
  const lampA = new Float32Array(18).fill(9999);
  const lower = (a, z) => { let l = 0, r = a.length; while (l < r) { const m = (l + r) >> 1; a[m] < z ? l = m + 1 : r = m; } return l; };
  function objects(z0, z1, shadow) {
    for (const k in inst) { const q = inst[k]; if (k[0] === 'p' || shadow && k[0] === 'f') continue; const a = lower(q.z, z0), b = lower(q.z, z1); if (b <= a) continue; gl.bindVertexArray(q.m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, q.ib); attr(3, 4, 24, a * 24, 1); attr(4, 2, 24, a * 24 + 16, 1); gl.drawArraysInstanced(gl.TRIANGLES, 0, q.m.n, b - a); }
    gl.vertexAttrib4f(3, 0, 0, 0, 1); gl.vertexAttrib2f(4, 0, 0); gl.bindVertexArray(stat.vao); gl.drawArrays(gl.TRIANGLES, 0, stat.n);
    for (const r of W.riders) if (r.z > z0 && r.z < z1 && (r.me || !W.pose)) rider(r);
  }
  // sapins : détaillés de près, allégés au loin
  function trees(z0, z1, shadow) {
    setCommon(shadow ? P.tsh : P.tre); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fb.bt); gl.uniform1i(cur.u.uTex, 0); if (cur.u.uGreen) { const g = env.tree; gl.uniform3f(cur.u.uGreen, g[0] * 9 + .45, g[1] * 3 + .55, g[2] * 5 + .40); }
    const zc = cam.p[2], near = [115, 70, 45][lvl], cut = shadow ? [[z0, z1, 1]] : [[z0, zc - 60, 1], [Math.max(z0, zc - 60), zc + near, 0], [zc + near, z1, 1]];
    ['p0', 'p1'].forEach((k, i) => { const q = inst[k]; for (const [a0, b0, lod] of cut) { const a = lower(q.z, a0), b = lower(q.z, Math.min(b0, z1)); if (b <= a) continue; const m = meshes.fir[i][lod]; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, q.ib); attr(3, 4, 24, a * 24, 1); attr(4, 2, 24, a * 24 + 16, 1); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, b - a); } });
  }
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function ribbon() {
    const d = ribB.d, T = W.T, z0 = Math.max(0, cam.p[2] - 20 | 0); let n = 0;
    const strip = (o, A, hw, col, a, z1) => { const Y = o.ty || (o.ty = new Float32Array(T.N).fill(NaN)); for (let z = z0; z < z1 && n < 39990; z++) { const x0 = A[z], x1 = A[z + 1]; if (isNaN(x0) || isNaN(x1) || Math.abs(x1 - x0) > 4) continue; if (isNaN(Y[z])) Y[z] = T.floor(x0, z) + .07; if (isNaN(Y[z + 1])) Y[z + 1] = T.floor(x1, z + 1) + .07;
      const P = (x, y, z, s) => { d.set([x + s * hw, y, z, s, z, col[0], col[1], col[2], a], n * 9); n++; }; P(x0, Y[z], z, -1); P(x1, Y[z + 1], z + 1, -1); P(x1, Y[z + 1], z + 1, 1); P(x0, Y[z], z, -1); P(x1, Y[z + 1], z + 1, 1); P(x0, Y[z], z, 1); } };
    for (const r of W.riders) if (r.trail) { if (r.tyT !== r.trail) { r.tyT = r.trail; r.ty = null; } strip(r, r.trail, .2, [0, 0, 0], 0, Math.min(T.N - 2, r.z - 1, z0 + 150)); }
    for (const g of W.grooves) strip(g, g.x, g.me ? 1.05 : .8, g.c, 1, Math.min(T.N - 2, z0 + 260));
    for (const q of T.pads) if (q.z > z0 - 10 && q.z < z0 + 340 && n < 39000) { if (!q.v) { q.v = []; const S = 6, Z = 9, at = (i, j) => { const z = q.z + i / Z * q.l, s = j / S * 2 - 1, x = T.mid(z) + q.u + s * q.w / 2; return [x, T.ground(x, z) + .085, z, s, i / Z * q.l, .12, 1, .48, 2]; }; for (let i = 0; i < Z; i++) for (let j = 0; j < S; j++) q.v.push(...at(i, j), ...at(i + 1, j), ...at(i + 1, j + 1), ...at(i, j), ...at(i + 1, j + 1), ...at(i, j + 1)); } d.set(q.v, n * 9); n += q.v.length / 9; }
    if (!n) return; gl.bindBuffer(gl.ARRAY_BUFFER, ribB.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n * 9); setCommon(P.rib); gl.bindVertexArray(ribB.vao); gl.drawArrays(gl.TRIANGLES, 0, n);
  }
  function particles() {
    const d = parB.d; let n = 0; for (const p of W.parts) { if (n > 900) break; const k = clamp(p.l / p.m, 0, 1); d.set([p.x, p.y, p.z, p.s * (1.9 - k), p.hot ? k : k * .5 * smooth(2.5, 6.5, Math.hypot(p.x - cam.p[0], p.y - cam.p[1], p.z - cam.p[2])), p.hot === 4 ? 4 : p.hot === 2 ? 3 : p.hot ? 1 : 0], n++ * 6); }
    if (W.sliding) for (let i = 0; i < 330; i++) { const a = hash2(i, 1), b = hash2(i, 2), t = (W.t * (.5 + hash2(i, 3) * .6) + hash2(i, 4)) % 1, z = W.slideZ + 5 - b * 46, x = W.T.mid(Math.max(0, z)) + (a - .5) * 62; d.set([x, W.T.ground(x, Math.max(0, z)) + t * (4 + b * 13), z + t * 6, 2.2 + b * 3.6 + t * 2.6, Math.min(1, 1.5 * Math.sin(t * Math.PI)), 2], n++ * 6); }
    if (!n) return; gl.bindBuffer(gl.ARRAY_BUFFER, parB.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n * 6); setCommon(P.par); gl.bindVertexArray(parB.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }
  function frame(dt, ms, mode) {
    adapt(ms); build(W.T); camera(dt, mode); const c = env, T = W.T, me = W.me, asp = w / h;
    const V = M4.look(cam.p, cam.f, cam.up); R = [V[0], V[4], V[8]]; U = [V[1], V[5], V[9]]; VP = M4.mul(M4.persp(cam.fov, asp, .25, 1100), V);
    // ombres : boîte centrée devant le joueur, calée sur les texels
    const sz = 52, ctr = [cam.p[0] + cam.f[0] * 34, cam.p[1] + cam.f[1] * 34 - 3, cam.p[2] + cam.f[2] * 34], LV = M4.look([0, 0, 0], c.sunN.map(v => -v), [0, 1, .01]), tx = sz * 2 / 2048, px = V3.d([LV[0], LV[4], LV[8]], ctr), py = V3.d([LV[1], LV[5], LV[9]], ctr), pz = V3.d([LV[2], LV[6], LV[10]], ctr); LV[12] = -Math.round(px / tx) * tx; LV[13] = -Math.round(py / tx) * tx; LV[14] = -pz; const redo = lvl < (App.touch ? 1 : 2) || !LVP || mode !== 'race' || (odd ^= 1); if (redo) LVP = M4.mul(M4.ortho(sz, sz, -130, 130), LV);
    if (c.night) { const L = T.lamps, i = lower(L.map(q => q.z), cam.p[2] - 15); for (let k = 0; k < 6; k++) { const q = L[i + k]; lampA.set(q ? [q.x - q.s * 1.5, q.y + 7, q.z] : [9999, 9999, 9999], k * 3); } } else lampA.fill(9999);
    gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.CULL_FACE);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
    if (redo) { gl.bindFramebuffer(gl.FRAMEBUFFER, fb.s); gl.viewport(0, 0, 2048, 2048); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); setCommon(P.sha); objects(cam.p[2] - 45, cam.p[2] + 105, true); trees(cam.p[2] - 45, cam.p[2] + 105, true); gl.disable(gl.POLYGON_OFFSET_FILL); }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fb.st);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb.m); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const far = c.storm ? 420 : lvl > 1 ? 520 : 720, fwd = cam.f[2] >= 0, z0 = cam.p[2] - (fwd ? 45 : far * .6), z1 = cam.p[2] + (fwd ? far : 60);
    gl.depthMask(false);
    setCommon(P.sky); gl.depthFunc(gl.LEQUAL); const tf = Math.tan(cam.fov / 2); gl.uniform3fv(cur.u.uF, cam.f); gl.uniform2f(cur.u.uTan, tf * asp, tf); gl.uniform3fv(cur.u.uTop, c.skyT); gl.uniform3fv(cur.u.uHor, c.skyH); gl.uniform1f(cur.u.uStorm, c.storm ? 1 : 0); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true); if (mode !== 'face') { const near = VP; VP = M4.mul(M4.persp(cam.fov, asp, 60, 9000), V); setCommon(P.rng); gl.uniform3f(cur.u.uO, cam.p[0], cam.p[1], cam.p[2]); gl.uniform1f(cur.u.uVis, c.storm ? 1500 : c.night ? 5200 : 6200); gl.uniform3fv(cur.u.uRock, c.rockC.map(v => v * .85)); gl.bindVertexArray(range.vao); gl.drawElements(gl.TRIANGLES, range.n, gl.UNSIGNED_INT, 0); VP = near; gl.clear(gl.DEPTH_BUFFER_BIT); }
    setCommon(P.obj); objects(z0, z1, false); faces(); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); trees(z0, z1, false); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); setCommon(P.obj); gl.vertexAttrib4f(3, 0, 0, 0, 1);
    const gd = gemB.d; let gn = 0; for (const g of T.gems) if (!g.got && g.z > z0 && g.z < cam.p[2] + 190 && gn < 200) gd.set([g.x, g.y + Math.sin(W.t * 3 + g.z) * .12, g.z, 1, W.t * 2.4 + g.z, 0], gn++ * 6);
    if (gn) { gl.bindVertexArray(meshes.gem.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gemB.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, gd, 0, gn * 6); attr(3, 4, 24, 0, 1); attr(4, 2, 24, 16, 1); gl.uniformMatrix4fv(cur.u.uM, false, ID); gl.uniform4f(cur.u.uTint, 1, 1, 1, 0); gl.drawArraysInstanced(gl.TRIANGLES, 0, meshes.gem.n, gn); }
    if (holes.all) { const T = holes.all; holes.nm = 0; holes.np = 0; for (const m of T.mud) if (m.z + m.l > z0 - 20 && m.z < z1 && holes.nm < 16) holes.m.set([m.z, m.l, m.u, m.w], 4 * holes.nm++); for (const q of T.pits) if (q.z1 > z0 - 20 && q.z0 < z1 && holes.np < 10) holes.p.set([q.z0, q.z1, q.d, T.base(q.z0) - 1.5], 4 * holes.np++); }
    setCommon(P.ter); gl.uniform3fv(cur.u.uRock, c.rockC); gl.uniform1f(cur.u.uRk, c.rock || .45); if (cur.u.uNm) { gl.uniform1i(cur.u.uNm, holes.nm); gl.uniform1i(cur.u.uNp, holes.np); if (holes.nm) gl.uniform4fv(cur.u.uMud, holes.m); if (holes.np) gl.uniform4fv(cur.u.uPit, holes.p); } for (const k of chunks) if (k.z + CHUNK > z0 && k.z < z1) { gl.bindVertexArray(k.vao); gl.drawElements(gl.TRIANGLES, idx.n, gl.UNSIGNED_SHORT, 0); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); ribbon(); particles();
    setCommon(P.fla); gl.uniform3f(cur.u.uV, c.storm ? 3 : 1, c.storm ? 9 : .6, h * .045); gl.bindVertexArray(empty); gl.drawArrays(gl.POINTS, 0, c.storm ? 1500 : 420); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb.m); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb.r); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fb.t); gl.generateMipmap(gl.TEXTURE_2D); gl.useProgram(P.post.p); const u = P.post.u, sl = W.sliding && !me.done ? smooth(34, 2, me.z - W.slideZ) : 0;
    gl.uniform1i(u.uC, 0); gl.uniform1f(u.uSpeed, mode === 'race' && !calm && lvl < 1 ? clamp((me.v - 26) / 24, 0, 1) + (me.boost || me.push > 0 ? .35 : 0) : 0); gl.uniform1f(u.uWhite, sl * .8); if (mode !== 'race') gl.uniform1f(u.uWhite, 0); gl.uniform1f(u.uOver, mode === 'race' && me.over > 0 ? 1 : 0); gl.uniform1f(u.uT2, W.t); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST);
  }
  /* portraits des boutons : rendus par le vrai moteur, en plein jour */
  function portraits(size = 200) {
    const k = { riders: W.riders, me: W.me, pose: W.pose, env: null, p: cam.p, f: cam.f, up: cam.up, fov: cam.fov }, T = W.T; build(T); k.env = env; env = { ...env, ...PORTRAIT, sunN: V3.n(PORTRAIT.sun), night: 0, storm: 0 }; W.pose = 'stand'; W.still = 1;
    const out = PEOPLE.map(q => { const r = newRider({ who: q, bd: BOARDS[0], c: BOARDS[0].c, me: 1, ground: false, x: T.mid(20), z: 20, y: T.base(20) + 700, yaw: 0, ph: 1 }); r.turn = .22; W.riders = [r]; W.me = r; cam.p = [r.x + 1.62, r.y + 2.0, r.z - .42]; cam.f = V3.n([-1.62, -.06, .42]); cam.up = [0, 1, 0]; cam.fov = .265; frame(0, 10, 'face'); const c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d').drawImage(cv, (w - h) / 2, 0, h, h, 0, 0, size, size); return c.toDataURL('image/jpeg', .9); });
    env = k.env; W.riders = k.riders; W.me = k.me; W.pose = k.pose; W.still = 0; Object.assign(cam, { p: k.p, f: k.f, up: k.up, fov: k.fov, snap: true }); return out;
  }
  const PORTRAIT = { sun: [.75, .62, -.55], sunC: [1.5, 1.36, 1.16], amb: [.42, .50, .66], fog: [.62, .78, .94], skyT: [.22, .45, .80], skyH: [.62, .80, .96] };
  return { init, resize, frame, cam, camera, portraits, setQuality, get level() { return lvl; }, get quality() { return quality; }, get vp() { return VP; } };
})();
