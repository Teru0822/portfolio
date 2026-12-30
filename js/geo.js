/* 島の形状データをつくる。ブラウザと、AOを焼くNodeスクリプトの両方から使う */
const Geo = (function () {
  'use strict';
  /* ---------- math (column-major) ---------- */
  const { sin, cos, PI, hypot, atan2, min, max, abs, random } = Math;
  const clamp = (v, a, b) => max(a, min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ident = () => [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
  function mul(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3];
    return o;
  }
  const T = (x, y, z) => [1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1];
  const S = (x, y = x, z = x) => [x,0,0,0, 0,y,0,0, 0,0,z,0, 0,0,0,1];
  const RY = a => [cos(a),0,-sin(a),0, 0,1,0,0, sin(a),0,cos(a),0, 0,0,0,1];
  const RX = a => [1,0,0,0, 0,cos(a),sin(a),0, 0,-sin(a),cos(a),0, 0,0,0,1];
  const RZ = a => [cos(a),sin(a),0,0, -sin(a),cos(a),0,0, 0,0,1,0, 0,0,0,1];
  const M = (...a) => a.reduce(mul);
  const tp = (m, p) => [m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12], m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13], m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]];
  const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const norm = a => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; };
  const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  function persp(f, asp, n, fr) { const t = 1/Math.tan(f/2); return [t/asp,0,0,0, 0,t,0,0, 0,0,(fr+n)/(n-fr),-1, 0,0,2*fr*n/(n-fr),0]; }
  function ortho(s, n, f) { return [1/s,0,0,0, 0,1/s,0,0, 0,0,-2/(f-n),0, 0,0,-(f+n)/(f-n),1]; }
  function look(e, c) {
    const z = norm(sub(e, c)), x = norm(cross([0,1,0], z)), y = cross(z, x);
    return [x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0, -dot(x,e),-dot(y,e),-dot(z,e),1];
  }
  const hex = h => [(h>>16&255)/255, (h>>8&255)/255, (h&255)/255];
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;

  /* ---------- geometry ---------- */
  const PLAIN = 0, BRICK = 1, STONE = 2, GLOW = 3, GRASS = 4, WOOD = 5, LETTER = 6, GLOSS = 7, LEAF = 8, TILE = 9, CSTONE = 10, PLANK = 11, PANE = 12, CUT = 13;
  const data = [];               // pos3 nor3 col3 mat seed = 11 floats
  let cur = ident();
  const stack = [];
  const at = (m, fn) => { stack.push(cur); cur = mul(cur, m); fn(); cur = stack.pop(); };
  function tri(a, b, c, col, mat = PLAIN, na, nb, nc) {
    a = tp(cur, a); b = tp(cur, b); c = tp(cur, c);
    const f = norm(cross(sub(b, a), sub(c, a)));
    const N = n => { if (!n) return f; const m = cur; return norm([m[0]*n[0]+m[4]*n[1]+m[8]*n[2], m[1]*n[0]+m[5]*n[1]+m[9]*n[2], m[2]*n[0]+m[6]*n[1]+m[10]*n[2]]); };
    const s = clamp((a[1] + 1.5) / 9 * .62 + rnd() * .36, 0, .99);
    [[a, N(na)], [b, N(nb)], [c, N(nc)]].forEach(([p, n]) => data.push(p[0],p[1],p[2], n[0],n[1],n[2], col[0],col[1],col[2], mat, s));
  }
  const quad = (a, b, c, d, col, mat, na, nb, nc, nd) => { tri(a, b, c, col, mat, na, nb, nc); tri(a, c, d, col, mat, na, nc, nd); };
  function box(x, y, z, w, h, d, col, mat, topCol) { // 角を面取りした箱
    const m = Math.min(w, h, d), B = m < .07 ? 0 : clamp(m * .16, .012, .085), H = [w/2, h/2, d/2], C0 = [x, y + h/2, z];
    const P = (s, ax) => s.map((v, i) => C0[i] + v * (H[i] - (i === ax ? 0 : B)));
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      const u = (ax+1)%3, v = (ax+2)%3, c = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([p,q]) => { const o = [0,0,0]; o[ax] = s; o[u] = p; o[v] = q; return P(o, ax); });
      if (s < 0) c.reverse(); const top = ax === 1 && s > 0 && topCol; quad(...c, top ? topCol : col, top ? PLAIN : mat);
    }
    if (!B) return;
    const ax3 = [[1,0,0],[0,1,0],[0,0,1]];
    for (let e = 0; e < 3; e++) { const u = (e+1)%3, v = (e+2)%3; for (const p of [-1,1]) for (const q of [-1,1]) {
      const k = (t, f) => { const o = [0,0,0]; o[e] = t; o[u] = p; o[v] = q; return P(o, f); }, nu = ax3[u].map(t => t*p), nv = ax3[v].map(t => t*q);
      const A = [k(-1,u), k(1,u), k(1,v), k(-1,v)], Nn = [nu, nu, nv, nv]; if (p*q < 0) { A.reverse(); Nn.reverse(); } quad(...A, col, mat, ...Nn);
    } }
    for (const i of [-1,1]) for (const j of [-1,1]) for (const l of [-1,1]) { const o = [i,j,l], A = [P(o,0), P(o,1), P(o,2)], Nn = [[i,0,0],[0,j,0],[0,0,l]]; if (i*j*l < 0) { A.reverse(); Nn.reverse(); } tri(...A, col, mat, ...Nn); }
  }
  function cyl(x, y, z, r0, r1, h, n, col, mat, cap) {
    if (r0 > 1.2 && h < .6 && h > .1) { const b = .05; cyl(x,y,z,r0,r1+b*.2,h-b,23,col,mat,cap); cyl(x,y+h-b,z,r1+b*.2,r1-b,b,23,col,mat,cap); return; }
    n = n < 6 ? 6 : n < 9 ? 12 : n === 23 ? 48 : 22; const sl = (r0 - r1) / h;
    for (let i = 0; i < n; i++) {
      const a = i/n*2*PI, b = (i+1)/n*2*PI, p = (r, t, yy) => [x+cos(t)*r, yy, z-sin(t)*r], N = t => norm([cos(t), sl, -sin(t)]);
      if (r1 > .001) quad(p(r0,a,y),p(r0,b,y),p(r1,b,y+h),p(r1,a,y+h),col,mat,N(a),N(b),N(b),N(a));
      else tri(p(r0,a,y),p(r0,b,y),[x,y+h,z],col,mat,N(a),N(b),N((a+b)/2));
      if (r1 > .001) tri([x,y+h,z],p(r1,a,y+h),p(r1,b,y+h),cap||col,cap?PLAIN:mat);
    }
  }
  function gable(x, y, z, w, h, d, col, wall) {
    const X = x-w/2, x2 = x+w/2, Z = z-d/2, z2 = z+d/2;
    quad([X,y,z2],[x2,y,z2],[x2,y+h,z],[X,y+h,z],col);
    quad([x2,y,Z],[X,y,Z],[X,y+h,z],[x2,y+h,z],col);
    tri([x2,y,z2],[x2,y,Z],[x2,y+h,z],wall||col,wall?BRICK:PLAIN);
    tri([X,y,Z],[X,y,z2],[X,y+h,z],wall||col,wall?BRICK:PLAIN);
  }
  function ball(x, y, z, r, col, sub_ = 1, sy = 1, jit = 0) {
    const t = (1+Math.sqrt(5))/2; sub_ += r > .2 ? 1 : 0;
    let v = [[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(norm);
    let f = [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]].map(i => i.map(k => v[k]));
    for (let s = 0; s < sub_; s++) f = f.flatMap(([a,b,c]) => { const m = (p,q) => norm([p[0]+q[0],p[1]+q[1],p[2]+q[2]]), ab = m(a,b), bc = m(b,c), ca = m(c,a); return [[a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]]; });
    const w = p => { const k = r*(1+jit*sin(p[0]*4.1+p[1]*3.3+p[2]*4.7+x)); return [x+p[0]*k, y+p[1]*k*sy, z+p[2]*k]; }, N = p => norm([p[0], p[1]/sy, p[2]]);
    f.forEach(([a,b,c]) => tri(w(a),w(b),w(c), typeof col === 'function' ? col(a,b,c) : col, PLAIN, N(a), N(b), N(c)));
  }
  /* なめらかにつながる立体。距離関数から表面を起こす (surface nets) */
  const smin = (a, b, k) => { const h = max(k-abs(a-b), 0)/k; return min(a, b)-h*h*k*.25; };
  const cap3 = (p, a, b, r0, r1 = r0) => { const x = p[0]-a[0], y = p[1]-a[1], z = p[2]-a[2], u = b[0]-a[0], v = b[1]-a[1], w = b[2]-a[2], t = clamp((x*u+y*v+z*w)/(u*u+v*v+w*w), 0, 1); return hypot(x-u*t, y-v*t, z-w*t)-(r0+(r1-r0)*t); };
  const ell = (p, c, r) => { const k = hypot((p[0]-c[0])/r[0], (p[1]-c[1])/r[1], (p[2]-c[2])/r[2]); return (k-1)*min(r[0], r[1], r[2]); };
  const rbox = (p, c, h, r) => { const q = [0,1,2].map(i => abs(p[i]-c[i])-h[i]); return hypot(max(q[0],0), max(q[1],0), max(q[2],0))+min(max(q[0],q[1],q[2]),0)-r; };
  function blob(f, lo, hi, s, col, mat = PLAIN) {
    const n = [0,1,2].map(i => Math.ceil((hi[i]-lo[i])/s)+1), X = n[0], XY = n[0]*n[1], g = new Float32Array(XY*n[2]), V = new Map();
    for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < X; i++) g[i+j*X+k*XY] = f([lo[0]+i*s, lo[1]+j*s, lo[2]+k*s]);
    const E = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
    for (let k = 0; k < n[2]-1; k++) for (let j = 0; j < n[1]-1; j++) for (let i = 0; i < X-1; i++) { const b = i+j*X+k*XY, v = [0,1,2,3,4,5,6,7].map(q => g[b+(q&1)+(q>>1&1)*X+(q>>2)*XY]); let c = 0, m = [0,0,0]; for (const [p, q] of E) if (v[p] < 0 !== v[q] < 0) { const t = v[p]/(v[p]-v[q]); c++; for (let a = 0; a < 3; a++) m[a] += (p>>a&1)+((q>>a&1)-(p>>a&1))*t; } if (c) V.set(b, [lo[0]+(i+m[0]/c)*s, lo[1]+(j+m[1]/c)*s, lo[2]+(k+m[2]/c)*s]); }
    const h = s*.5, N = p => norm([0,1,2].map(a => { const u = p.slice(), w = p.slice(); u[a] += h; w[a] -= h; return f(u)-f(w); })), st = [1, X, XY], C1 = typeof col === 'function' ? col : () => col, nm = new Map(), nn = b => { let q = nm.get(b); if (!q) nm.set(b, q = N(V.get(b))); return q; };
    for (const b of V.keys()) for (let a = 0; a < 3; a++) { const u = st[(a+1)%3], w = st[(a+2)%3]; if (g[b] < 0 === g[b+st[a]] < 0) continue; const Q = [b, b-u, b-u-w, b-w]; if (!Q.every(q => V.has(q))) continue; if (g[b] >= 0) Q.reverse(); const P = Q.map(q => V.get(q)); quad(...P, C1(P[0]), mat, ...Q.map(nn)); }
  }
  const parts = {};
  const part = (name, fn) => { const s = data.length/11; cur = ident(); fn(); parts[name] = [s, data.length/11 - s]; };

  /* ---------- palette ---------- */
  const C = {
    skin: hex(0xFFC95A),     grass: hex(0x6FBF4A), grass2: hex(0x5CAB41), sand: hex(0xF2D9A0), rock: hex(0xA08A72), road: hex(0x4B5260), line: hex(0xF7F3E6),
    stone: hex(0xB9B3A6), stoneD: hex(0x8D887E), slate: hex(0x46505F), brick: hex(0xBE5A3A), roof: hex(0x59493F), red: hex(0xD9302C),
    white: hex(0xF6F5F0), glass: hex(0x7FB9DC), wood: hex(0x8A5A34), leaf: hex(0x3E9A48), leaf2: hex(0x2F8451), green: hex(0x1ED24B),
    greenD: hex(0x12913A), black: hex(0x20232B), dark: hex(0x3A0F14), yellow: hex(0xFFC93C), chrome: hex(0xD9DEE3), indigo: hex(0x5B5BD6), navy: hex(0x173A66)
  };
  const R = 16, SEA = -1.15, ROAD = 9.6;
  const rim = a => R * (1 + .055*sin(3*a+1) + .035*sin(5*a+2.4));   // GLSL 側と同じ式
  const pol = (deg, r) => [sin(deg*PI/180)*r, cos(deg*PI/180)*r];

  /* ランドマーク: 角度(手前=0) / 当たり判定半径 / ラベル高さ */
  const LM = [
    { id: 'hf',    deg: 0,    r: 0,    hit: 4.4, top: 9.7 },
    { id: 'gl',    deg: -72,  r: 12.9, hit: 1.9, top: 4.2 },
    { id: 'toku',  deg: -128, r: 13,   hit: 2.7, top: 5.6 },
    { id: 'odd',   deg: 36,   r: 12.9, hit: 1.9, top: 4.0 },
    { id: 'proxi', deg: -26,  r: 13.1, hit: 1.8, top: 3.2 },
    { id: 'ai',    deg: 92,   r: 12.9, hit: 1.5, top: 5.4 }
  ];
  LM.forEach(l => { [l.x, l.z] = pol(l.deg, l.r); });
  const lm = id => LM.find(l => l.id === id);
  const lamps = [], hits = LM.map(l => [l.x, l.z, l.hit]);

  function tree(x, z, s = 1, kind = 0) {
    at(M(T(x, 0, z), S(s)), () => {
      cyl(0, 0, 0, .13, .09, .8, 5, C.wood, WOOD);
      const up = [C.leaf2, C.leaf, hex(0x57B254), hex(0x7CC95A)];
      if (kind) [[.42,.86,.72],[.82,.72,.66],[1.2,.56,.6],[1.56,.4,.62]].forEach(([y,r,h], j) => { const n = 18, tw = j*.35, rr = k => r*(k%2 ? .8 : 1.04), yy = k => y+(k%2 ? .09 : -.03), q = k => { const a = k/n*2*PI+tw; return [cos(a)*rr(k), yy(k), -sin(a)*rr(k)]; }; for (let k = 0; k < n; k++) { const A = q(k), B = q(k+1), nn = v => norm([v[0], r*.75, v[2]]); tri(A, B, [0,y+h,0], up[Math.min(3,j)], LEAF, nn(A), nn(B), nn([(A[0]+B[0])/2,0,(A[2]+B[2])/2])); tri(B, A, [0,y+.16,0], C.leaf2, LEAF); } });
      else { cyl(.05,.55,0,.05,.03,.5,5,C.wood,WOOD); const t0 = x*3+z; ball(0,1.28,0,.6,up[1],1,.92,.1); for (let k = 0; k < 6; k++) { const a = k*PI/3+t0, l = k%2; ball(cos(a)*.42, 1.02+l*.3, sin(a)*.42, .34+.05*l, up[l ? 2 : 0], 1, .9, .1); } ball(.1*cos(t0),1.72,.1*sin(t0),.4,up[3],1,.85,.1); ball(-.2,1.62,.22,.27,up[3],1,.9,.1); }
    });
  }
  function house(x, z, ry, s = 1) {
    at(M(T(x, 0, z), RY(ry), S(s)), () => {
      box(0, 0, 0, 1.7, 1.05, 1.25, C.brick, BRICK);
      gable(0, 1.05, 0, 1.68, .8, 1.24, C.brick, C.brick); const rc = [hex(0x3F6C8F), hex(0x8A3B2E), hex(0x59493F)][Math.abs(Math.round(x*3+z)) % 3], sl = atan2(.8, .62);
      for (const k of [-1,1]) at(M(T(0,1.93,0), k < 0 ? RY(PI) : ident(), RX(sl)), () => box(0, -.09, .52, 2.02, .1, 1.1, rc, TILE)); box(0,1.86,0,2.06,.1,.16,rc,TILE);
      box(0, 0, 0, 1.84, .14, 1.38, C.stone, STONE);
      box(.5, 1.25, -.25, .28, .92, .28, C.brick, BRICK); box(.5, 2.15, -.25, .38, .09, .38, C.stone);
      box(0, .1, .63, .44, .74, .05, C.white); box(0, .1, .655, .33, .66, .05, C.wood, WOOD); box(0, 0, .8, .56, .1, .3, C.stone, STONE); ball(.1,.42,.69,.03,C.yellow,1);
      for (const k of [-.54,.54]) { box(k,.4,.63,.46,.46,.05,C.white); box(k,.44,.65,.37,.37,.04,C.yellow,GLOW); box(k,.44,.665,.035,.37,.04,C.white); box(k,.61,.665,.37,.035,.04,C.white); box(k,.3,.7,.46,.1,.13,C.wood,WOOD); for (const f of [-.14,0,.14]) ball(k+f,.44,.71,.062,[C.red,C.yellow,C.white][Math.round(f*7+1)],0); }
    });
    hits.push([x, z, .95 * s]);
  }
  function lamp(x, z) {
    cyl(x, 0, z, .05, .04, 1.35, 5, C.black); const lampStart = data.length; ball(x, 1.45, z, .15, C.yellow.map(v => v), 2);
    for (let k = lampStart; k < data.length; k += 11) data[k+9] = GLOW;
    lamps.push([x, 1.45, z, 1]);
  }

  part('island', () => {
    const N = 72, rings = [0, .2, .4, .56, .7, .82, .9, .96, 1.02, 1.1], ys = [0,0,0,0,0,0,-.02,-.5,-1.35,-3];
    for (let j = 0; j < rings.length-1; j++) for (let i = 0; i < N; i++) {
      const a = i/N*2*PI, b = (i+1)/N*2*PI;
      const p = (k, t) => { const r = rings[k]*rim(t); return [sin(t)*r, ys[k], cos(t)*r]; };
      const col = j < 6 ? (rnd() > .5 ? C.grass : C.grass2) : j < 8 ? C.sand : C.rock;
      const mt = j < 6 ? GRASS : PLAIN;
      if (j === 0) tri(p(0,a), p(1,a), p(1,b), col, mt);
      else quad(p(j,a), p(j+1,a), p(j+1,b), p(j,b), col, mt);
    }
    // 環状道路と城への道
    for (let i = 0; i < 96; i++) {
      const a = i/96*2*PI, b = (i+1)/96*2*PI, p = (r, t, y) => [sin(t)*r, y, cos(t)*r];
      quad(p(ROAD-1,a,.05), p(ROAD+1,a,.05), p(ROAD+1,b,.05), p(ROAD-1,b,.05), C.road);
      if (i % 2) quad(p(ROAD-.05,a,.09), p(ROAD+.05,a,.09), p(ROAD+.05,b,.09), p(ROAD-.05,b,.09), C.line);
    }
    quad([-.75,.045,4], [.75,.045,4], [.75,.045,8.7], [-.75,.045,8.7], C.stoneD, STONE);
  });

  /* ---------- 石造りの部品 ---------- */
  const flags = [], GOLD = hex(0xD9A441), IRON = hex(0x2B2F36), WALL = hex(0xC6BDAA), TRIM = hex(0xDCD3C0), SLATE = hex(0x4C5F7A);
  const tint = (c, k) => c.map(v => clamp(v*k, 0, 1)), vary = (c, a) => tint(c, 1-a+rnd()*2*a);
  // 回転体。[半径, 高さ] の輪郭を下から順に
  function lathe(x, z, prof, col, mat, n = 32) {
    for (let j = 0; j < prof.length-1; j++) { const [r0,y0] = prof[j], [r1,y1] = prof[j+1], N = t => norm([cos(t)*(y1-y0), r0-r1, -sin(t)*(y1-y0)]), p = (r, t, y) => [x+cos(t)*r, y, z-sin(t)*r];
      for (let i = 0; i < n; i++) { const a = i/n*2*PI, b = (i+1)/n*2*PI, A = p(r0,a,y0), B = p(r0,b,y0), D = p(r1,b,y1), E = p(r1,a,y1); if (r0 < .001) tri(B, D, E, col, mat, N(b), N(b), N(a)); else if (r1 < .001) tri(A, B, D, col, mat, N(a), N(b), N((a+b)/2)); else quad(A, B, D, E, col, mat, N(a), N(b), N(b), N(a)); } }
  }
  function tube(pts, r, col, mat = PLAIN, n = 7) {
    const fr = pts.map((p, i) => { const d = norm(sub(pts[Math.min(i+1, pts.length-1)], pts[Math.max(i-1, 0)])), u = norm(cross(abs(d[1]) > .9 ? [1,0,0] : [0,1,0], d)), v = cross(d, u); return [p, u, v]; });
    for (let i = 0; i < pts.length-1; i++) for (let k = 0; k < n; k++) { const q = (f, t) => [0,1,2].map(a => f[0][a]+(f[1][a]*cos(t)+f[2][a]*sin(t))*r), m = (f, t) => [0,1,2].map(a => f[1][a]*cos(t)+f[2][a]*sin(t)), a = k/n*2*PI, b = (k+1)/n*2*PI, F = fr[i], G = fr[i+1]; quad(q(F,a), q(F,b), q(G,b), q(G,a), col, mat, m(F,a), m(F,b), m(G,b), m(G,a)); }
  }
  // 一枚ずつ重ねたスレート屋根。軒先をわずかに反らせる
  function spire(x, y, z, r, h, J, col = SLATE) {
    const R0 = t => r*((1-t)*.86+.14*Math.pow(1-t, 5)), Y = t => y+h*t; lathe(x, z, [[r*.9,y-.03],[r*.97,y+.01],[r*.55,Y(.36)],[0,Y(.985)]], tint(col,.55), PLAIN, 20); lathe(x, z, [[r*.62,y-.01],[r*.93,y-.035]].reverse(), tint(C.wood,.6), PLAIN, 24);
    for (let j = 0; j < J; j++) { const t0 = j/J, t1 = Math.min(1, (j+1.3)/J), ra = R0(t0)+.022, rb = R0(t1)+.004, n = Math.max(6, Math.round(2*PI*ra/.21)), y0 = Y(t0), y1 = Y(t1), da = 2*PI/n, k0 = .5*(j%2);
      for (let k = 0; k < n; k++) { const a = (k+k0)*da, g = da*.035, lift = rnd()*.012, dy = rnd()*.02, c = vary(col, .16), p = (rr, t, yy) => [x+cos(t)*rr, yy, z-sin(t)*rr], m = a+da/2, N = t => norm([cos(t)*(y1-y0), ra-rb, -sin(t)*(y1-y0)]), rl = ra+lift;
        const A = p(rl,a+g,y0+.04+dy), B = p(rl+.004,a+da*.3,y0+dy), D = p(rl+.004,a+da*.7,y0+dy), E = p(rl,a+da-g,y0+.04+dy), F = p(rb,a+da-g,y1), G = p(rb,a+g,y1), nm = N(m), na = N(a+g), ne = N(a+da-g);
        tri(A,B,G,c,PLAIN,na,nm,na); tri(B,D,G,c,PLAIN,nm,nm,na); tri(D,F,G,c,PLAIN,nm,ne,na); tri(D,E,F,c,PLAIN,nm,ne,ne);
        const q = tint(c,.62), dn = v => [x+(v[0]-x)*.965, v[1]+.012, z+(v[2]-z)*.965]; for (const [u, v] of [[A,B],[B,D],[D,E]]) quad(dn(u),dn(v),v,u,q); } }
    lathe(x, z, [[.075,Y(.93)],[.06,Y(.97)],[.085,Y(.985)],[.03,Y(1.01)],[.075,Y(1.045)],[.075,Y(1.06)],[.025,Y(1.09)],[.012,Y(1.16)],[0,Y(1.2)]], GOLD, GLOSS, 14); return Y(1.16);
  }
  // 塔のてっぺん: 持ち送り、歩廊、狭間
  function crown(x, z, r, y, n, big = 1) {
    for (let k = 0; k < n*2; k++) at(M(T(x,y,z),RY(k/(n*2)*2*PI)), () => { box(0,.0,r+.02,.1*big,.13,.14,TRIM,CUT); box(0,.12,r+.06,.11*big,.12,.22,TRIM,CUT); });
    const o = r+.17; lathe(x, z, [[r,y+.2],[o,y+.23],[o+.03,y+.25],[o+.03,y+.31],[o,y+.33],[o,y+.52]], WALL, CSTONE); lathe(x, z, [[o,y+.52],[o-.15,y+.52]], TRIM, CUT); lathe(x, z, [[o-.15,y+.52],[o-.15,y+.3],[0.01,y+.3]], WALL, CUT, 24);
    for (let k = 0; k < n; k++) at(M(T(x,y+.5,z),RY((k+.5)/n*2*PI)), () => { const w = 2*PI*o/n*.56; box(0,0,o-.08,w,.27,.17,vary(WALL,.06),CUT); box(0,.26,o-.08,w+.05,.06,.22,TRIM,CUT); });
  }
  // アーチ窓。まわりを切り石で囲む
  function lancet(w, h, glass = PANE) {
    const r = w/2, s = h-r, K = 8, pt = k => [cos(k/K*PI)*r, s+sin(k/K*PI)*r]; quad([-r,0,-.015],[r,0,-.015],[r,s,-.015],[-r,s,-.015],C.glass,glass); for (let k = 0; k < K; k++) { const A = pt(k), B = pt(k+1); tri([0,s,-.015],[...A,-.015],[...B,-.015],C.glass,glass); }
    box(0,0,.015,.028,h-.01,.035,IRON); box(0,s*.55,.015,w,.025,.03,IRON); for (const q of [-1,1]) for (let i = 0; i < 3; i++) box(q*(r+(i%2 ? .05 : .065)),s*i/3,.02,(i%2 ? .1 : .13),s/3-.012,.11,vary(TRIM,.05),CUT);
    at(T(0,s,0), () => { for (let k = 0; k < 7; k++) wedge(r, r+(k === 3 ? .16 : .12), k/7*PI+.03, (k+1)/7*PI-.03, -.03, k === 3 ? .1 : .075, vary(TRIM,.06)); });
    box(0,-.1,.05,w+.3,.09,.18,TRIM,CUT);
  }
  // くさび形の迫石
  function wedge(r0, r1, a0, a1, z0, z1, col) { const p = (r, a, z) => [cos(a)*r, sin(a)*r, z], A = p(r0,a0,z1), B = p(r1,a0,z1), D = p(r1,a1,z1), E = p(r0,a1,z1), a = p(r0,a0,z0), b = p(r1,a0,z0), d = p(r1,a1,z0), e = p(r0,a1,z0), i = .014, m = (v, s, t) => { const r = hypot(v[0],v[1]), q = atan2(v[1],v[0]); return p(r+s*i, q+t*i/r, z1+i*.7); }, F = [m(A,1,1), m(B,-1,1), m(D,-1,-1), m(E,1,-1)], O = [A,B,D,E], K = [a,b,d,e]; quad(...F, col, CUT); for (let k = 0; k < 4; k++) { const n = (k+1)%4; quad(O[k],O[n],F[n],F[k],col,CUT); quad(K[k],K[n],O[n],O[k],col,CUT); } }
  // 大きな壁。影の計算が面全体ににじまないよう、細かく分ける
  function mass(x, y, z, w, h, d, col, mat, st = .42) { const P = (o, u, v) => { const n = Math.max(1, Math.round(hypot(...u)/st)), m = Math.max(1, Math.round(hypot(...v)/st)), q = (i, j) => [0,1,2].map(k => o[k]+u[k]*i/n+v[k]*j/m); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) quad(q(i,j),q(i+1,j),q(i+1,j+1),q(i,j+1),col,mat); }, a = x-w/2, b = x+w/2, c = z-d/2, e = z+d/2;
    P([a,y,e],[w,0,0],[0,h,0]); P([b,y,c],[-w,0,0],[0,h,0]); P([b,y,e],[0,0,-d],[0,h,0]); P([a,y,c],[0,0,d],[0,h,0]); P([a,y+h,e],[w,0,0],[0,0,-d]); }
  function slit(h) { box(0,0,-.005,.07,h,.03,IRON); box(0,h*.42,-.004,.2,.06,.03,IRON); for (const q of [-1,1]) for (let i = 0; i < 3; i++) box(q*.12,h*i/3,.005,i === 1 ? .06 : .11,h/3-.01,.05,vary(TRIM,.05),CUT); box(0,h,.01,.32,.09,.07,TRIM,CUT); }
  // 上から吊るした布。縦のひだと裾の切れこみ、金の縁
  function banner(w, h) {
    const X = 14, Y = 10, f = (u, v) => [(u-.5)*w*(1-.05*v), -v*h-(abs(u-.5) < .5 ? (1-abs(u-.5)*2)*.16*w*2*v*v : 0), .05+sin(u*11+v*1.4)*.022*(.4+v)+v*.03], N = (u, v) => norm(cross(sub(f(u+.01,v),f(u-.01,v)), sub(f(u,v-.01),f(u,v+.01))));
    for (let i = 0; i < X; i++) for (let j = 0; j < Y; j++) { const a = i/X, b = (i+1)/X, c = j/Y, d = (j+1)/Y, edge = i === 0 || i === X-1 || j === Y-1, col = edge ? GOLD : C.red; quad(f(a,d),f(b,d),f(b,c),f(a,c),col,PLAIN,N(a,d),N(b,d),N(b,c),N(a,c)); }
    for (const [k, z, c] of [[1,.03,GOLD],[.68,.038,TRIM],[.4,.046,C.red]]) { const o = [0,-h*.42,.075+z*.6], P = [[0,-.27*k],[.17*k,0],[0,.27*k],[-.17*k,0]].map(q => [q[0], o[1]+q[1], .06+z]); quad(...P, c); }
    tube([[-w*.62,.02,.05],[w*.62,.02,.05]], .028, IRON, GLOSS); for (const s of [-1,1]) ball(s*w*.65,.02,.05,.045,GOLD,1); 
  }

  part('castle', () => {
    const w = 2.75, zc = -.5;
    // 石だたみの基壇と階段
    lathe(0, 0, [[4.72,-.05],[4.62,.1],[4.52,.12],[4.44,.27],[4.5,.29],[4.5,.35],[4.42,.37]], WALL, STONE, 48); lathe(0, 0, [[4.42,.37],[.01,.37]], hex(0xAAA08E), STONE, 48);
    for (let i = 0; i < 4; i++) for (let k = -3; k <= 3; k++) box(k*.35,-.03,4.36+i*.2,.342,.36-i*.09,.24,vary(TRIM,.07),CUT);
    for (const s of [-1,1]) { box(s*1.36,-.03,4.6,.24,.5,.86,WALL,CUT); box(s*1.36,.46,4.6,.31,.07,.94,TRIM,CUT); lathe(s*1.36, 4.9, [[.09,.53],[.05,.6],[.13,.7],[.15,.8],[.13,.9],[.06,.98],[0,1]], TRIM, CUT, 16); }
    // 四隅の塔。奥の2本は高くして、輪郭に変化をつける
    for (const [x,z,H,q] of [[-w,-w,5.2,0],[w,-w,5.2,0],[-w,w,4.1,1],[w,w,4.1,1]]) {
      lathe(x, z, [[1.08,-.05],[1.04,.18],[.98,.22],[.86,.85],[.82,.92]], WALL, CSTONE); lathe(x, z, [[.82,.92],[.89,.94],[.89,1.02],[.8,1.05]], TRIM, CUT); lathe(x, z, [[.8,1.05],[.75,H*.62]], WALL, CSTONE); lathe(x, z, [[.75,H*.62],[.82,H*.62+.02],[.82,H*.62+.09],[.745,H*.62+.12]], TRIM, CUT); lathe(x, z, [[.745,H*.62+.12],[.73,H+.25]], WALL, CSTONE);
      crown(x, z, .73, H, 9); lathe(x, z, [[.6,H+.3],[.57,H+1.02]], WALL, CSTONE); lathe(x, z, [[.57,H+.98],[.66,H+1.03],[.66,H+1.1],[.6,H+1.12]], TRIM, CUT); for (let k = 0; k < 6; k++) at(M(T(x,H+.5,z),RY(k/6*2*PI),T(0,0,.578)), () => { box(0,0,0,.13,.32,.03,IRON); box(0,.32,.01,.2,.05,.05,TRIM,CUT); });
      const ty = spire(x, H+1.1, z, .86, 1.75, 11); cyl(x, ty-.1, z, .018, .014, .75, 8, IRON); flags.push([x, ty+.36, z]);
      const out = atan2(x, z), F = q ? 0 : out; for (const a of q ? [x > 0 ? .75 : -.75, x > 0 ? 1.65 : -1.65] : [out-.5, out+.5]) { at(M(T(x,1.55,z),RY(a),T(0,0,.785)), () => slit(.55)); }
      if (!q) at(M(T(x,H*.62+.5,z),RY(F),T(0,0,.775)), () => lancet(.26,.62)); else { at(M(T(x,3.0,z),T(0,0,.775)), () => lancet(.24,.52)); at(M(T(x,2.45,z),T(0,0,.79)), () => banner(.56,1.25)); }
    }
    // 城壁: 走り梁と持ち送り、狭間
    const wall = (m, L) => at(m, () => { mass(0,.3,0,L,2.65,.44,WALL,STONE); box(0,.3,.05,L,.5,.52,WALL,STONE); box(0,.8,.05,L,.07,.56,TRIM,CUT); box(0,2.92,.02,L,.09,.62,TRIM,CUT); const n = Math.round(L/.3); for (let i = 0; i < n; i++) { const x = (i+.5)/n*L-L/2; box(x,2.76,.27,.1,.16,.14,TRIM,CUT); } const k = Math.max(2, Math.round(L/.56)); box(0,3.01,.2,L,.2,.17,WALL,STONE); for (let i = 0; i < k; i++) { const x = (i+.5)/k*L-L/2; box(x,3.19,.2,L/k*.58,.27,.17,vary(WALL,.06),CUT); box(x,3.45,.2,L/k*.58+.05,.06,.23,TRIM,CUT); } });
    const LW = 2*w-1.3; for (const [a, d] of [[PI,w],[PI/2,w],[-PI/2,w]]) { const m = M(RY(a),T(0,0,d-.1)); wall(m, LW); for (const s of [-1.15,0,1.15]) at(M(m,T(s,1.45,.235)), () => slit(.6)); for (const s of [-.58,.58]) at(m, () => { box(s,.3,.36,.26,1.5,.3,WALL,CUT); box(s,1.78,.31,.3,.1,.26,TRIM,CUT); }); }
    // 門楼: 本物のアーチと、両脇の小塔
    const gx = .74, sp = 1.42, zf = 3.34, top = 3.85, hw = 1.22; for (const s of [-1,1]) mass(s*(gx+hw)/2,.3,2.86,hw-gx,top-.3,.96,WALL,STONE); { const K = 16, p = k => [cos(k/K*PI)*gx, sp+sin(k/K*PI)*gx]; for (let k = 0; k < K; k++) { const [ax,ay] = p(k), [bx,by] = p(k+1); const L = [0,.16,.32,.6,1]; for (let i = 0; i < 4; i++) { const f = (y, t) => lerp(y, top, t); quad([bx,f(by,L[i]),zf],[ax,f(ay,L[i]),zf],[ax,f(ay,L[i+1]),zf],[bx,f(by,L[i+1]),zf],WALL,STONE); } quad([ax,ay,zf],[bx,by,zf],[bx,by,2.4],[ax,ay,2.4],tint(WALL,.8),CUT); } box(0,top-.06,2.86,2*hw,.06,.96,WALL,CUT); }
    at(T(0,sp,zf), () => { for (let k = 0; k < 13; k++) { const key = k === 6; wedge(gx-.015, gx+(key ? .36 : k%2 ? .24 : .29), k/13*PI+.01, (k+1)/13*PI-.01, -.05, key ? .14 : .07, vary(TRIM,.08)); } }); for (const s of [-1,1]) { for (let i = 0; i < 4; i++) box(s*(gx+(i%2 ? .09 : .13)),.37+i*.262,zf+.01,i%2 ? .18 : .26,.254,.13,vary(TRIM,.07),CUT); box(s*(gx+.12),sp-.03,zf+.03,.34,.09,.2,TRIM,CUT); }
    // 扉: 鉄帯を打った厚い板
    for (let i = 0; i < 10; i++) { const x = -.675+i*.15, h = sp-.37+Math.sqrt(max(0, gx*gx-x*x)); box(x,.37,2.62,.142,h,.09,vary(hex(0x7A4E2C),.14),WOOD); } for (const y of [.62,1.12,1.6]) { box(0,y,2.68,1.42,.075,.04,IRON,GLOSS); for (let i = 0; i < 10; i++) ball(-.675+i*.15,y+.037,2.705,.024,hex(0x5A616B),0); } for (const s of [-1,1]) tube([...Array(11)].map((_, i) => [s*.13+cos(i/10*2*PI)*.065,1.02+sin(i/10*2*PI)*.065,2.72]), .014, GOLD, GLOSS, 6); box(0,.37,2.68,.03,1.6,.03,IRON);
    // 半分上げた落とし格子
    for (let i = 0; i < 7; i++) { const x = (i-3)*.2, t = sp+Math.sqrt(max(0, gx*gx-x*x)); box(x,1.42,3.05,.045,t-1.42,.045,IRON,GLOSS); at(M(T(x,1.42,3.05),RX(PI)), () => cyl(0,0,0,.034,0,.13,8,IRON,GLOSS)); } for (const y of [1.52,1.8]) box(0,y,3.05,2*Math.sqrt(gx*gx-Math.pow(max(0,y-sp),2))+.1,.045,.055,IRON,GLOSS);
    for (const s of [-1,1]) { const x = s*1.5, z = 3.02; lathe(x, z, [[.56,-.05],[.54,.32],[.47,.62],[.47,.66],[.44,.68],[.42,2.5],[.47,2.52],[.47,2.6],[.415,2.62],[.41,4.2]], WALL, CSTONE, 26); lathe(x, z, [[.42,2.49],[.485,2.52],[.485,2.6],[.415,2.63]], TRIM, CUT, 26); crown(x, z, .41, 3.95, 7, .85); at(M(T(x,1.25,z),T(0,0,.435)), () => slit(.5)); at(M(T(x,3.0,z),T(0,0,.415)), () => slit(.45));
      at(T(s*1.06,1.72,zf+.03), () => { box(0,.36,.09,.05,.05,.24,IRON,GLOSS); box(0,.0,.18,.13,.05,.13,IRON,GLOSS); box(0,.05,.18,.095,.17,.095,C.yellow,GLOW); for (const a of [-1,1]) for (const b of [-1,1]) box(a*.052,.05,.18+b*.052,.016,.18,.016,IRON); cyl(0,.22,.18,.1,.01,.11,8,IRON,GLOSS); box(0,.32,.18,.02,.05,.02,IRON); }); }
    for (let i = 0; i < 8; i++) { const x = -.87+i*1.74/7; box(x,top-.14,zf+.04,.1,.13,.16,TRIM,CUT); box(x,top-.02,zf+.08,.11,.11,.24,TRIM,CUT); } mass(0,top+.08,3.3,2.0,.08,.42,TRIM,CUT,.24); mass(0,top+.16,3.4,1.96,.2,.16,WALL,STONE,.24); for (let i = 0; i < 4; i++) { const x = -.72+i*.48; box(x,top+.34,3.4,.29,.27,.16,vary(WALL,.06),CUT); box(x,top+.6,3.4,.34,.06,.22,TRIM,CUT); }
    // 紋章: 多面にカットした赤い石、交差した剣、折り返しのある帯
    at(T(0,3.02,zf+.05), () => {
      const g = (s, z0, z1, c, m) => { const O = [[0,-.66*s],[.46*s,0],[0,.66*s],[-.46*s,0]]; O.forEach((a, i) => { const b = O[(i+1)%4]; tri([...a,z0],[...b,z0],[0,0,z1],c[i],m); }); }, rd = hex(0xD42A22);
      for (const s of [-1,1]) at(M(T(0,-.02,.03),RZ(s*.92)), () => { const L = .98, e = .76, c1 = hex(0xDCE4EC), c2 = hex(0x97A5B5); quad([-.062,-.55,0],[0,-.55,.035],[0,e,.035],[-.055,e,0],c1,GLOSS); quad([0,-.55,.035],[.062,-.55,0],[.055,e,0],[0,e,.035],c2,GLOSS); tri([-.055,e,0],[0,e,.035],[0,L,0],c1,GLOSS); tri([0,e,.035],[.055,e,0],[0,L,0],c2,GLOSS); box(0,-.62,.01,.36,.075,.08,GOLD,GLOSS); box(0,-.84,.01,.06,.22,.06,hex(0x5A2E22)); ball(0,-.88,.01,.06,GOLD,1); });
      g(.98,.05,.1,[GOLD,GOLD,tint(GOLD,1.1),GOLD],GLOSS); g(.86,.09,.27,[tint(rd,.72),tint(rd,.9),tint(rd,1.25),tint(rd,1.05)],GLOSS);
      const f = (u, v) => [(u-.5)*1.3, (v-.5)*.21+sin(u*PI)*-.07+.02, .24+sin(u*PI)*.07], X = 14, IV = hex(0xF4EEDF); for (let i = 0; i < X; i++) { const a = i/X, b = (i+1)/X; quad(f(a,0),f(b,0),f(b,1),f(a,1),IV,PLAIN); for (const v of [.08,.86]) { const q = (u, vv) => { const p = f(u,vv); p[2] += .006; return p; }; quad(q(a,v),q(b,v),q(b,v+.06),q(a,v+.06),GOLD); } } for (const s of [-1,1]) { const P = [[0,0,0],[s*.5,-.17,.2],[s*.86,-.19,.17],[s*.77,-.08,.17],[s*.86,.03,.17],[s*.52,.03,.2]], ord = (a, b, c) => s > 0 ? tri(a, b, c, tint(IV,.8)) : tri(c, b, a, tint(IV,.8)); ord(P[1],P[2],P[3]); ord(P[1],P[3],P[5]); ord(P[3],P[4],P[5]); }
    });
    // 天守: 隅石、アーチ窓、四隅の張り出し小塔
    mass(0,.3,zc,2.5,5.55,2.5,WALL,STONE); mass(0,4.0,zc,2.6,.1,2.6,TRIM,CUT,.3); for (const a of [-1,1]) for (const b of [-1,1]) for (let i = 0; i < 12; i++) box(a*(1.25-(i%2 ? .13 : .2)+.03),.4+i*.3,zc+b*(1.25-(i%2 ? .2 : .13)+.03),i%2 ? .26 : .4,.292,i%2 ? .4 : .26,vary(TRIM,.07),CUT);
    for (let k = 0; k < 4; k++) at(M(T(0,0,zc),RY(k*PI/2)), () => { for (const x of [-.42,.42]) at(T(x,4.5,1.285), () => lancet(.32,.82)); for (let i = 0; i < 9; i++) { const x = -.96+i*.24; box(x,5.6,1.31,.1,.13,.16,TRIM,CUT); box(x,5.72,1.35,.11,.11,.24,TRIM,CUT); } mass(0,5.82,1.3,2.5,.08,.4,TRIM,CUT,.24); mass(0,5.9,1.4,2.4,.18,.16,WALL,STONE,.24); for (let i = 0; i < 4; i++) { const x = -.72+i*.48; box(x,6.06,1.4,.29,.26,.16,vary(WALL,.06),CUT); box(x,6.31,1.4,.34,.06,.22,TRIM,CUT); } });
    box(0,5.8,zc,2.6,.1,2.6,hex(0xAAA08E),STONE);
    for (const a of [-1,1]) for (const b of [-1,1]) { const x = a*1.3, z = zc+b*1.3; lathe(x, z, [[.02,4.55],[.1,4.62],[.12,4.7],[.24,4.92],[.26,5.0],[.34,5.12],[.36,5.16],[.36,5.22],[.32,5.25]], TRIM, CUT, 20); lathe(x, z, [[.32,5.25],[.31,6.5]], WALL, CSTONE, 24); lathe(x, z, [[.31,6.46],[.38,6.5],[.38,6.57],[.33,6.59]], TRIM, CUT, 24); at(M(T(x,5.6,z),RY(atan2(a,b)),T(0,0,.315)), () => slit(.4)); spire(x, 6.57, z, .47, 1.1, 8); }
    lathe(0, zc, [[.84,5.85],[.8,7.1]], WALL, CSTONE); lathe(0, zc, [[.8,7.06],[.92,7.12],[.92,7.2],[.84,7.22]], TRIM, CUT); for (let k = 0; k < 6; k++) at(M(T(0,6.35,zc),RY(k/6*2*PI),T(0,0,.85)), () => lancet(.2,.48)); { const y = spire(0, 7.2, zc, 1.12, 2.15, 13); cyl(0, y-.1, zc, .02, .016, .85, 8, IRON); flags.push([0, y+.44, zc]); }
    // つたと植え込み
    const G3 = [hex(0x2F7A45), hex(0x3E9650), hex(0x57A94E), hex(0x276A3E)], ivy = (x, z, r, a0, h) => { for (let v = 0; v < 7; v++) { let a = a0+(v-3)*.13, H = h*(.5+rnd()*.5); for (let y = .1; y < H; y += .055) { a += (rnd()-.5)*.12; const rr = r(y)+.02, s = .06+rnd()*.045, q = a+(rnd()-.5)*.16; at(M(T(x,y,z),RY(q),T(0,0,rr),RZ(rnd()*6.3),RX(-.35-rnd()*.4)), () => { const c = G3[rnd()*4|0]; tri([0,-s,0],[s*.8,0,.015],[0,s,0],c,LEAF); tri([0,-s,0],[0,s,0],[-s*.8,0,.015],c,LEAF); }); } } };
    ivy(-w, w, y => y < .85 ? 1.03-y*.2 : .8, -.95, 3.3); ivy(w, w, y => y < .85 ? 1.03-y*.2 : .8, 1.2, 2.2); ivy(w, -w, y => y < .85 ? 1.03-y*.2 : .8, 1.9, 3.8);
    for (const [d, r, s] of [[24,4.75,.9],[-24,4.75,.9],[70,4.6,1],[110,4.7,.9],[-70,4.6,1],[-108,4.7,.95],[165,4.7,1],[-160,4.7,.9],[62,4.85,.6],[-79,4.85,.65]]) { const [x, z] = pol(d, r); for (let k = 0; k < 4; k++) { const a = k*1.7+d; ball(x+cos(a)*.19*s, .15*s+(k%2)*.08, z+sin(a)*.19*s, (.24-.03*k)*s, G3[k], 1, .85, .12); } }
  });

  sd = 1000819714;
  part('toku', () => at(M(T(lm('toku').x,0,lm('toku').z), RY(lm('toku').deg*PI/180+PI)), () => {
    box(0,0,0,4.4,.16,3.2,C.stone);
    box(-.4,.16,-.4,3.2,4,1.7,C.white); box(-.4,4.16,-.4,3.4,.16,1.9,C.stone);
    for (let f=0;f<4;f++) { for (let i=0;i<5;i++) { const X=-1.65+i*.62, Y=.55+f*.95; box(X,Y-.05,.49,.56,.62,.07,C.stone); box(X,Y,.51,.44,.5,.05,C.glass,(i*3+f*5)%4?GLOW:GLOSS); box(X,Y,.53,.035,.5,.04,C.white); box(X,Y+.3,.53,.44,.03,.04,C.white); box(X,Y-.1,.55,.6,.05,.16,C.white); }; box(-.4,.36+f*.95,.52,3.2,.08,.14,C.stone); }
    // らせん階段
    cyl(1.75,.16,.2,.1,.1,4.4,6,C.stoneD);
    for (let i=0;i<30;i++) at(M(T(1.75,.25+i*.14,.2),RY(i*.5)),()=>box(.36,0,0,.64,.08,.26,C.white));
    box(0,.16,1.15,1.5,.05,.7,C.stoneD); box(-.4,.16,.75,1.1,.72,.5,C.navy,GLOSS); box(-.4,.86,.8,1.4,.08,.75,C.white); for (const k of [-2,-.9,.4]) box(k,4.32,-.4,.5,.3,.6,C.stone); box(-1.3,4.32,-.2,.8,.05,.8,C.navy,GLOSS); box(-.3,4.3,-1,.05,.9,.05,C.black);
    for (const x of [-1.9,-1.1,1]) at(T(x,.1,1.3),()=>tree(0,0,.62));
  }));

  part('gl', () => at(M(T(lm('gl').x,0,lm('gl').z), RY(lm('gl').deg*PI/180*.55)), () => {
    box(0,0,0,3.4,.18,1.5,C.navy);
    for (const x of [-1.1,1.1]) box(x,.18,-.1,.16,1,.16,C.black);
    box(0,1,-.1,3.4,2.1,.24,C.chrome,GLOSS); box(0,1.1,.02,3.14,1.9,.06,C.black); box(0,1.17,.05,2.98,1.76,.05,C.navy,GLOW); for (const x of [-1,0,1]) { box(x,3.1,.12,.06,.06,.5,C.black); box(x,3.02,.4,.34,.12,.16,C.yellow,GLOW); } for (const x of [-1,1]) at(M(T(x*1.1,.18,-.65),RX(.5)),()=>box(0,0,0,.1,1.3,.1,C.black)); for (let i=0;i<9;i++) box(-1.28+i*.32,1.24,.07,.2,.05,.04,i<4?C.yellow:C.glass,GLOW);
    tri([-.38,1.52,.12],[.52,2.05,.12],[-.38,2.58,.12],C.yellow,GLOW);
  }));
  part('glcube', () => box(0,-.45,0,.9,.9,.9,C.yellow,GLOSS));

  part('oddbase', () => at(M(T(lm('odd').x,0,lm('odd').z), RY(.4)), () => {
    cyl(0,0,0,1.95,1.8,.26,12,C.dark); cyl(0,.26,0,1.6,1.55,.08,12,C.red);
  }));
  const pips = { 1:[[0,0]], 2:[[-1,-1],[1,1]], 3:[[-1,-1],[0,0],[1,1]], 4:[[-1,-1],[1,1],[-1,1],[1,-1]], 5:[[-1,-1],[1,1],[-1,1],[1,-1],[0,0]], 6:[[-1,-1],[1,1],[-1,1],[1,-1],[-1,0],[1,0]] };
  function die(sz, col, pc) {
    const h = sz/2; box(0,-h,0,sz,sz,sz,col,GLOSS);
    const rot = [ident(),RY(PI/2),RX(-PI/2),RX(PI/2),RY(-PI/2),RY(PI)];
    rot.forEach((m,i) => at(m, () => pips[i+1].forEach(([x,y]) => {
      const n=22, r=sz*(i?.085:.14), X=x*sz*.26, Y=y*sz*.26;
      for (let k=0;k<n;k++){const a=k/n*2*PI,b=(k+1)/n*2*PI; tri([X,Y,h+.015],[X+cos(a)*r,Y+sin(a)*r,h+.015],[X+cos(b)*r,Y+sin(b)*r,h+.015],pc);}
    })));
  }
  part('die1', () => die(1.35, C.red, C.white));
  part('die2', () => die(.95, C.black, C.red));
  part('eye', () => {
    ball(0,0,0,.72,C.white,3); for (let i = data.length-11*20*256*3; i < data.length; i += 11) if (i >= 0) data[i+9] = GLOSS;
    const disc = (r,z,c,m) => { for (let k=0;k<28;k++){const a=k/28*2*PI,b=(k+1)/28*2*PI; tri([0,0,z],[cos(a)*r,sin(a)*r,z-.03],[cos(b)*r,sin(b)*r,z-.03],c,m);} };
    disc(.42,.69,C.red,GLOW); disc(.2,.735,C.black);
  });

  part('proxi', () => at(M(T(lm('proxi').x,0,lm('proxi').z), RY(-.2)), () => {
    cyl(0,0,0,1.95,1.85,.14,12,C.white);
    for (const s of [-1,1]) at(M(T(s*1.15,.14,0),RY(-s*.5)),()=>{
      box(0,0,.42,1.26,.075,.86,C.chrome,GLOSS); box(0,.07,.32,1.1,.012,.46,C.black);
      for (let j=0;j<4;j++) for (let i=0;i<10;i++) box(-.486+i*.108,.078,.15+j*.108,.088,.022,.088,j===3&&(i===0||i===9)?C.yellow:C.white);
      box(0,.07,.70,.36,.014,.2,hex(0xB4BCC6)); cyl(-.4,.05,.0,.04,.04,.06,8,C.black); cyl(.4,.05,.0,.04,.04,.06,8,C.black);
      at(M(T(0,.07,0),RX(-.18)),()=>{ box(0,0,0,1.26,.92,.06,C.chrome,GLOSS); box(0,.03,.025,1.2,.86,.03,C.black); box(0,.09,.035,1.08,.74,.02,s<0?C.indigo:C.glass,GLOW); box(0,.09,.045,1.08,.09,.02,C.navy); 
        for (let k=0;k<3;k++) box(-.42,.64-k*.17,.05,.12,.12,.02,[C.yellow,C.white,C.green][k],GLOW), box(.1,.67-k*.17,.05,.74-k*.16,.05,.02,C.white,GLOW); ball(0,.875,.045,.013,C.glass,0); });
    });
  }));
  part('plane', () => {
    const a=[0,0,.5], K=[0,-.17,-.34];
    for (const s of [-1,1]) { const i=[s*.035,.05,-.34], o=[s*.34,.12,-.34], v=[s*.30,.02,-.30]; for (const [p,q,r,c] of [[a,i,o,C.white],[a,o,v,hex(0x8FA9D2)],[a,K,i,s>0?hex(0x9DB3D6):hex(0xB9C9E2)]]) { tri(p,q,r,c,GLOW); tri(p,r,q,c,GLOW); } }
  });

  // 画像認識AI: 台座と、チョキの手(h1)
  part('ai', () => at(M(T(lm('ai').x,0,lm('ai').z), RY(-.85)), () => { cyl(0,0,0,1.5,1.4,.3,28,C.white); cyl(0,.3,0,.74,.70,.5,20,hex(0x4B49C8)); cyl(0,.74,0,.80,.80,.16,20,C.yellow); }));
  const palm = p => smin(rbox(p, [.02,1.62,0], [.42,.34,.06], .27), cap3(p, [0,.8,0], [0,1.4,0], .46, .5), .25);
  const curl = (d, p, x, y, z = 0) => smin(smin(d, cap3(p, [x,y,.05], [x+.01,y+.04,.29], .235), .10), cap3(p, [x+.01,y+.02,.33], [x-.02,y-.50,.44], .22, .20), .05);
  const thumb = (d, p) => smin(d, min(cap3(p, [-.55,1.28,.12], [-.34,1.42,.46], .25, .225), cap3(p, [-.34,1.42,.46], [.32,1.72,.62], .225, .19)), .07);
  const long = (d, p, a, b, c, r) => smin(d, min(cap3(p, a, b, r, r-.022), cap3(p, b, c, r-.022, r-.055)), .13);
  part('h1', () => blob(p => { let d = long(palm(p), p, [-.40,2.0,0], [-.60,2.95,.03], [-.80,3.78,0], .275); d = long(d, p, [.02,2.05,0], [.13,3.05,.03], [.25,3.98,0], .285); d = curl(d, p, .40, 2.08); d = curl(d, p, .74, 1.92); return thumb(d, p); }, [-1.2,.62,-.62], [1.12,4.35,.98], .06, C.skin));

  part('town', () => {
    for (const [d,r,s] of [[-55,6.4,.9],[-95,6.3,1],[58,6.4,.95],[100,6.2,.9],[150,6.6,1],[-150,6.5,.95],[-178,6.4,.9]]) { const [x,z]=pol(d,r); house(x,z,d*PI/180*(abs(d)>120?1:.6),s); }
    for (const [d,r,s,k] of [[-35,6.6,.9,0],[33,6.5,.95,0],[-75,7,.85,1],[125,6.6,1,0],[60,13.2,.9,1],[68,13.6,.8,0],[118,12.4,1.1,1],[126,13.6,.9,1],[135,12.2,1,0],[165,12.6,1.2,1],[178,13.4,1,1],[-168,12.4,1.1,0],[-158,13.5,1,1],[-98,13,1,0],[-91,12.2,.8,1],[-50,13.4,1,0],[-47,12.3,.8,0],[48,13.6,.8,0],[57,14,.7,0],[-103,13.8,.8,1]]) { const [x,z]=pol(d,r); tree(x,z,s,k); hits.push([x,z,.35*s]); }
    for (const d of [-14,14,112,-110,130,-60,180]) { const [x,z]=pol(d,8.1); lamp(x,z); }
    // 灯台
    const [x,z]=pol(122,20.5);
    ball(x,-1.3,z,2.1,C.rock,1,.75,.12);
    for (let i=0;i<4;i++) cyl(x,.1+i*1.1,z,.8-i*.09,.71-i*.09,1.1,12,i%2?C.red:C.white);
    cyl(x,4.5,z,.62,.62,.12,12,C.black); cyl(x,4.62,z,.34,.34,.6,8,C.yellow,GLOW); cyl(x,5.22,z,.5,0,.5,12,C.red);
    lamps.push([x,5,z,3]);
  });

  // 砂浜の小物と草花
  part('flora', () => {
    const free = (x, z, m) => { const r = hypot(x, z); return abs(r-ROAD) > 1.25 && !(abs(x) < 1 && z > 3.5 && z < 9) && r > 5 && hits.every(h => hypot(x-h[0], z-h[1]) > h[2]+m); };
    for (let i = 0, n = 0; i < 9000 && n < 2500; i++) { const a = rnd()*2*PI, r = 5 + rnd()*9, x = sin(a)*r, z = cos(a)*r; if (r > rim(a)*.84 || !free(x, z, .15)) continue; n++;
      if (n % 9) { const c = rnd() > .5 ? C.grass2 : C.leaf; for (let k = 0; k < 6; k++) { const q = k*1.05+a, o = .05+rnd()*.13, dx = cos(q)*o, dz = sin(q)*o, w = .024, A=[x+dx-sin(q)*w,0,z+dz+cos(q)*w],B=[x+dx+sin(q)*w,0,z+dz-cos(q)*w],T3=[x+dx*1.9,.10+rnd()*.17,z+dz*1.9]; tri(A,B,T3,c,PLAIN,[0,1,0],[0,1,0],[0,1,0]); } }
      else if (n % 3 === 0) { cyl(x,0,z,.012,.012,.2,3,C.leaf); ball(x,.24,z,.065,[C.white,C.yellow,hex(0xFF8FA8)][n%3],0,.6); } }
    for (let i = 0; i < 46; i++) { const a = rnd()*2*PI, r = rim(a)*(.88+rnd()*.07); const kk = r/rim(a), gy = kk < .9 ? -.02 : -.02-(kk-.9)/.06*.48; ball(sin(a)*r, gy, cos(a)*r, .07+rnd()*.13, rnd() > .5 ? C.stone : C.stoneD, 0, .55); }
    for (const [d, r, c] of [[-8,14.3,0],[27,14.2,1]]) { const [x,z] = pol(d, r), a = pol(d+5, r+.2); hits.push([x, z, .85]); cyl(x,-.1,z,.03,.03,1.5,4,C.white); for (let k=0;k<10;k++){const p=k/10*2*PI,q=(k+1)/10*2*PI; const A=[x+cos(p)*.95,1.12,z-sin(p)*.95],B=[x+cos(q)*.95,1.12,z-sin(q)*.95],T3=[x,1.52,z],cc=k%2?C.white:c?C.red:C.yellow; tri(A,B,T3,cc); tri(B,A,T3,cc);} box(a[0],-.08,a[1],.55,.06,1.2,c?C.yellow:C.red); }
  });
  part('beach', () => { const n = 24, m = 12, p = (i,j) => { const a = i/n*2*PI, b = j/m*PI; return [sin(b)*sin(a), cos(b), sin(b)*cos(a)]; }, r = .34, q = v => v.map(t => t*r); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const A=p(i,j),B=p(i,j+1),D=p(i+1,j+1),E=p(i+1,j), c = [C.red,C.white,C.yellow,C.white,C.indigo,C.white][(i/4|0)%6]; tri(q(A),q(B),q(D),c,PLAIN,A,B,D); if (j) tri(q(A),q(D),q(E),c,PLAIN,A,D,E); } });
  // 旗: 風でうねる布
  part('pennant', () => { const X = 12, f = (u, v) => [u*.86, (v-.5)*.36*(1-u*.92)-.03*u, sin(u*7)*.055*u], N = (u, v) => norm(cross(sub(f(u+.02,v),f(u,v)), [0,1,0])).map(q => -q); for (let i = 0; i < X; i++) for (const [a, b, c] of [[0,.16,GOLD],[.16,.84,C.red],[.84,1,GOLD]]) { const u = i/X, v = (i+1)/X, A = f(u,a), B = f(v,a), D = f(v,b), E = f(u,b); quad(A,B,D,E,c,PLAIN); } });

  // 桟橋: 沖へ向かって z+。一枚ずつの踏み板、桁、杭、筋かい、ロープ
  const WD = [0x9C7A55, 0x8B6A48, 0xA98A64, 0x7E6146, 0x94775A].map(hex), LOG = hex(0x6E5038), ROPE = hex(0xD8C39A), DECK = -.3;
  part('pier', () => {
    const plank = (z, L, y = DECK, rx = 0) => { const k = (rnd()-.5)*.07; at(M(T((rnd()-.5)*.06,y+(rnd()-.5)*.012,z),RY((rnd()-.5)*.022),RX(rx),RZ((rnd()-.5)*.008)), () => { box(0,-.07,0,L+k,.07,.186,vary(WD[rnd()*5|0],.1),PLANK); for (const s of [-1,1]) for (const q of [-.045,.045]) box(s*(L/2-.2),-.002,q,.022,.008,.022,IRON); }); };
    for (let i = 0; i < 4; i++) plank(14.5+i*.2, 1.36-.03*(3-i), -.23+(-.07)*(i/3), -.05);
    for (let z = 15.32; z < 20.2; z += .207) plank(z, 1.5); for (let z = 20.24; z < 22; z += .207) plank(z, 3.1);
    for (const x of [-.56,0,.56]) box(x,DECK-.25,18.1,.13,.18,6.2,tint(LOG,.95),WOOD); for (const x of [-1.32,1.32]) box(x,DECK-.25,21.1,.13,.18,1.75,tint(LOG,.95),WOOD); for (const s of [-1,1]) box(s*.745,DECK-.13,17.7,.05,.13,4.9,WD[3],WOOD);
    box(0,DECK-.15,22.0,3.1,.15,.05,WD[3],PLANK);
    const pile = (x, z, hi, wrap = true) => { lathe(x, z, [[.125,-3],[.12,-.98]], hex(0x3B3A2C), WOOD, 14); lathe(x, z, [[.121,-.98],[.115,-.72]], hex(0x55472F), WOOD, 14); lathe(x, z, [[.115,-.72],[.1,hi-.03],[.075,hi]], vary(LOG,.08), WOOD, 14); lathe(x, z, [[.075,hi],[0,hi+.012]], hex(0xB08D63), PLAIN, 14); if (wrap) for (let k = 0; k < 4; k++) lathe(x, z, [[.103,hi-.2+k*.032],[.128,hi-.186+k*.032],[.128,hi-.178+k*.032],[.103,hi-.168+k*.032]], ROPE, PLAIN, 14); };
    const rows = [[15.9,.82],[17.35,.82],[18.8,.82],[20.35,1.62],[21.9,1.62]], hi = .32;
    rows.forEach(([z, x], i) => { for (const s of [-1,1]) pile(s*x, z, hi+(i === 4 ? .06 : 0)); box(0,DECK-.4,z,2*x+.3,.15,.15,LOG,PLANK); if (i) for (const s of [-1,1]) { const a = atan2(.55, 2*x); at(M(T(0,-.95,z+s*.085),RZ(s*a)), () => box(0,-.04,0,hypot(2*x,.55)*.98,.08,.05,tint(LOG,.85),PLANK)); } });
    pile(-.0, 21.95, .1, false);
    const sag = (A, B, d) => tube([...Array(13)].map((_, i) => { const t = i/12; return [lerp(A[0],B[0],t), lerp(A[1],B[1],t)-sin(t*PI)*d, lerp(A[2],B[2],t)]; }), .02, ROPE, PLAIN, 7), y = hi-.13;
    for (const s of [-1,1]) { sag([s*.82,y,15.9],[s*.82,y,17.35],.17); if (s < 0) sag([s*.82,y,17.35],[s*.82,y,18.8],.17); sag([s*1.62,y,20.35],[s*1.62,y+.06,21.9],.18); }
    // ランタン
    at(T(1.62,hi+.06,21.9), () => { box(0,0,0,.05,.62,.05,LOG,WOOD); box(-.13,.58,0,.32,.045,.045,LOG,PLANK); at(T(-.25,.24,0), () => { cyl(0,.27,0,.008,.008,.07,6,IRON); cyl(0,.18,0,.1,.015,.1,8,IRON,GLOSS); cyl(0,.02,0,.062,.062,.16,8,C.yellow,GLOW); for (let k = 0; k < 4; k++) box(cos(k*PI/2+.78)*.075,.02,sin(k*PI/2+.78)*.075,.014,.17,.014,IRON); cyl(0,-.02,0,.09,.09,.04,8,IRON,GLOSS); }); });
    // 木箱、巻いたロープ、係留金具
    at(M(T(-1.12,DECK,21.35),RY(.3)), () => { const cw = WD[2]; box(0,.02,0,.42,.36,.42,tint(cw,.75),PLANK); for (const k of [0,1,2,3]) at(RY(k*PI/2), () => { for (const q of [0,.31]) box(0,q,.212,.46,.075,.035,vary(cw,.08),PLANK); for (const s of [-1,1]) box(s*.195,.075,.214,.065,.24,.035,vary(cw,.08),WOOD); at(M(T(0,.193,.212),RZ(.62)), () => box(0,-.03,0,.4,.055,.025,vary(cw,.08),PLANK)); }); for (let i = 0; i < 4; i++) box(0,.385,-.165+i*.11,.44,.03,.1,vary(cw,.1),PLANK); });
    for (let k = 0; k < 4; k++) tube([...Array(19)].map((_, i) => [.72+cos(i/18*2*PI)*(.2-k*.012),DECK+.03+k*.042,21.45+sin(i/18*2*PI)*(.2-k*.012)]), .024, vary(ROPE,.05), PLAIN, 7);
    for (const z of [18.1,19.6]) { box(.66,DECK,z,.07,.09,.07,IRON,GLOSS); box(.66,DECK+.085,z,.06,.05,.28,IRON,GLOSS); }
    tube([...Array(13)].map((_, i) => { const t = i/12; return [lerp(.66,1.2,t), lerp(DECK+.09,-.72,t)-sin(t*PI)*.12, lerp(18.1,17.82,t)]; }), .016, ROPE, PLAIN, 6);
  });
  // 桟橋につないだ手こぎ舟
  part('dinghy', () => {
    const X = 18, Y = 7, L = 1.05, hull = (o) => (u, v) => { const t = u*2-1, b = Math.pow(max(0, 1-Math.pow(abs(t), 2.6)), .62)*(t > 0 ? 1 : 1)+(t < 0 ? .5*Math.pow(-t, 6) : 0), a = v*PI/2, sh = .16*t*t; return [sin(a)*b*(.44-o), .34+sh-(1-Math.pow(sin(a), 2.2))*(.44+sh*.6-o)*(.35+.65*b), t*(L-o)]; };
    const put = (f, col, flip) => { for (let i = 0; i < X; i++) for (let j = 0; j < Y; j++) for (const s of [-1,1]) { const q = (u, v) => { const p = f(u, v); return [p[0]*s, p[1], p[2]]; }, a = i/X, b = (i+1)/X, c = j/Y, d = (j+1)/Y, P = [q(a,c),q(a,d),q(b,d),q(b,c)]; if (s > 0 === flip) P.reverse(); quad(...P, col(j), col.m || PLAIN); } };
    put(hull(0), j => j > 5 ? C.white : j > 3 ? hex(0x2F6E8E) : hex(0x295F7C), false); put(hull(.035), () => hex(0xB98F61), true);
    const h = hull(.01), g = [-1,1].map(s => [...Array(19)].map((_, i) => { const p = h(i/18, 1); return [p[0]*s, p[1]+.005, p[2]]; })); g.forEach(p => tube(p, .028, hex(0x8A5A34), PLAIN, 7));
    for (const [z, w] of [[-.52,.6],[.02,.7],[.55,.5]]) box(0,.22,z,w,.035,.17,hex(0xA87B4C),PLANK); box(0,.27,-1.02,.42,.26,.04,hex(0x8A5A34),PLANK);
    for (const s of [-1,1]) at(M(T(s*.13,.275,0),RY(s*.06)), () => { tube([[0,0,-.6],[0,0,.42]], .017, hex(0xC79E6B), PLAIN, 7); box(0,-.012,.55,.09,.024,.28,hex(0xC79E6B),WOOD); });
  });
  sd = 590439100;
  part('puff', () => ball(0,0,0,.3,[1,1,1],0));
  // 車: 丸みのある車体、窓枠、タイヤの溝とホイール
  part('car', () => {
    const wh = [[.52],[-.50]];
    blob(p => { const q = [abs(p[0]), p[1], p[2]]; let d = rbox(q, [0,.37,0], [.27,.09,.70], .085); d = smin(d, rbox(q, [0,.53,.50], [.21,.03,.24], .075), .06); d = smin(d, rbox(q, [0,.50,-.60], [.27,.03,.14], .07), .05);
      for (const [z] of wh) { d = smin(d, max(hypot(p[1]-.20, p[2]-z)-.315, abs(q[0]-.37)-.085), .045); d = max(d, .245-hypot(p[1]-.20, p[2]-z) > 0 && q[0] > .24 ? .245-hypot(p[1]-.20, p[2]-z) : -9); } return d; }, [-.56,.1,-.95], [.56,.72,.95], .038, C.green, GLOSS);
    blob(p => rbox(p, [0,.72,-.17], [.24,.13,.25], .075), [-.36,.48,-.54], [.36,.98,.20], .05, hex(0x9CCBE8), GLOSS);
    blob(p => rbox(p, [0,.945,-.17], [.27,.012,.28], .055), [-.40,.85,-.58], [.40,1.04,.24], .045, C.white, GLOSS);
    for (const s of [-1,1]) { for (const k of [-.46,-.13,.12]) box(s*.315,.60,k,.035,.32,.045,C.green,GLOSS); box(s*.30,1.0,-.17,.03,.03,.5,C.chrome,GLOSS); at(M(T(s*.40,.66,.18),RZ(s*.1)), () => box(0,0,0,.13,.08,.04,C.green,GLOSS)); }
    for (const k of [-.36,-.02]) box(0,1.0,k,.6,.03,.03,C.chrome,GLOSS);
    const wheel = r => { for (const [y,h,a,b2] of [[-.095,.035,.86,1],[-.06,.12,1,1],[.06,.035,1,.86]]) cyl(0,y,0,r*a,r*b2,h,22,C.black,PLAIN); for (let i = 0; i < 18; i++) at(RY(i/18*2*PI), () => box(0,-.06,r,.035,.12,.02,hex(0x2D313B))); cyl(0,.09,0,r*.62,r*.56,.018,22,C.chrome,GLOSS); cyl(0,.105,0,r*.44,r*.42,.012,22,hex(0x3A414D)); for (let i = 0; i < 5; i++) at(RY(i/5*2*PI), () => box(0,.108,r*.28,.045,.016,r*.5,C.chrome,GLOSS)); cyl(0,.115,0,r*.16,r*.12,.025,22,C.yellow,GLOSS); };
    for (const s of [-1,1]) for (const [z] of wh) at(M(T(s*.42,.205,z),RZ(-s*PI/2)), () => wheel(.215));
    at(M(T(0,.56,-.83),RX(-PI/2)), () => wheel(.18));
    for (const s of [-1,1]) { at(M(T(s*.235,.46,.80),RX(PI/2)), () => { cyl(0,-.02,0,.088,.088,.05,22,C.chrome,GLOSS); cyl(0,.03,0,.068,.05,.022,22,hex(0xFFE9A0),GLOW); }); box(s*.30,.36,-.80,.10,.075,.03,C.red,GLOW); }
    for (let i = -2; i <= 2; i++) box(i*.05,.39,.795,.022,.14,.02,C.black); box(0,.245,.84,.80,.075,.07,C.chrome,GLOSS); box(0,.245,-.84,.80,.075,.07,C.chrome,GLOSS); box(0,.325,-.80,.2,.08,.02,C.white);
  });
  part('boat', () => { 
    const a=[-.45,.3,-.8],b=[.45,.3,-.8],c=[0,.34,1.1],d=[0,-.2,-.6],e=[0,-.2,.6];
    tri(a,d,e,C.wood);tri(a,e,c,C.wood);tri(b,e,d,C.wood);tri(b,c,e,C.wood);tri(a,b,d,C.wood);tri(a,c,b,C.white);
    cyl(0,.3,.1,.04,.03,2.3,5,C.wood);
    tri([0,.55,0],[0,2.5,.08],[0,.55,-1],C.white);tri([0,.55,0],[0,.55,-1],[0,2.5,.08],C.white);tri([0,.6,.2],[0,.6,1],[0,2.2,.14],C.red);tri([0,.6,.2],[0,2.2,.14],[0,.6,1],C.red);
  });
  for (const n of ['car','beach']) { const [s, c] = parts[n]; for (let i = s; i < s+c; i++) if (data[i*11+9] === PLAIN && (n === 'beach' || data[i*11+6]+data[i*11+7]+data[i*11+8] > .5)) data[i*11+9] = GLOSS; }
  part('cloud', () => blob(p => { let d = 9; for (const [x,y,z,r] of [[0,.3,0,1.3],[1.35,.05,.2,1],[-1.35,.05,-.1,1.05],[.6,.95,-.2,.85],[-.55,.9,.15,.7],[2.35,-.25,.1,.62],[-2.4,-.25,0,.68],[.7,.1,.8,.7],[-.7,0,.8,.75]]) d = smin(d, ell(p, [x,y,z], [r,r*.88,r]), .34); return -smin(-d, p[1]+.72, .3); }, [-3.3,-1,-1.7], [3.2,2.2,1.9], .21, [1,1,1]));
  part('gull', () => { const w = C.white, d = hex(0x55616E); at(M(S(.6,.5,1.5)), () => ball(0,0,0,.2,w,1)); for (const k of [-1,1]) { const A=[k*.06,.03,.2],B=[k*.06,.03,-.12],E=[k*.55,.24,.16],F=[k*.55,.24,-.1],G=[k*1.05,.10,-.08],f=(x,y,z,c)=>{ tri(x,y,z,c); tri(x,z,y,c); }; f(A,E,F,w); f(A,F,B,w); f(E,G,F,d); } tri([.1,0,-.25],[-.1,0,-.25],[0,.02,-.5],w); tri([-.1,0,-.25],[.1,0,-.25],[0,.02,-.5],w); });


  return { data: new Float32Array(data), parts, flags, LM, lm, lamps, hits, rim, pol, R, SEA, ROAD, C, m: { clamp, lerp, ident, mul, T, S, RX, RY, RZ, M, tp, sub, cross, norm, dot, persp, ortho, look, rnd } };
})();
if (typeof module !== 'undefined') module.exports = Geo;
