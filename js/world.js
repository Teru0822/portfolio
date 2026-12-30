/* 島の3Dシーン。ライブラリなしの生WebGL2。
   頂点 → 線 → 面 → 光 → テクスチャ の順で組み上がる (build: 0..5) */
(function () {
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
  const PLAIN = 0, BRICK = 1, STONE = 2, GLOW = 3, GRASS = 4, WOOD = 5;
  const data = [];               // pos3 nor3 col3 mat seed = 11 floats
  let cur = ident();
  const stack = [];
  const at = (m, fn) => { stack.push(cur); cur = mul(cur, m); fn(); cur = stack.pop(); };
  function tri(a, b, c, col, mat = PLAIN) {
    a = tp(cur, a); b = tp(cur, b); c = tp(cur, c);
    const n = norm(cross(sub(b, a), sub(c, a)));
    const j = 1 + (rnd() - .5) * .05;
    const s = clamp((a[1] + 1.5) / 9 * .62 + rnd() * .36, 0, .99);
    for (const p of [a, b, c]) data.push(p[0],p[1],p[2], n[0],n[1],n[2], col[0]*j,col[1]*j,col[2]*j, mat, s);
  }
  const quad = (a, b, c, d, col, mat) => { tri(a, b, c, col, mat); tri(a, c, d, col, mat); };
  function box(x, y, z, w, h, d, col, mat, topCol) {
    const X = x-w/2, Y = y, Z = z-d/2, x2 = x+w/2, y2 = y+h, z2 = z+d/2;
    quad([X,Y,z2],[x2,Y,z2],[x2,y2,z2],[X,y2,z2],col,mat);
    quad([x2,Y,Z],[X,Y,Z],[X,y2,Z],[x2,y2,Z],col,mat);
    quad([X,Y,Z],[X,Y,z2],[X,y2,z2],[X,y2,Z],col,mat);
    quad([x2,Y,z2],[x2,Y,Z],[x2,y2,Z],[x2,y2,z2],col,mat);
    quad([X,y2,z2],[x2,y2,z2],[x2,y2,Z],[X,y2,Z],topCol||col,topCol?PLAIN:mat);
    quad([X,Y,Z],[x2,Y,Z],[x2,Y,z2],[X,Y,z2],col,mat);
  }
  function cyl(x, y, z, r0, r1, h, n, col, mat, cap) {
    for (let i = 0; i < n; i++) {
      const a = i/n*2*PI, b = (i+1)/n*2*PI;
      const p = (r, t, yy) => [x+cos(t)*r, yy, z-sin(t)*r];
      if (r1 > .001) quad(p(r0,a,y),p(r0,b,y),p(r1,b,y+h),p(r1,a,y+h),col,mat);
      else tri(p(r0,a,y),p(r0,b,y),[x,y+h,z],col,mat);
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
    const t = (1+Math.sqrt(5))/2;
    let v = [[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(norm);
    let f = [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]].map(i => i.map(k => v[k]));
    for (let s = 0; s < sub_; s++) f = f.flatMap(([a,b,c]) => {
      const m = (p,q) => norm([p[0]+q[0],p[1]+q[1],p[2]+q[2]]), ab = m(a,b), bc = m(b,c), ca = m(c,a);
      return [[a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]];
    });
    const w = p => { const k = r*(1+jit*sin(p[0]*7.1+p[1]*5.3+p[2]*9.7+x)); return [x+p[0]*k, y+p[1]*k*sy, z+p[2]*k]; };
    f.forEach(([a,b,c]) => tri(w(a),w(b),w(c), typeof col === 'function' ? col(a,b,c) : col));
  }
  const parts = {};
  const part = (name, fn) => { const s = data.length/11; cur = ident(); fn(); parts[name] = [s, data.length/11 - s]; };

  /* ---------- palette ---------- */
  const C = {
    grass: hex(0x6FBF4A), grass2: hex(0x5CAB41), sand: hex(0xF2D9A0), rock: hex(0xA08A72), road: hex(0x4B5260), line: hex(0xF7F3E6),
    stone: hex(0xB9B3A6), stoneD: hex(0x8D887E), slate: hex(0x46505F), brick: hex(0xBE5A3A), roof: hex(0x59493F), red: hex(0xD9302C),
    white: hex(0xF6F5F0), glass: hex(0x7FB9DC), wood: hex(0x8A5A34), leaf: hex(0x3E9A48), leaf2: hex(0x2F8451), green: hex(0x1ED24B),
    greenD: hex(0x12913A), black: hex(0x20232B), dark: hex(0x3A0F14), yellow: hex(0xFFC93C), chrome: hex(0xD9DEE3), indigo: hex(0x5B5BD6), navy: hex(0x173A66)
  };
  const R = 16, SEA = -1.15, ROAD = 9.6;
  const rim = a => R * (1 + .055*sin(3*a+1) + .035*sin(5*a+2.4));   // GLSL 側と同じ式
  const pol = (deg, r) => [sin(deg*PI/180)*r, cos(deg*PI/180)*r];

  /* ランドマーク: 角度(手前=0) / 当たり判定半径 / ラベル高さ */
  const LM = [
    { id: 'hf',    deg: 0,    r: 0,    hit: 4.4, top: 8.6 },
    { id: 'gl',    deg: -72,  r: 12.9, hit: 1.9, top: 4.2 },
    { id: 'toku',  deg: -128, r: 13,   hit: 2.7, top: 5.6 },
    { id: 'odd',   deg: 36,   r: 12.9, hit: 1.9, top: 4.0 },
    { id: 'proxi', deg: -26,  r: 13.1, hit: 1.8, top: 3.2 },
    { id: 'ai',    deg: 92,   r: 12.9, hit: 1.5, top: 5.6 }
  ];
  LM.forEach(l => { [l.x, l.z] = pol(l.deg, l.r); });
  const lm = id => LM.find(l => l.id === id);
  const lamps = [], hits = LM.map(l => [l.x, l.z, l.hit]);

  function tree(x, z, s = 1, kind = 0) {
    at(M(T(x, 0, z), S(s)), () => {
      cyl(0, 0, 0, .13, .09, .8, 5, C.wood, WOOD);
      if (kind) { cyl(0,.6,0,.75,0,1.1,7,C.leaf2); cyl(0,1.2,0,.55,0,1,7,C.leaf); }
      else { ball(0, 1.35, 0, .68, C.leaf, 1, .95, .08); ball(.32, 1.0, .2, .42, C.leaf2, 1, .9, .08); }
    });
  }
  function house(x, z, ry, s = 1) {
    at(M(T(x, 0, z), RY(ry), S(s)), () => {
      box(0, 0, 0, 1.7, 1.05, 1.25, C.brick, BRICK);
      gable(0, 1.05, 0, 1.95, .85, 1.5, C.roof, C.brick);
      box(.5, 1.25, -.2, .26, .95, .26, C.brick, BRICK);
      box(0, 0, .63, .32, .62, .05, C.wood, WOOD);
      box(-.52, .42, .63, .34, .34, .04, C.yellow, GLOW); box(.52, .42, .63, .34, .34, .04, C.yellow, GLOW);
    });
    hits.push([x, z, .95 * s]);
  }
  function lamp(x, z) {
    cyl(x, 0, z, .05, .04, 1.35, 5, C.black); ball(x, 1.45, z, .15, C.yellow.map(v => v), 0);
    for (let k = data.length - 20*33; k < data.length; k += 11) data[k+9] = GLOW;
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

  part('castle', () => {
    cyl(0, 0, 0, 4.5, 3.9, .5, 14, C.stoneD, STONE, C.grass2);
    const w = 2.75;
    for (const [x,z] of [[-w,-w],[w,-w],[-w,w],[w,w]]) {
      cyl(x, .3, z, .82, .72, 4.2, 10, C.stone, STONE);
      cyl(x, 4.5, z, .92, .92, .4, 10, C.stoneD, STONE);
      cyl(x, 4.9, z, 1.02, 0, 1.75, 10, C.slate);
      cyl(x, 6.55, z, .03, .03, .8, 4, C.black);
      tri([x,7.3,z],[x,6.9,z],[x+.75,7.1,z],C.red); tri([x,6.9,z],[x,7.3,z],[x+.75,7.1,z],C.red);
      box(x, 2.6, z + (z>0?.76:-.76), .22, .5, .08, C.yellow, GLOW);
    }
    for (const [x,z,wx,dz] of [[0,-w,2*w,.5],[-w,0,.5,2*w],[w,0,.5,2*w]]) box(x,.3,z,wx,2.6,dz,C.stone,STONE);
    box(-1.75,.3,w,1.9,2.6,.5,C.stone,STONE); box(1.75,.3,w,1.9,2.6,.5,C.stone,STONE); box(0,2.1,w,1.7,.95,.56,C.stone,STONE);
    for (let i=-4;i<=4;i++) { box(i*.6,2.9,w,.32,.34,.5,C.stone,STONE); box(i*.6,2.9,-w,.32,.34,.5,C.stone,STONE); box(-w,2.9,i*.6,.5,.34,.32,C.stone,STONE); box(w,2.9,i*.6,.5,.34,.32,C.stone,STONE); }
    // 天守
    box(0,.3,-.4,2.7,4.8,2.7,C.stone,STONE);
    for (let i=-2;i<=2;i++) for (const s of [-1,1]) { box(i*.62,5.1,-.4+s*1.35,.34,.36,.3,C.stone,STONE); box(s*1.35,5.1,-.4+i*.62,.3,.36,.34,C.stone,STONE); }
    cyl(0,5.1,-.4,.95,.85,1.2,10,C.stone,STONE); cyl(0,6.3,-.4,1.12,0,2,10,C.slate);
    for (const x of [-.7,.7]) box(x,3.7,.98,.3,.65,.08,C.yellow,GLOW);
    // 赤い紋章と交差した剣
    at(T(0,2.75,3.12), () => {
      quad([0,-.75,.1],[.52,0,.1],[0,.75,.1],[-.52,0,.1],C.red);
      for (const s of [-1,1]) at(RZ(s*.72), () => { box(0,-.95,0,.09,1.9,.06,C.black); box(0,-.62,0,.38,.09,.08,C.black); });
      box(0,-.13,.13,1.5,.26,.05,C.white);
    });
    for (const x of [-1.05,1.05]) box(x,.5,3.05,.16,1.9,.1,C.black);
  });

  part('toku', () => at(M(T(lm('toku').x,0,lm('toku').z), RY(lm('toku').deg*PI/180+PI)), () => {
    box(0,0,0,4.4,.16,3.2,C.stone);
    box(-.4,.16,-.4,3.2,4,1.7,C.white); box(-.4,4.16,-.4,3.4,.16,1.9,C.stone);
    for (let f=0;f<4;f++) { for (let i=0;i<5;i++) box(-1.65+i*.62,.55+f*.95,.47,.44,.5,.05,C.glass,(i*3+f*5)%4?GLOW:PLAIN); box(-.4,.36+f*.95,.52,3.2,.08,.14,C.stone); }
    // らせん階段
    cyl(1.75,.16,.2,.1,.1,4.4,6,C.stoneD);
    for (let i=0;i<30;i++) at(M(T(1.75,.25+i*.14,.2),RY(i*.5)),()=>box(.36,0,0,.64,.08,.26,C.white));
    box(0,.16,1.15,1.5,.05,.7,C.stoneD);
    for (const x of [-1.9,-1.1,1]) at(T(x,.1,1.3),()=>tree(0,0,.62));
  }));

  part('gl', () => at(M(T(lm('gl').x,0,lm('gl').z), RY(lm('gl').deg*PI/180*.55)), () => {
    box(0,0,0,3.4,.18,1.5,C.navy);
    for (const x of [-1.1,1.1]) box(x,.18,-.1,.16,1,.16,C.black);
    box(0,1,-.1,3.3,2,.22,C.black); box(0,1.12,.03,3.04,1.76,.05,C.navy,GLOW);
    tri([-.38,1.5,.1],[.52,2,.1],[-.38,2.5,.1],C.yellow,GLOW);
  }));
  part('glcube', () => box(0,-.45,0,.9,.9,.9,C.yellow));

  part('oddbase', () => at(M(T(lm('odd').x,0,lm('odd').z), RY(.4)), () => {
    cyl(0,0,0,1.95,1.8,.26,12,C.dark); cyl(0,.26,0,1.6,1.55,.08,12,C.red);
  }));
  const pips = { 1:[[0,0]], 2:[[-1,-1],[1,1]], 3:[[-1,-1],[0,0],[1,1]], 4:[[-1,-1],[1,1],[-1,1],[1,-1]], 5:[[-1,-1],[1,1],[-1,1],[1,-1],[0,0]], 6:[[-1,-1],[1,1],[-1,1],[1,-1],[-1,0],[1,0]] };
  function die(sz, col, pc) {
    const h = sz/2; box(0,-h,0,sz,sz,sz,col);
    const rot = [ident(),RY(PI/2),RX(-PI/2),RX(PI/2),RY(-PI/2),RY(PI)];
    rot.forEach((m,i) => at(m, () => pips[i+1].forEach(([x,y]) => {
      const n=8, r=sz*(i?.085:.14), X=x*sz*.26, Y=y*sz*.26;
      for (let k=0;k<n;k++){const a=k/n*2*PI,b=(k+1)/n*2*PI; tri([X,Y,h+.015],[X+cos(a)*r,Y+sin(a)*r,h+.015],[X+cos(b)*r,Y+sin(b)*r,h+.015],pc);}
    })));
  }
  part('die1', () => die(1.35, C.red, C.white));
  part('die2', () => die(.95, C.black, C.red));
  part('eye', () => {
    ball(0,0,0,.72,C.white,2);
    const disc = (r,z,c,m) => { for (let k=0;k<12;k++){const a=k/12*2*PI,b=(k+1)/12*2*PI; tri([0,0,z],[cos(a)*r,sin(a)*r,z-.03],[cos(b)*r,sin(b)*r,z-.03],c,m);} };
    disc(.42,.69,C.red,GLOW); disc(.2,.735,C.black);
  });

  part('proxi', () => at(M(T(lm('proxi').x,0,lm('proxi').z), RY(-.2)), () => {
    cyl(0,0,0,1.95,1.85,.14,12,C.white);
    for (const s of [-1,1]) at(M(T(s*1.15,.14,0),RY(-s*.5)),()=>{
      box(0,0,.35,1.15,.07,.75,C.chrome); 
      at(M(T(0,.07,0),RX(-.18)),()=>{ box(0,0,0,1.2,.95,.08,C.black); box(0,.08,.05,1.06,.78,.02,s<0?C.indigo:C.glass,GLOW); });
    });
  }));
  part('plane', () => {
    const a=[0,0,.42],b=[-.3,.08,-.3],c=[.3,.08,-.3],d=[0,-.1,-.3],e=[0,.05,-.3];
    for (const [p,q,r] of [[a,e,b],[a,c,e],[a,d,e]]) { tri(p,q,r,C.white); tri(p,r,q,C.white); }
  });

  part('ai', () => at(M(T(lm('ai').x,0,lm('ai').z), RY(.35)), () => {
    const sk = hex(0xF6B98A), cap = (x,y,h,r,rz=0) => at(M(T(x,y,0),RZ(rz)),()=>{ cyl(0,0,0,r,r*.94,h,8,sk); ball(0,h,0,r*.94,sk,1); });
    cyl(0,0,0,1.5,1.4,.3,12,C.white); cyl(0,.3,0,.55,.62,.9,10,sk);
    box(0,1.1,0,1.5,1.35,.72,sk);
    cap(-.42,2.3,1.6,.27,.2); cap(.24,2.3,1.65,.27,-.16);        // チョキ
    for (const [x,y] of [[.22,1.95],[.6,1.85]]) { ball(x,y,.4,.27,sk,1); at(M(T(x,y,.45),RX(PI)),()=>cyl(0,0,0,.24,.22,.5,8,sk)); }
    at(M(T(-.75,1.35,.42),RZ(-1.05)),()=>{cyl(0,0,0,.24,.23,.85,8,sk);ball(0,.85,0,.23,sk,1);});
  }));

  part('town', () => {
    for (const [d,r,s] of [[-55,6.4,.9],[-95,6.3,1],[58,6.4,.95],[100,6.2,.9],[150,6.6,1],[-150,6.5,.95],[-178,6.4,.9]]) { const [x,z]=pol(d,r); house(x,z,d*PI/180*(abs(d)>120?1:.6),s); }
    for (const [d,r,s,k] of [[-35,6.6,.9,0],[33,6.5,.95,0],[78,6.8,.8,1],[-75,7,.85,1],[125,6.6,1,0],[-122,6.7,1,1],[62,12.6,1,1],[68,13.6,.8,0],[118,12.4,1.1,1],[126,13.6,.9,1],[135,12.2,1,0],[165,12.6,1.2,1],[178,13.4,1,1],[-168,12.4,1.1,0],[-158,13.5,1,1],[-98,13,1,0],[-91,12.2,.8,1],[-50,13.4,1,0],[-47,12.3,.8,0],[5,13.8,.75,0],[10,12.8,.9,0],[57,14,.7,0],[-103,13.8,.8,1]]) { const [x,z]=pol(d,r); tree(x,z,s,k); hits.push([x,z,.35*s]); }
    for (const d of [-14,14,75,-110,130,-60,180]) { const [x,z]=pol(d,8.1); lamp(x,z); }
    // 灯台
    const [x,z]=pol(148,19.5);
    ball(x,-1.3,z,2.1,C.rock,1,.75,.12);
    for (let i=0;i<4;i++) cyl(x,.1+i*1.1,z,.8-i*.09,.71-i*.09,1.1,12,i%2?C.red:C.white);
    cyl(x,4.5,z,.62,.62,.12,12,C.black); cyl(x,4.62,z,.34,.34,.6,8,C.yellow,GLOW); cyl(x,5.22,z,.5,0,.5,12,C.red);
    lamps.push([x,5,z,3]);
    // 桟橋
    const [px,pz]=pol(19,17); at(M(T(px,0,pz),RY(19*PI/180)),()=>{ box(0,-.75,0,.9,.1,4,C.wood,WOOD); for (const k of [-1.6,0,1.6]) for (const s of [-.4,.4]) cyl(s,-2.2,k,.07,.07,1.7,5,C.wood,WOOD); });
  });

  part('car', () => {
    box(0,.2,0,.78,.24,1.62,C.green); box(0,.4,.42,.62,.16,.72,C.green); 
    at(T(0,.42,-.16),()=>{ box(0,0,0,.66,.36,.62,C.glass); box(0,.36,0,.6,.06,.54,C.greenD); for (const s of [-1,1]) for (const k of [-.29,.29]) box(s*.32,0,k,.05,.36,.05,C.green); });
    box(0,.4,-.62,.6,.14,.3,C.green);
    at(M(T(0,.5,-.86),RX(PI/2)),()=>cyl(0,-.06,0,.19,.19,.12,10,C.black,PLAIN,C.chrome));
    for (const s of [-1,1]) { for (const z of [.52,-.5]) at(M(T(s*.41,.2,z),RZ(-s*PI/2)),()=>cyl(0,-.08,0,.21,.21,.17,10,C.black,PLAIN,C.chrome));
      box(s*.4,.36,.52,.2,.08,.52,C.greenD); box(s*.4,.36,-.5,.2,.08,.5,C.greenD); box(s*.24,.38,.82,.15,.12,.04,C.yellow,GLOW); box(s*.28,.32,-.83,.12,.08,.03,C.red,GLOW); }
    box(0,.18,.84,.76,.08,.07,C.chrome); box(0,.18,-.85,.76,.08,.07,C.chrome);
  });
  part('boat', () => { 
    const a=[-.45,.3,-.8],b=[.45,.3,-.8],c=[0,.34,1.1],d=[0,-.2,-.6],e=[0,-.2,.6];
    tri(a,d,e,C.wood);tri(a,e,c,C.wood);tri(b,e,d,C.wood);tri(b,c,e,C.wood);tri(a,b,d,C.wood);tri(a,c,b,C.white);
    cyl(0,.3,.1,.04,.03,2.3,5,C.wood);
    tri([0,.55,0],[0,2.5,.08],[0,.55,-1],C.white);tri([0,.55,0],[0,.55,-1],[0,2.5,.08],C.white);tri([0,.6,.2],[0,.6,1],[0,2.2,.14],C.red);tri([0,.6,.2],[0,2.2,.14],[0,.6,1],C.red);
  });
  part('cloud', () => { const w=[1,1,1]; ball(0,0,0,1.5,w,1,.62,.06); ball(1.5,-.12,.2,1.05,w,1,.62,.06); ball(-1.5,-.15,-.1,1.15,w,1,.6,.06); ball(.5,.35,-.4,1,w,1,.7,.06); });
  part('gull', () => { const w=C.white; tri([0,0,.25],[0,0,-.2],[.75,.14,-.12],w);tri([0,0,.25],[.75,.14,-.12],[0,0,-.2],w);tri([0,0,.25],[-.75,.14,-.12],[0,0,-.2],w);tri([0,0,.25],[0,0,-.2],[-.75,.14,-.12],w); });

  /* ---------- shaders ---------- */
  const VS = `#version 300 es
  layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in vec2 aM;
  uniform mat4 uVP,uM,uL; uniform float uPS;
  out vec3 vW,vB,vO; flat out vec3 vN,vC; flat out vec2 vM; out vec4 vS;
  void main(){ vec4 w=uM*vec4(aP,1.); vW=w.xyz; vO=aP; vN=normalize(mat3(uM)*aN); vC=aC; vM=aM;
    int i=gl_VertexID%3; vB=vec3(i==0,i==1,i==2); vS=uL*vec4(w.xyz+vN*.05,1.); gl_Position=uVP*w; gl_PointSize=uPS; }`;
  const LIGHT = `
  uniform vec3 uSun; uniform float uNight; uniform highp sampler2DShadow uSh; uniform vec4 uLamp[8]; uniform vec3 uEye;
  float shadow(vec4 s){ vec3 p=s.xyz/s.w*.5+.5; if(p.x<0.||p.x>1.||p.y<0.||p.y>1.||p.z>1.) return 1.; float a=0.;
    for(int i=0;i<4;i++){ vec2 o=(vec2(i&1,i>>1)-.5)*1.3/2048.; a+=texture(uSh,vec3(p.xy+o,p.z-.0012)); } return a*.25; }
  vec3 lights(vec3 w,vec3 n){ vec3 c=vec3(0); for(int i=0;i<8;i++){ vec3 d=uLamp[i].xyz-w; float l=dot(d,d); c+=uLamp[i].w*max(dot(n,normalize(d))*.6+.4,0.)/(1.+l*.9);} return c*vec3(1.,.66,.28)*2.6*uNight; }`;
  const FS = `#version 300 es
  precision highp float; in vec3 vW,vB,vO; flat in vec3 vN,vC; flat in vec2 vM; in vec4 vS; out vec4 o;
  uniform float uPt,uWire,uFill,uLit,uTex; uniform int uMode; uniform vec3 uInk;` + LIGHT + `
  float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
  void main(){
    if(uMode==1){ vec2 q=gl_PointCoord-.5; if(vM.y>uPt||dot(q,q)>.25) discard; o=vec4(uInk,1.); return; }
    vec3 d=fwidth(vB), a=smoothstep(vec3(0.),d*1.25,vB); float e=1.-min(a.x,min(a.y,a.z));
    if(vM.y>=uFill){ if(vM.y>=uWire||e<.45) discard; o=vec4(uInk,1.); return; }
    vec3 c=vC; int m=int(vM.x+.5); vec3 n=vN; if(!gl_FrontFacing) n=-n;
    vec3 an=abs(vN); vec2 uv= an.y>.6? vO.xz : an.x>an.z? vO.zy : vO.xy;
    float t=0.;
    if(m==1){ vec2 b=uv*vec2(3.2,7.); b.x+=floor(b.y)*.5; vec2 f=fract(b); t=(f.x<.07||f.y<.13)?.34:(h(floor(b))-.5)*.3; }
    else if(m==2){ vec2 b=uv*vec2(1.7,2.6); b.x+=floor(b.y)*.5+h(vec2(floor(b.y),1.))*.3; vec2 f=fract(b); t=(f.x<.05||f.y<.08)?-.2:(h(floor(b))-.5)*.2; }
    else if(m==4){ t=(h(floor(vO.xz*5.))-.5)*.1; }
    else if(m==5){ t=(h(vec2(floor(uv.x*9.),1.))-.5)*.25; }
    c*=1.+t*uTex;
    float nl=max(dot(n,uSun),0.), sh=nl>0.?shadow(vS):0.;
    vec3 day=c*( mix(vec3(.40,.45,.58),vec3(.50,.60,.74),n.y*.5+.5) + vec3(1.02,.90,.70)*nl*sh );
    vec3 ngt=c*( mix(vec3(.07,.10,.21),vec3(.12,.18,.34),n.y*.5+.5) + vec3(.20,.28,.46)*nl*sh + lights(vW,n) );
    vec3 lit=mix(day,ngt,uNight);
    if(m==3) lit=mix(mix(day,c*1.05,.45),c*1.25+vec3(.12,.08,0.),uNight);
    vec3 col=mix(mix(c,uInk,e*.55),lit,uLit);
    o=vec4(col,1.); }`;
  const RIM = `float rim(float a){ return ${R.toFixed(1)}*(1.+.055*sin(3.*a+1.)+.035*sin(5.*a+2.4)); }`;
  const WVS = `#version 300 es
  layout(location=0) in vec2 aP; uniform mat4 uVP,uL; uniform float uT; out vec3 vW; out vec4 vS;
  void main(){ vec3 p=vec3(aP.x,${SEA},aP.y); float k=exp(-length(aP)*.018);
    p.y+=k*(.13*sin(p.x*.55+uT*1.1)+.11*sin(p.z*.7-uT*.9+p.x*.2)+.07*sin((p.x-p.z)*1.1+uT*1.7)); vW=p; vS=uL*vec4(p,1.); gl_Position=uVP*vec4(p,1.); }`;
  const WFS = `#version 300 es
  precision highp float; in vec3 vW; in vec4 vS; out vec4 o; uniform float uT,uSea; uniform vec3 uHor;` + LIGHT + RIM + `
  float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
  void main(){ float far=length(vW.xz-uEye.xz); vec3 n=normalize(cross(dFdy(vW),dFdx(vW))); if(n.y<0.) n=-n; n=normalize(mix(n,vec3(0,1,0),smoothstep(20.,110.,far)));
    float r=length(vW.xz), g=r-rim(atan(vW.x,vW.z)); vec3 V=normalize(uEye-vW);
    vec3 deep=mix(vec3(.015,.36,.62),vec3(.015,.055,.15),uNight), sh=mix(vec3(.13,.74,.78),vec3(.03,.16,.26),uNight);
    vec3 c=mix(sh,deep,smoothstep(0.,9.,g));
    float sd=mix(.72,1.,shadow(vS)); c*=mix(sd,1.,uNight)*(.86+.28*dot(n,uSun));
    float fr=pow(1.-max(dot(n,V),0.),4.); c=mix(c,uHor,fr*.55);
    // 輝く海: 太陽(月)の反射をきらめかせる
    vec3 H=normalize(uSun+V); float sp=pow(max(dot(n,H),0.),70.); vec2 q=vW.xz*vec2(1.5,3.4), cell=floor(q), cf=fract(q)-.5; float r0=h(cell), ph=fract(uT*.45+r0*9.); float tw=r0; float dotm=smoothstep(.5,.1,length(cf*vec2(1.1,2.6)))*smoothstep(0.,.25,ph)*smoothstep(.8,.35,ph);
    float path=pow(max(dot(normalize(vec3(n.x*.25,1.,n.z*.25)),H),0.),60.);
    float gl=step(.80,tw)*dotm*smoothstep(.35,1.,sin(vW.x*.16+uT*.3)*sin(vW.z*.13-uT*.22)*.5+.6)*smoothstep(130.,50.,far)*smoothstep(1.,5.,g)*(1.-uNight*.75);
    c+=gl*vec3(.75,.85,.8); c+=(sp*.45+step(.6,tw)*dotm*path*1.3*smoothstep(130.,30.,far))*mix(vec3(1.,.95,.78),vec3(.55,.65,.9),uNight);
    float w=sin(g*3.2-uT*1.3+sin(atan(vW.x,vW.z)*13.)*.7); float foam=smoothstep(1.9,.2,g)*smoothstep(.35,.75,w)+smoothstep(.45,.1,g); foam*=smoothstep(-1.2,-.2,g);
    c=mix(c,mix(vec3(1),vec3(.35,.45,.6),uNight),clamp(foam,0.,1.)*.8);
    c+=c*lights(vW,vec3(0,1,0))*1.5;
    c=mix(c,uHor,smoothstep(95.,330.,far)); o=vec4(c,uSea); o.rgb*=uSea; }`;
  const SVS = `#version 300 es
  void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.; gl_Position=vec4(p,.9999,1.); }`;
  const SFS = `#version 300 es
  precision highp float; out vec4 o; uniform mat4 uIVP; uniform vec2 uRes; uniform vec3 uEye,uSun,uHor; uniform float uNight,uSea,uT;
  float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
  void main(){ vec4 q=uIVP*vec4(gl_FragCoord.xy/uRes*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-uEye); float y=max(d.y,0.);
    vec3 z=mix(vec3(.10,.47,.86),vec3(.015,.03,.10),uNight); vec3 c=mix(uHor,z,1.-exp(-y*4.5));
    vec3 s=normalize(vec3(uSun.x,uSun.y,uSun.z)); float k=max(dot(d,s),0.); c+=mix(vec3(1.,.85,.5),vec3(.4,.5,.8),uNight)*(pow(k,18.)*.25+smoothstep(.9985,.9990,k));
    
    o=vec4(c*uSea,uSea); }`;
  const PVS = `#version 300 es
  layout(location=0) in vec3 aP; layout(location=1) in vec4 aC; layout(location=2) in float aS; uniform mat4 uVP; uniform float uH; out vec4 vC;
  void main(){ gl_Position=uVP*vec4(aP,1.); gl_PointSize=aS*uH/gl_Position.w; vC=aC; }`;
  const PFS = `#version 300 es
  precision highp float; in vec4 vC; out vec4 o; uniform int uPnt; void main(){ float a=vC.a; if(uPnt==1){ vec2 q=gl_PointCoord-.5; a*=smoothstep(.5,.05,length(q)); } o=vec4(vC.rgb*a,0.); }`;
  const DVS = `#version 300 es
  layout(location=0) in vec3 aP; uniform mat4 uL,uM; void main(){ gl_Position=uL*uM*vec4(aP,1.); }`;
  const DFS = `#version 300 es
  precision mediump float; void main(){}`;

  /* ---------- init ---------- */
  const canvas = document.createElement('canvas');
  canvas.className = 'world-canvas'; canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) { window.World = null; return; }

  function prog(v, f) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.linkProgram(p);
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const k = gl.getActiveUniform(p, i).name; u[k.replace('[0]', '')] = gl.getUniformLocation(p, k); }
    return { p, u };
  }
  let P;
  try { P = { main: prog(VS, FS), water: prog(WVS, WFS), sky: prog(SVS, SFS), pt: prog(PVS, PFS), depth: prog(DVS, DFS) }; }
  catch (e) { console.error(e); window.World = null; return; }

  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
  [[0,3,0],[1,3,12],[2,3,24],[3,2,36]].forEach(([l,n,o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 44, o); });
  const total = data.length / 11;

  const wv = []; { // 海: 中心ほど細かい同心円グリッド
    const N = 110, rr = []; for (let i = 0, r = .01; r < 260; i++) { rr.push(r); r += r < 10 ? 2 : .55 + (i-5)*.045; } rr.push(420);
    for (let j = 0; j < rr.length-1; j++) for (let i = 0; i < N; i++) {
      const p = (r, k) => [sin(k/N*2*PI)*r, cos(k/N*2*PI)*r]; const o = j%2*.5;
      const a = p(rr[j],i+o), b = p(rr[j+1],i+.5-o), c = p(rr[j+1],i+1.5-o), d = p(rr[j],i+1+o);
      wv.push(...a,...b,...c,...a,...c,...d);
    }
  }
  const wvao = gl.createVertexArray(); gl.bindVertexArray(wvao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(wv), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const MAXP = 6600, pbuf = new Float32Array(MAXP * 8), pvao = gl.createVertexArray(), pvbo = gl.createBuffer();
  gl.bindVertexArray(pvao); gl.bindBuffer(gl.ARRAY_BUFFER, pvbo); gl.bufferData(gl.ARRAY_BUFFER, pbuf.byteLength, gl.DYNAMIC_DRAW);
  [[0,3,0],[1,4,12],[2,1,28]].forEach(([l,n,o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 32, o); });

  const SH = 2048, dtex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, dtex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SH, SH);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR],[gl.TEXTURE_MAG_FILTER, gl.LINEAR],[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dtex, 0);
  gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  /* ---------- state ---------- */
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const st = {
    mode: 'hero', host: null, build: reduce ? 5 : 0, buildTo: 5, night: 0, driving: false, visible: false,
    yaw: -.12, pitch: .325, dragYaw: 0, px: 0, py: 0, keys: {}, target: null, near: null, touched: false, big: false,
    car: { x: 0, z: ROAD, a: PI/2, v: 0, ang: 0 }, cam: null, t: 0, dpr: min(devicePixelRatio || 1, 1.75), ink: [.06,.16,.30]
  };
  const cb = { near() {}, labels() {}, drove() {} };
  let W = 1, H = 1, VP = ident();

  function resize() {
    if (!st.host) return;
    const w = st.host.clientWidth, h = st.host.clientHeight;
    const cw = max(1, w*st.dpr|0), ch = max(1, h*st.dpr|0);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    W = w; H = h;
  }

  function stepCar(dt) {
    const c = st.car, k = st.keys; let gas = 0, steer = 0;
    if (st.driving && (k.up || k.down || k.left || k.right)) { st.target = null; st.touched = true; gas = (k.up?1:0) - (k.down?.7:0); steer = (k.left?1:0) - (k.right?1:0); }
    else if (st.target) {
      const dx = st.target[0]-c.x, dz = st.target[1]-c.z, d = hypot(dx, dz);
      let da = atan2(dx, dz) - c.a; da = atan2(sin(da), cos(da));
      steer = clamp(da*2.2, -1, 1); gas = abs(da) > 2 ? .45 : .9;
      if (d < 1) { st.target = null; }
    } else if (!st.touched) { // 誰も触っていないときは環状道路を周回
      c.ang += dt * .2; const g = ROAD;
      const tx = sin(c.ang+.12)*g, tz = cos(c.ang+.12)*g;
      c.x = sin(c.ang)*g; c.z = cos(c.ang)*g; c.a = atan2(tx-c.x, tz-c.z); c.v = 0; return;
    }
    c.v += gas * 16 * dt; c.v *= Math.exp(-2.1 * dt); if (abs(c.v) < .02) c.v = 0;
    c.a += steer * dt * 2.7 * clamp(abs(c.v)/3, 0, 1) * (c.v < 0 ? -1 : 1);
    c.x += sin(c.a)*c.v*dt; c.z += cos(c.a)*c.v*dt;
    for (const [hx, hz, r] of hits) {
      const dx = c.x-hx, dz = c.z-hz, d = hypot(dx, dz), m = r + .55;
      if (d < m) { const nx = dx/(d||1), nz = dz/(d||1); c.x = hx+nx*m; c.z = hz+nz*m; c.v *= .96;
        if (st.target) { const s = (nx*(st.target[1]-c.z) - nz*(st.target[0]-c.x)) > 0 ? 1 : -1; c.x += -nz*s*dt*3; c.z += nx*s*dt*3; } }
    }
    const rr = hypot(c.x, c.z), lim = rim(atan2(c.x, c.z))*.92; if (rr > lim) { c.x *= lim/rr; c.z *= lim/rr; c.v *= .94; }
    c.ang = atan2(c.x, c.z);
  }
  function checkNear() {
    let n = null, bd = 1e9;
    if (st.touched) for (const l of LM) { const d = hypot(st.car.x-l.x, st.car.z-l.z) - l.hit; if (d < 1.9 && d < bd) { bd = d; n = l.id; } }
    if (n !== st.near) { st.near = n; cb.near(n); }
  }

  /* 花火 */
  const sparks = [];
  function burst(x, y, z, n = 90, c) {
    const cols = [[1,.79,.24],[.12,.95,.4],[1,.35,.25],[.35,.6,1],[1,.45,.75]]; c = c || cols[random()*cols.length|0];
    for (let i = 0; i < n && sparks.length < 1500; i++) {
      const u = random()*2-1, a = random()*2*PI, s = 5.6+random()*1.1, q = Math.sqrt(1-u*u);
      sparks.push({ x, y, z, vx: q*cos(a)*s, vy: u*s, vz: q*sin(a)*s, l: 1, d: .5+random()*.25, c });
    }
  }
  let nextFw = 0;

  function camera(dt) {
    const asp = W/H, port = asp < .9; let e, c, sx = 0, sy = 0, fov = .56;
    const tcam = {};
    if (st.mode === 'hero' && st.driving) {
      const k = st.car; const a = st.cam && st.cam.fa !== undefined ? st.cam.fa : k.a; let d = k.a - a; d = atan2(sin(d), cos(d));
      const fa = a + d * min(1, dt*2.2); const D = port ? 11 : 9.5;
      tcam.e = [k.x - sin(fa)*D, 4.6, k.z - cos(fa)*D]; tcam.c = [k.x + sin(fa)*2.5, 1.1, k.z + cos(fa)*2.5]; tcam.fa = fa; tcam.s = [0, port ? -.05 : -.12]; fov = .85;
    } else {
      let yaw = st.yaw + st.dragYaw + (reduce ? 0 : sin(st.t*.12)*.12) + st.px*.06, D, pit = st.pitch + st.py*.03;
      if (st.mode === 'pipeline') { yaw = st.dragYaw + (reduce ? .5 : st.t*.1); D = max(51, 68/asp); pit = .42; tcam.c = [0, -.4, 0]; tcam.s = [0, 0]; }
      else if (st.mode === 'finale') { yaw = st.dragYaw + sin(st.t*.08)*.35 + .15; D = asp > 1.3 ? 60 : port ? 84 : 68; pit = .2; tcam.c = [0, 3, 0]; tcam.s = [0, port ? -.5 : -.36]; }
      else { D = port ? clamp(43/asp, 56, 96) : clamp(63*1.55/asp, 58, 88); tcam.c = [0, 1.6, 0]; tcam.s = port ? [0, -.40] : [.36, -.17]; pit += port ? .16 : 0; }
      tcam.e = [sin(yaw)*cos(pit)*D + tcam.c[0], sin(pit)*D + tcam.c[1], cos(yaw)*cos(pit)*D + tcam.c[2]];
    }
    if (!st.cam || st.cam.mode !== st.mode) st.cam = { e: tcam.e, c: tcam.c, s: tcam.s, fov };
    const k = 1 - Math.exp(-dt * 3.2), L = (a, b) => a.map((v, i) => lerp(v, b[i], k));
    st.cam = { e: L(st.cam.e, tcam.e), c: L(st.cam.c, tcam.c), s: L(st.cam.s, tcam.s), fov: lerp(st.cam.fov, fov, k), fa: tcam.fa, mode: st.mode };
    e = st.cam.e; c = st.cam.c; [sx, sy] = st.cam.s;
    VP = M(T(sx, sy, 0), persp(st.cam.fov, asp, 1.5, 460), look(e, c));
    // T はクリップ空間なので w を掛けた平行移動にする
    const V = mul(persp(st.cam.fov, asp, 1.5, 460), look(e, c));
    for (let i = 0; i < 4; i++) { V[i*4] += sx*V[i*4+3]; V[i*4+1] += sy*V[i*4+3]; }
    VP = V;
  }
  function inv(m) {
    const r = new Array(16), a = m, b = [];
    b[0]=a[0]*a[5]-a[1]*a[4];b[1]=a[0]*a[6]-a[2]*a[4];b[2]=a[0]*a[7]-a[3]*a[4];b[3]=a[1]*a[6]-a[2]*a[5];b[4]=a[1]*a[7]-a[3]*a[5];b[5]=a[2]*a[7]-a[3]*a[6];
    b[6]=a[8]*a[13]-a[9]*a[12];b[7]=a[8]*a[14]-a[10]*a[12];b[8]=a[8]*a[15]-a[11]*a[12];b[9]=a[9]*a[14]-a[10]*a[13];b[10]=a[9]*a[15]-a[11]*a[13];b[11]=a[10]*a[15]-a[11]*a[14];
    const d = 1/(b[0]*b[11]-b[1]*b[10]+b[2]*b[9]+b[3]*b[8]-b[4]*b[7]+b[5]*b[6]);
    r[0]=(a[5]*b[11]-a[6]*b[10]+a[7]*b[9])*d;r[1]=(a[2]*b[10]-a[1]*b[11]-a[3]*b[9])*d;r[2]=(a[13]*b[5]-a[14]*b[4]+a[15]*b[3])*d;r[3]=(a[10]*b[4]-a[9]*b[5]-a[11]*b[3])*d;
    r[4]=(a[6]*b[8]-a[4]*b[11]-a[7]*b[7])*d;r[5]=(a[0]*b[11]-a[2]*b[8]+a[3]*b[7])*d;r[6]=(a[14]*b[2]-a[12]*b[5]-a[15]*b[1])*d;r[7]=(a[8]*b[5]-a[10]*b[2]+a[11]*b[1])*d;
    r[8]=(a[4]*b[10]-a[5]*b[8]+a[7]*b[6])*d;r[9]=(a[1]*b[8]-a[0]*b[10]-a[3]*b[6])*d;r[10]=(a[12]*b[4]-a[13]*b[2]+a[15]*b[0])*d;r[11]=(a[9]*b[2]-a[8]*b[4]-a[11]*b[0])*d;
    r[12]=(a[5]*b[7]-a[4]*b[9]-a[6]*b[6])*d;r[13]=(a[0]*b[9]-a[1]*b[7]+a[2]*b[6])*d;r[14]=(a[13]*b[1]-a[12]*b[3]-a[14]*b[0])*d;r[15]=(a[8]*b[3]-a[9]*b[1]+a[10]*b[0])*d;
    return r;
  }

  /* 動くものの一覧 [part, matrix] */
  function movers() {
    const t = reduce ? 1 : st.t, o = [], c = st.car, L = lm('odd'), P2 = lm('proxi'), G = lm('gl');
    const bob = abs(c.v) > .5 || !st.touched ? sin(t*22)*.012 : 0;
    o.push(['car', M(T(c.x, .06+bob, c.z), RY(c.a), S(1.15))]);
    o.push(['die1', M(T(L.x-.62, 1.25+sin(t*1.3)*.08, L.z+.35), RY(t*.5), RX(.6), RZ(.5))]);
    o.push(['die2', M(T(L.x+.85, .95+sin(t*1.7+1)*.08, L.z+.35), RY(-t*.7), RX(.5), RZ(.7))]);
    const ey = 2.75+sin(t)*.1, E0 = st.cam ? st.cam.e : [0,10,40], ex = L.x+.25, ez = L.z-.45, dx = E0[0]-ex, dz = E0[2]-ez; o.push(['eye', M(T(ex, ey, ez), RY(atan2(dx, dz)+sin(t*.7)*.18), RX(-.3), S(1.15))]);
    o.push(['glcube', M(T(G.x+1.3, 3.7+sin(t*1.1)*.1, G.z+.1), RY(t*.8), RX(.6))]);
    for (let i = 0; i < 3; i++) { const u = (t*.22+i/3)%1, a = -.2, x = lerp(-1.1, 1.1, u), y = 1.1+sin(u*PI)*1.5;
      o.push(['plane', M(T(P2.x, 0, P2.z), RY(a), T(x, y, 0), RY(PI/2), RX(-cos(u*PI)*.8), S(sin(u*PI)*.5+.45))]); }
    const ba = 2.66+sin(t*.05)*.1; if (st.mode !== 'pipeline' && !(st.mode === 'hero' && W < H*.9)) o.push(['boat', M(T(sin(ba)*50, SEA+.05+sin(t*1.2)*.07, cos(ba)*50), RY(ba+(cos(t*.05)>0?PI/2:-PI/2)), RZ(sin(t)*.06), S(1.7))]);
    if (st.mode !== 'pipeline') {
      if (!(st.mode === 'hero' && W < H*.9))       for (let i = 0; i < 7; i++) { const a = PI + (i-3)*.42 + sin(t*.02+i)*.16, r = 62+i%3*16; o.push(['cloud', M(T(sin(a)*r, 8+i%4*2.8, cos(a)*r), S(1.5+i%3*.55))]); }
      for (let i = 0; i < 4; i++) { const a = t*.3+i*.5, r = 9+i*1.7; o.push(['gull', M(T(sin(a)*r, 9.5+i*.6+sin(t+i)*.4, cos(a)*r), RY(a+PI/2), RZ(.3+sin(t*5+i)*.12), S(.75))]); }
    }
    return o;
  }

  const STARS = Array.from({ length: 260 }, () => { const a = PI + (rnd()-.5)*2.6, y = 14 + rnd()*rnd()*150; return [sin(a)*260, y, cos(a)*260, rnd()*6, .4+rnd(), .55+rnd()*rnd()*1.3]; });
  const STATIC = ['island','castle','toku','gl','oddbase','proxi','ai','town'];
  const sStart = parts.island[0];
  const SUN = norm([-.42, .62, .5]);
  const LV = mul(ortho(23, 1, 90), look([SUN[0]*45, SUN[1]*45, SUN[2]*45], [0, 0, 0]));
  const I = ident();

  function draw(dt) {
    resize(); camera(dt);
    const mv = movers(), b = st.build, sea = st.mode === 'pipeline' ? 0 : 1;
    const drawAll = (u, skipCloud) => {
      gl.uniformMatrix4fv(u.uM, false, I);
      for (const s of STATIC) gl.drawArrays(gl.TRIANGLES, parts[s][0], parts[s][1]);
      for (const [p, m] of mv) { if (skipCloud && (p === 'cloud')) continue; gl.uniformMatrix4fv(u.uM, false, m); gl.drawArrays(gl.TRIANGLES, parts[p][0], parts[p][1]); }
    };
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    // 影
    if (b > 3) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, SH, SH); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(P.depth.p); gl.uniformMatrix4fv(P.depth.u.uL, false, LV); gl.bindVertexArray(vao);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); drawAll(P.depth.u, true); gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, dtex);
    const n = st.night, hor = [lerp(.70,.07,n), lerp(.89,.13,n), lerp(.97,.30,n)];
    const L8 = new Float32Array(32); lamps.slice(0, 8).forEach((l, i) => L8.set(l, i*4));
    const common = u => {
      gl.uniformMatrix4fv(u.uVP, false, VP); u.uL && gl.uniformMatrix4fv(u.uL, false, LV); u.uSun && gl.uniform3fv(u.uSun, SUN);
      gl.uniform1f(u.uNight, n); u.uSh && gl.uniform1i(u.uSh, 0); u.uLamp && gl.uniform4fv(u.uLamp, L8); u.uEye && gl.uniform3fv(u.uEye, st.cam.e); u.uHor && gl.uniform3fv(u.uHor, hor); u.uT && gl.uniform1f(u.uT, st.t);
    };
    const mu = P.main.u;
    gl.useProgram(P.main.p); common(mu); gl.bindVertexArray(vao); gl.uniform3fv(mu.uInk, st.ink);
    gl.uniform1f(mu.uPt, clamp(b, 0, 1)*1.05); gl.uniform1f(mu.uWire, clamp(b-1, 0, 1)*1.05); gl.uniform1f(mu.uFill, clamp(b-2, 0, 1)*1.05);
    gl.uniform1f(mu.uLit, clamp(b-3, 0, 1)); gl.uniform1f(mu.uTex, clamp(b-4, 0, 1)); gl.uniform1f(mu.uPS, max(2, 2.6*st.dpr));
    gl.uniform1i(mu.uMode, 0); if (b > 1) drawAll(mu);
    if (b < 2.2) { gl.uniform1i(mu.uMode, 1); gl.uniformMatrix4fv(mu.uM, false, I); gl.drawArrays(gl.POINTS, sStart, parts.town[0]+parts.town[1]); }
    if (sea) {
      gl.useProgram(P.water.p); common(P.water.u); gl.uniform1f(P.water.u.uSea, 1); gl.bindVertexArray(wvao); gl.drawArrays(gl.TRIANGLES, 0, wv.length/2);
      gl.useProgram(P.sky.p); common(P.sky.u); gl.uniform1f(P.sky.u.uSea, 1); gl.uniform2f(P.sky.u.uRes, canvas.width, canvas.height); gl.uniformMatrix4fv(P.sky.u.uIVP, false, inv(VP));
      gl.depthFunc(gl.LEQUAL); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS);
    }
    // 光るもの (灯台のビーム・花火)
    if (n > .3) {
      let k = 0; const push = (x,y,z,r,g,bl,a,s) => { pbuf.set([x,y,z,r,g,bl,a,s], k*8); k++; };
      const l = lamps[lamps.length-1], a = st.t*.5; 
      for (const o of [0, PI]) { const f = (q, s) => [l[0]+sin(a+o+q)*s, l[2]+cos(a+o+q)*s]; const [x1,z1] = f(-.07,30), [x2,z2] = f(.07,30);
        push(l[0],l[1],l[2],1,.86,.5,.55*n,1); push(x1,l[1]+.8,z1,1,.86,.5,0,1); push(x2,l[1]+.8,z2,1,.86,.5,0,1); }
      const beams = k;
      for (const s of STARS) push(s[0],s[1],s[2],.85,.9,1,(.35+.65*abs(sin(st.t*s[4]+s[3])))*n, s[5]);
      for (const q of lamps) push(q[0],q[1],q[2],1,.7,.3,.5*n, q[3] > 1 ? 5 : 1.6);
      for (const s of sparks) { const al = min(.9,s.l*1.6)*min(1,(1-s.l)*6+.15); for (let q = 0; q < 4; q++) push(s.x-s.vx*q*.055, s.y-s.vy*q*.055, s.z-s.vz*q*.055, s.c[0],s.c[1],s.c[2], al*(1-q*.24), .44-q*.07); }
      gl.useProgram(P.pt.p); gl.uniformMatrix4fv(P.pt.u.uVP, false, VP); gl.uniform1f(P.pt.u.uH, canvas.height*1.4);
      gl.bindVertexArray(pvao); gl.bindBuffer(gl.ARRAY_BUFFER, pvbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pbuf, 0, k*8);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      gl.uniform1i(P.pt.u.uPnt, 0); gl.drawArrays(gl.TRIANGLES, 0, beams);
      gl.uniform1i(P.pt.u.uPnt, 1); gl.drawArrays(gl.POINTS, beams, k-beams);
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
  }

  function project(x, y, z) {
    const v = VP, w = v[3]*x+v[7]*y+v[11]*z+v[15];
    return [(v[0]*x+v[4]*y+v[8]*z+v[12])/w*.5*W+W/2, H/2-(v[1]*x+v[5]*y+v[9]*z+v[13])/w*.5*H, w];
  }
  function ground(px, py) { // 画面座標 → 地面(y=0)
    const m = inv(VP), nx = px/W*2-1, ny = 1-py/H*2;
    const f = z => { const x = m[0]*nx+m[4]*ny+m[8]*z+m[12], y = m[1]*nx+m[5]*ny+m[9]*z+m[13], q = m[2]*nx+m[6]*ny+m[10]*z+m[14], w = m[3]*nx+m[7]*ny+m[11]*z+m[15]; return [x/w,y/w,q/w]; };
    const a = f(-1), b = f(1), t = a[1]/(a[1]-b[1]); if (!(t > 0 && t < 1)) return null;
    const x = lerp(a[0],b[0],t), z = lerp(a[2],b[2],t); return hypot(x, z) < rim(atan2(x, z))*1.02 ? [x, z] : null;
  }

  let last = 0, slow = 0, frames = 0;
  function tick(now) {
    requestAnimationFrame(tick);
    const raw = (now - last) / 1000; last = now;
    if (!st.visible || !st.host || document.hidden) return;
    const dt = clamp(raw, .001, .05);
    // 重い端末では解像度を下げる
    if (raw < .3) { frames++; slow += raw; if (frames === 50) { if (slow/50 > .026 && st.dpr > .8) st.dpr = max(.75, st.dpr*.8); frames = slow = 0; } }
    st.t += dt;
    if (st.build !== st.buildTo) { const d = st.buildTo - st.build, s = dt * (st.mode === 'pipeline' ? 2.4 : 1.35); st.build = abs(d) < s ? st.buildTo : st.build + Math.sign(d)*s; }
    if (st.build > 3.5) stepCar(dt);
    if (st.mode === 'hero') checkNear();
    if (st.mode === 'finale') {
      nextFw -= dt; if (nextFw < 0 && !reduce) { nextFw = st.big ? .3+random()*.45 : 1.6+random()*1.8; burst((random()<.5?-1:1)*(W<H?4+random()*9:15+random()*17), 14+random()*9, -10-random()*8, st.big ? 130 : 80); }
      for (let i = sparks.length-1; i >= 0; i--) { const s = sparks[i]; s.vx *= .975; s.vz *= .975; s.vy = s.vy*.975 - 1.5*dt; s.x += s.vx*dt; s.y += s.vy*dt; s.z += s.vz*dt; s.l -= s.d*dt; if (s.l <= 0) sparks.splice(i, 1); }
    }
    draw(dt);
    if (st.mode === 'hero') cb.labels(LM.map(l => [l.id, ...project(l.x, l.top, l.z)]), st.driving, st.build);
  }
  requestAnimationFrame(tick);

  window.World = {
    canvas, state: st, on: (k, f) => { cb[k] = f; }, burst, ground, project,
    mount(host, mode) {
      if (st.host === host) { st.visible = true; return; }
      st.host = host; st.mode = mode; st.visible = true; st.cam = null; st.dragYaw = 0; sparks.length = 0;
      st.night = mode === 'finale' ? 1 : 0; st.ink = mode === 'pipeline' ? [.62,.85,1] : [.06,.16,.30];
      if (mode !== 'hero') st.driving = false;
      if (mode !== 'pipeline' && st.build > .5) st.build = st.buildTo = 5;
      host.prepend(canvas); resize();
    },
    hide() { st.visible = false; }
  };
})();
