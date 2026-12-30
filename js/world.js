/* 島の3Dシーン。ライブラリなしの生WebGL2。
   時刻(hour)で光が変わり、カメラ(shot)はスクロールに合わせて切り替わる。
   build 0..5 は 頂点→線→面→光→質感 の組み立て段階 */
(function () {
  'use strict';
  const { sin, cos, PI, hypot, atan2, min, max, abs, random, exp } = Math;
  const { clamp, lerp, ident, mul, T, S, RX, RY, RZ, M, norm, persp, ortho, look, rnd } = Geo.m;
  const { data, parts, LM, lm, lamps, flags, hits, rim, pol, R, SEA, ROAD } = Geo;
  const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const ease = t => t * t * (3 - 2 * t);
  const wrap = a => atan2(sin(a), cos(a));

  /* ---------- shaders ---------- */
  const NOISE = `
  float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }`;
  const VS = `#version 300 es
  layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in vec2 aM; layout(location=4) in float aA;
  uniform mat4 uVP,uM,uL; uniform float uPS;
  out vec3 vW,vB,vO,vN; flat out vec3 vC; flat out vec2 vM; out vec4 vS; out float vA;
  void main(){ vec4 w=uM*vec4(aP,1.); vW=w.xyz; vO=aP; vN=mat3(uM)*aN; vC=aC; vM=aM; vA=aA;
    int i=gl_VertexID%3; vB=vec3(i==0,i==1,i==2); vS=uL*vec4(w.xyz+normalize(vN)*.06,1.); gl_Position=uVP*w; gl_PointSize=uPS; }`;
  const LIGHT = `
  uniform vec3 uSun,uSunC,uAmbL,uAmbH,uEye,uHor; uniform float uNight; uniform highp sampler2DShadow uSh; uniform vec4 uLamp[8];
  float shadow(vec4 s){ vec3 p=s.xyz*.5+.5; if(p.x<0.||p.x>1.||p.y<0.||p.y>1.||p.z>1.) return 1.; float a=0.;
    for(int i=0;i<9;i++){ vec2 o=(vec2(i%3,i/3)-1.)*1.25/2048.; a+=texture(uSh,vec3(p.xy+o,p.z-.0014)); } return a/9.; }
  vec3 lights(vec3 w,vec3 n){ vec3 c=vec3(0); for(int i=0;i<8;i++){ vec3 d=uLamp[i].xyz-w; float l=dot(d,d); c+=uLamp[i].w*max(dot(n,normalize(d))*.6+.4,0.)/(1.+l*.7);} return c*vec3(1.,.62,.25)*2.4*uNight; }
  vec3 grade(vec3 c){ c=max(c,0.); c=(1.-exp(-c*1.62))*1.09; float l=dot(c,vec3(.3,.59,.11)); return mix(vec3(l),c,1.2); }`;
  const RIM = `float rim(float a){ return ${R.toFixed(1)}*(1.+.055*sin(3.*a+1.)+.035*sin(5.*a+2.4)); }`;
  const FS = `#version 300 es
  precision highp float; in vec3 vW,vB,vO,vN; flat in vec3 vC; flat in vec2 vM; in vec4 vS; in float vA; out vec4 o;
  uniform float uPt,uWire,uFill,uLit,uTex,uClip,uGlow; uniform int uMode,uGround; uniform vec3 uInk; uniform sampler2D uAO; uniform float uMk,uFa; uniform vec4 uCar;` + LIGHT + NOISE + RIM + `
  vec3 lawn(vec2 p){ return mix(vec3(.33,.62,.25),vec3(.50,.76,.31),smoothstep(.25,.8,vn(p*.55)*.6+vn(p*1.9)*.4))*mix(1.,.9+.2*vn(p*14.),uTex)*(1.+uTex*((vn(p*vec2(34.,26.))-.5)*.34+(vn(p*vec2(70.,58.))-.5)*.24)); }
  void main(){
    if(vW.y<uClip) discard;
    float fade=uFa; if(uMk>.5&&uGround==0&&uClip<-50.){ vec2 q=mod(floor(gl_FragCoord.xy),4.); float ds=length(vW-uEye); if(ds<4.2+1.1*fract(q.x*.4375+q.y*.6875)||(!gl_FrontFacing&&ds<11.)) discard; } if(uCar.w>.5&&uMk>.5&&vW.y>.25){ vec3 D=uCar.xyz-uEye; float L=length(D); D/=L; float tt=dot(vW-uEye,D), dd=length(vW-uEye-D*tt); if(tt<L-1.3&&dd<.35+1.9*tt/L){ vec2 q=mod(floor(gl_FragCoord.xy),2.); fade=.25; } }
    if(uMode==1){ vec2 q=gl_PointCoord-.5; if(vM.y>uPt||dot(q,q)>.25) discard; o=vec4(uInk,1.); return; }
    vec3 d=fwidth(vB), a=smoothstep(vec3(0.),d*1.25,vB); float e=1.-min(a.x,min(a.y,a.z));
    if(vM.y>=uFill){ float md=max(d.x,max(d.y,d.z)); if(vM.y>=uWire||e<.45||md>.42) discard; o=vec4(mix(uInk,uHor,clamp(md*2.6-.12,0.,.72)),1.); return; }
    vec3 c=vC; int m=int(vM.x+.5); vec3 n=normalize(vN); vec3 V=normalize(uEye-vW); if(!gl_FrontFacing&&dot(n,V)<0.) n=-n;
    vec3 an=abs(n); vec2 uv= an.y>.6? vO.xz : an.x>an.z? vO.zy : vO.xy; float t=0., ao=vA, snd=0.;
    if(uGround==1){ ao=mix(vA,texture(uAO,vW.xz/34.+.5).r,step(-.03,vW.y)); 
      if(m==4){ snd=smoothstep(.83,.885,length(vW.xz)/rim(atan(vW.x,vW.z))+(vn(vO.xz*.9)-.5)*.10+(vn(vO.xz*4.)-.5)*.02); c=mix(lawn(vO.xz),vec3(.93,.80,.56)*(.94+.1*vn(vO.xz*2.3)),snd); t+=snd*((vn(vO.xz*46.)-.5)*.13+(vn(vO.xz*95.+3.)-.5)*.16)*smoothstep(34.,9.,length(uEye-vW)); }
      else t=(vn(vO.xz*8.)-.5)*.16+(vn(vO.xz*23.+7.)-.5)*.20+(vn(vO.xz*61.)-.5)*.10+(vn(vO.xz*vec2(150.,170.))-.5)*.16+(vn(vO.xz*1.3)-.5)*.14;
      if(m!=4&&vW.y>.03){ float ed=m==2?abs(vO.x)-.58:abs(length(vO.xz)-${ROAD.toFixed(2)})-.86; ed+=(vn(vO.xz*5.)-.5)*.30+(vn(vO.xz*21.)-.5)*.16; float k=smoothstep(-.03,.05,ed); if(m==0) c=mix(c,c*.80,smoothstep(-.34,-.04,ed)); c=mix(c,lawn(vO.xz),k); if(k>.5){ m=4; t=0.; } } }
    else if(vW.y<1.6&&m!=3) t-=.0;
    if(uGround==1&&(snd>.5||(m==0&&vC.r>vC.b+.15))) c*=mix(vec3(1.),vec3(1.45,1.16,.80),uNight);
    if(m==1){ vec2 b=uv*vec2(3.,6.5); b.x+=floor(b.y)*.5; vec2 f=fract(b), g=smoothstep(vec2(0.),vec2(.09,.16),f)*smoothstep(vec2(0.),vec2(.09,.16),1.-f); t=mix(.42,(h(floor(b))-.5)*.34,g.x*g.y); }
    else if(m==2||m==10){ float N=11.; vec2 b=m==10?vec2((atan(n.x,n.z)/6.283185+.5)*N,vO.y*3.3):uv*vec2(1.75,3.3)+.11; vec2 w2=m==10?vec2(b.x*.43,vO.y):uv; float row=floor(b.y); b.x+=(m==10?.5*mod(row,2.):row*.5+h(vec2(row,1.))*.34); b+=(vec2(vn(uv*7.+vO.y),vn(uv*7.+9.))-.5)*vec2(.05,.07); vec2 id=vec2(m==10?mod(floor(b.x),N):floor(b.x),row), f=fract(b), e2=min(f,1.-f)*vec2(m==10?.44:.57,.30); float g=smoothstep(.006,.034,min(e2.x,e2.y)), k=h(id), k2=h(id+7.3); float gr=(vn(w2*23.)-.5)*.13+(vn(w2*51.)-.5)*.07-smoothstep(.72,.9,vn(w2*11.+k*9.))*.12;
      t=mix(-.34,(k-.5)*.22+gr,g); c*=mix(vec3(1.),mix(vec3(1.05,.985,.90),vec3(.93,.975,1.05),k2),uTex*g); float ms=smoothstep(1.3,.0,vO.y+vn(vO.xz*2.6+vO.y)*.9-.35)*smoothstep(.35,.65,vn(vO.xz*4.+vO.y*3.)); c=mix(c,vec3(.36,.45,.24),ms*.55*uTex); }
    else if(m==13){ t=(vn(uv*4.7+dot(vO,vec3(.7,1.1,.9)))-.5)*.12+(vn(uv*29.)-.5)*.09-smoothstep(.76,.92,vn(uv*11.+3.))*.10; }
    else if(m==11){ float ln=vn(vec2(uv.y*2.+vC.r*40.,uv.x*1.3)); t=(vn(vec2(uv.x*1.6+vC.g*30.,uv.y*44.+ln*3.))-.5)*.34+(vn(vec2(uv.x*5.,uv.y*110.))-.5)*.16-smoothstep(.80,.93,vn(vec2(uv.x*3.1+vC.r*60.,uv.y*15.)))*.28; c=mix(c,vec3(dot(c,vec3(.33)))*vec3(1.05,1.,.93),.28*uTex); }
    else if(m==999){ vec2 b=uv*vec2(1.5,2.3); b.x+=floor(b.y)*.5+h(vec2(floor(b.y),1.))*.3; vec2 f=fract(b), g=smoothstep(vec2(0.),vec2(.05,.08),f)*smoothstep(vec2(0.),vec2(.05,.08),1.-f); t=mix(-.24,(h(floor(b))-.5)*.2+(vn(uv*8.)-.5)*.12+(vn(uv*26.)-.5)*.22-smoothstep(.70,.86,vn(uv*5.+3.))*.16,g.x*g.y); }
    else if(m==5){ t=(vn(vec2(uv.x*38.+vn(uv*2.)*3.,uv.y*1.5))-.5)*.32+(vn(vec2(uv.x*90.,uv.y*4.))-.5)*.16; }
    if(m==8) t=(vn(vO.xz*7.+vO.y*5.)-.5)*.5+(vn(vO.xy*15.+vO.z*9.)-.5)*.36;
    else if(m==9){ vec2 b=vec2(vO.x*4.+vO.z*.0,length(vO.yz)*5.+vO.y*3.); b.x+=floor(b.y)*.5; vec2 f=fract(b); t=mix(-.32,(h(floor(b))-.5)*.3+.1*f.y,smoothstep(0.,.12,f.x)*smoothstep(0.,.16,f.y)); }
    if((m==0||m==7)&&uGround==0) t=((vn(vO.xz*4.3+vO.y*3.1)-.5)*.17+(vn(vO.xz*19.+vO.y*13.)-.5)*.11)*(m==0?.45:.2);
    { vec3 sx=dFdx(vW), sy=dFdy(vW), r1=cross(sy,n), r2=cross(n,sx); float det=dot(sx,r1); vec2 dh=vec2(dFdx(t),dFdy(t))*(m==1?.11:m==2||m==10?.075:m==13?.05:m==11||m==5?.03:m==9?.13:m==8?.10:uGround==1&&m==0?.012:.05)*uTex*smoothstep(46.,14.,length(uEye-vW)); vec3 gg=dh.x*r1+dh.y*r2; float gl2=length(gg), ad=abs(det); if(ad>1e-10&&gl2>0.) n=normalize(n-sign(det)*gg/ad*min(1.,.32*ad/gl2)); }
    c*=1.+t*uTex; ao=mix(1.,ao,uLit);
    float nl=dot(n,uSun), wr=max((nl+.12)/1.12,0.), sh=nl>-.1?shadow(vS):0.; float up=n.y*.5+.5;
    vec3 amb=mix(uAmbL,uAmbH,up)*ao; float rimL=pow(1.-max(dot(n,V),0.),3.);
    vec3 bounce=vec3(.32,.42,.16)*max(-n.y*.5+.35,0.)*smoothstep(2.5,0.,vW.y)*(1.-uNight)*.5;
    vec3 lit=c*(amb+bounce*ao+uSunC*wr*sh*mix(.75,1.,ao)+lights(vW,n)*mix(.5,1.,ao))+uAmbH*rimL*.16*ao;
    if(m==0&&vC.r>.97&&vC.g>.5&&vC.g<.85) lit+=c*.42;
    vec3 H=normalize(uSun+V); lit+=uSunC*pow(max(dot(n,H),0.),36.)*sh*.10; if(m==7){ vec3 rr=reflect(-V,n); vec3 en=mix(vec3(.16,.26,.16)*(uAmbH+uSunC*.4),mix(uHor,uAmbH*vec3(.55,.8,1.15),smoothstep(.1,.8,rr.y)),smoothstep(-.12,.1,rr.y)); float fr=.09+.75*pow(1.-max(dot(n,V),0.),4.); lit=mix(lit,en*1.15,fr*ao); lit+=uSunC*pow(max(dot(n,H),0.),240.)*sh*1.5; }
    if(m==12){ vec2 q=vec2(uv.x+uv.y,uv.x-uv.y)*9.; vec2 gq=abs(fract(q)-.5); float ld=smoothstep(.44,.48,max(gq.x,gq.y)); vec3 rr=reflect(-V,n); vec3 gd=mix(vec3(.10,.15,.22),uHor*.75,.18+.5*pow(1.-max(dot(n,V),0.),2.))+uAmbH*.12*h(floor(q)); vec3 gw=vec3(1.7,.98,.36)*(.75+.35*h(floor(q))); lit=mix(mix(gd,gw,uNight),vec3(.05,.055,.07),ld*.8); }
    if(m==3) lit=mix(lit*1.05+c*.12,c*1.35+vec3(.14,.09,0.),uNight);
    vec3 col=mix(mix(c,uInk,e*.55),grade(lit),uLit);
    float f=1.-exp(-max(length(uEye-vW)-70.,0.)*.006); col=mix(col,uHor,f*.5*uLit*step(uClip,-50.));
    o=vec4(col,fade); }`;
  const WVS = `#version 300 es
  layout(location=0) in vec2 aP; uniform mat4 uVP,uL; uniform float uT; out vec3 vW; out vec4 vS;
  void main(){ vec3 p=vec3(aP.x,${SEA},aP.y); float k=exp(-length(aP)*.018);
    p.y+=k*(.10*sin(p.x*.55+uT*1.1)+.08*sin(p.z*.7-uT*.9+p.x*.2)); vW=p; vS=uL*vec4(p,1.); gl_Position=uVP*vec4(p,1.); }`;
  const WFS = `#version 300 es
  precision highp float; in vec3 vW; in vec4 vS; out vec4 o; uniform float uT,uRefOn; uniform vec3 uDeep,uShal; uniform vec2 uRes; uniform sampler2D uRef;` + LIGHT + RIM + NOISE + `
  float wv(vec2 p){ return vn(p*.55+uT*vec2(.22,.14))*.62+vn(p*1.25-uT*vec2(.18,.30))*.30+vn(p*3.1+uT*vec2(.35,-.2))*.12; }
  void main(){ float far=length(vW.xz-uEye.xz); vec2 p=vW.xz; float e=.08+far*.0022, h0=wv(p);
    vec3 n=normalize(vec3(h0-wv(p+vec2(e,0.)),e*mix(2.1,9.,smoothstep(20.,150.,far)),h0-wv(p+vec2(0.,e))));
    float r=length(p), g=r-rim(atan(p.x,p.y)); vec3 V=normalize(uEye-vW);
    vec3 c=mix(uShal,uDeep,1.-exp(-max(g,0.)*.24)); c=mix(c,c*1.16,smoothstep(.5,.85,h0));
    c*=mix(.62,1.,shadow(vS))*(.82+.3*max(dot(n,uSun),0.));
    float fr=.035+.72*pow(1.-max(dot(n,V),0.),4.); vec3 rc=uHor;
    if(uRefOn>.5){ vec4 q=texture(uRef,gl_FragCoord.xy/uRes+n.xz*vec2(.05,.09)*smoothstep(160.,20.,far)); rc=mix(uHor,q.rgb,q.a); fr=mix(fr,max(fr,.42),q.a); }
    c=mix(c,rc,clamp(fr,0.,.85));
    vec3 H=normalize(uSun+V); float sp=pow(max(dot(n,H),0.),mix(260.,90.,smoothstep(20.,120.,far)));
    vec2 q=p*vec2(1.5,3.2),cl=floor(q),cf=fract(q)-.5; float r0=h(cl),ph=fract(uT*.4+r0*9.);
    float gl=step(.80,r0)*smoothstep(.5,.1,length(cf*vec2(1.1,2.8)))*smoothstep(0.,.25,ph)*smoothstep(.8,.35,ph)*smoothstep(.45,.75,h0)*smoothstep(120.,40.,far)*smoothstep(1.,5.,g);
    vec2 sd=normalize(uSun.xz), vd=normalize(uEye.xz-vW.xz); float lane=pow(max(dot(sd,-vd),0.),24.)*(1.-smoothstep(.05,.6,uSun.y));
    c+=uSunC*(sp*.9+gl*.5+lane*smoothstep(.56,.74,h0)*1.3);
    float w=sin(g*3.-uT*1.2+h0*5.); float foam=smoothstep(2.2,.2,g)*smoothstep(.55,.9,w)*.8+smoothstep(.5+h0*.35,.05,g); foam*=smoothstep(-1.2,-.2,g);
    c=mix(c,(uAmbH+uSunC*.6)*.85,clamp(foam,0.,1.)*.85);
    c=grade(c+c*lights(vW,vec3(0,1,0))*1.6); c=mix(c,uHor,smoothstep(95.,330.,far)); o=vec4(c,1.); }`;
  const SVS = `#version 300 es
  void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.; gl_Position=vec4(p,.9999,1.); }`;
  const SFS = `#version 300 es
  precision highp float; out vec4 o; uniform mat4 uIVP; uniform vec2 uRes; uniform vec3 uEye,uSun,uSunC,uHor,uZen; uniform float uNight,uT;` + NOISE + `
  void main(){ vec4 q=uIVP*vec4(gl_FragCoord.xy/uRes*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-uEye); float y=max(d.y,0.);
    vec3 c=mix(uHor,uZen,1.-exp(-y*7.)); float k=max(dot(d,uSun),0.); float s=max(uSunC.r,max(uSunC.g,uSunC.b));
    c+=uSunC*(pow(k,9.)*.14+pow(k,60.)*.22+pow(k,500.)*.55)*(1.-.5*uNight); c=mix(c,mix(mix(uSunC/max(s,.01),vec3(1.,.95,.80),.72)*1.12,vec3(1.,.95,.78),uNight),smoothstep(.9978,.9989,k)*smoothstep(.2,.45,s)*(1.-uNight*step(d.y,.0)));
    vec2 p=d.xz/(d.y+.12); float cl=smoothstep(.55,.95,vn(p*1.1+uT*.01)*.6+vn(p*2.7-uT*.014)*.3+vn(p*6.)*.1); c=mix(c,mix(uHor*1.05,uSunC*.4+uHor*.7,.4),cl*.30*smoothstep(.03,.2,y)*(1.-uNight*.7));
    o=vec4(c,1.); }`;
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
  const canvas = document.getElementById('world');
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  window.World = null; if (!gl) return;
  function prog(v, f) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const k = gl.getActiveUniform(p, i).name; u[k.replace('[0]', '')] = gl.getUniformLocation(p, k); }
    return { p, u };
  }
  let P; try { P = { main: prog(VS, FS), water: prog(WVS, WFS), sky: prog(SVS, SFS), pt: prog(PVS, PFS), depth: prog(DVS, DFS) }; } catch (e) { console.error(e); return; }
  const buf = (d, m = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, m); return b; };
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buf(data);
  [[0,3,0],[1,3,12],[2,3,24],[3,2,36]].forEach(([l,n,o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 44, o); });
  { const N = data.length/11; let a = new Uint8Array(N).fill(255); if (typeof AO !== 'undefined' && AO.n === N) a = Uint8Array.from(atob(AO.v), c => c.charCodeAt(0)); buf(a); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.UNSIGNED_BYTE, true, 0, 0); }
  const wv = []; { const N = 120, rr = []; for (let i = 0, r = .01; r < 260; i++) { rr.push(r); r += r < 10 ? 2 : .6 + (i-5)*.05; } rr.push(480);
    for (let j = 0; j < rr.length-1; j++) for (let i = 0; i < N; i++) { const p = (r, k) => [sin(k/N*2*PI)*r, cos(k/N*2*PI)*r], a = p(rr[j],i), b = p(rr[j+1],i), c = p(rr[j+1],i+1), d = p(rr[j],i+1); wv.push(...a,...b,...c,...a,...c,...d); } }
  const wvao = gl.createVertexArray(); gl.bindVertexArray(wvao); buf(new Float32Array(wv)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const MAXP = 7000, pbuf = new Float32Array(MAXP*8), pvao = gl.createVertexArray(); gl.bindVertexArray(pvao); const pvbo = buf(pbuf.byteLength, gl.DYNAMIC_DRAW);
  [[0,3,0],[1,4,12],[2,1,28]].forEach(([l,n,o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 32, o); });
  gl.bindVertexArray(null);
  const par = (o) => { for (const k in o) gl.texParameteri(gl.TEXTURE_2D, gl[k], o[k]); };
  const SH = 2048, dtex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, dtex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SH, SH);
  par({ TEXTURE_MIN_FILTER: gl.LINEAR, TEXTURE_MAG_FILTER: gl.LINEAR, TEXTURE_COMPARE_MODE: gl.COMPARE_REF_TO_TEXTURE, TEXTURE_WRAP_S: gl.CLAMP_TO_EDGE, TEXTURE_WRAP_T: gl.CLAMP_TO_EDGE });
  const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dtex, 0); gl.drawBuffers([gl.NONE]);
  const aotex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, aotex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([225,225,225,255]));
  if (typeof AO !== 'undefined') { const im = new Image(); im.onload = () => { gl.bindTexture(gl.TEXTURE_2D, aotex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); par({ TEXTURE_MIN_FILTER: gl.LINEAR, TEXTURE_MAG_FILTER: gl.LINEAR, TEXTURE_WRAP_S: gl.CLAMP_TO_EDGE, TEXTURE_WRAP_T: gl.CLAMP_TO_EDGE }); }; im.src = AO.g; }
  const rtex = gl.createTexture(), rrb = gl.createRenderbuffer(), rfbo = gl.createFramebuffer(); let rw = 0, rh = 0;
  function sizeRef(w, h) { if (w === rw && h === rh) return; rw = w; rh = h; gl.bindTexture(gl.TEXTURE_2D, rtex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); par({ TEXTURE_MIN_FILTER: gl.LINEAR, TEXTURE_MAG_FILTER: gl.LINEAR, TEXTURE_WRAP_S: gl.CLAMP_TO_EDGE, TEXTURE_WRAP_T: gl.CLAMP_TO_EDGE });
    gl.bindRenderbuffer(gl.RENDERBUFFER, rrb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, rfbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, rtex, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rrb); }

  /* ---------- 時刻ごとの光 ---------- */
  //        時   方位  高さ  太陽色            影側の光           空側の光          水平線           天頂              深い海            浅い海            夜
  const KEY = [
    [5,   -80, 14, [1.05,.70,.48], [.42,.36,.48], [.58,.56,.72], [.62,.74,.90], [.16,.44,.86], [.07,.34,.56], [.32,.72,.76], 0],
    [8.5, -58, 36, [1.05,.93,.74], [.40,.42,.52], [.52,.62,.76], [.40,.71,.95], [.06,.38,.82], [.02,.38,.66], [.16,.76,.80], 0],
    [12,  -30, 58, [1.02,.96,.82], [.40,.44,.54], [.52,.64,.78], [.74,.92,.98], [.10,.48,.88], [.01,.36,.66], [.12,.78,.82], 0],
    [15.5, 40, 40, [1.08,.90,.64], [.42,.42,.52], [.54,.60,.72], [.90,.90,.86], [.20,.52,.84], [.03,.35,.60], [.20,.72,.76], 0],
    [17.6, 104, 12, [1.35,.62,.26], [.44,.32,.46], [.60,.46,.60], [1.0,.60,.36], [.38,.34,.62], [.14,.22,.44], [.62,.50,.52], .12],
    [19,   122,  2, [.40,.14,.12],  [.22,.16,.32], [.32,.26,.46], [.62,.28,.36], [.10,.10,.28], [.05,.09,.24], [.20,.20,.36], .72],
    [19.6,-40, 30, [.10,.12,.2],   [.20,.17,.32], [.27,.27,.48], [.22,.17,.38], [.04,.05,.18], [.02,.06,.18], [.06,.16,.30], .95],
    [21,  -34, 44, [.26,.36,.62],  [.09,.11,.24], [.15,.21,.42], [.09,.15,.34], [.02,.03,.11], [.01,.05,.15], [.04,.18,.30], 1],
    [24,  -20, 50, [.42,.54,.86],  [.14,.16,.32], [.21,.28,.52], [.09,.15,.34], [.02,.03,.11], [.01,.05,.15], [.04,.18,.30], 1],
    [27.4,-40, 22, [.12,.14,.24],  [.14,.15,.30], [.22,.24,.46], [.36,.28,.46], [.06,.09,.26], [.03,.10,.26], [.08,.22,.36], .8]]; KEY.push([29, ...KEY[0].slice(1)]);
  function sky(h) {
    let i = 0; while (i < KEY.length-2 && h > KEY[i+1][0]) i++;
    const a = KEY[i], b = KEY[i+1], t = clamp((h-a[0])/(b[0]-a[0]), 0, 1), L = k => mix3(a[k], b[k], t);
    const az = lerp(a[1], b[1], t)*PI/180, el = max(lerp(a[2], b[2], t), 4)*PI/180;
    return { sun: [sin(az)*cos(el), sin(el), cos(az)*cos(el)], sunC: L(3), ambL: L(4), ambH: L(5), hor: L(6), zen: L(7), deep: L(8), shal: L(9), night: lerp(a[10], b[10], t) };
  }

  /* ---------- state ---------- */
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const st = {
    build: reduce ? 5 : 0, buildTo: 5, hour: 8, hourTo: 8, blue: 0, blueTo: 0, active: true, driving: false,
    A: 'hero', B: 'hero', work: 'hf', from: 'hf', workT: 1, mix: 0, route: null, dragYaw: 0, px: 0, py: 0, keys: {}, target: null, near: null,
    car: { x: 0, z: ROAD, a: PI/2, v: 0, ang: .5 }, cam: null, t: 0, dpr: min(devicePixelRatio || 1, 1.75), refl: true, yo: 0, fa: {}, pop: {}, moved: false
  };
  const cb = { near() {}, frame() {}, hit() {} };
  let W = 1, H = 1, VP = ident(), V0 = VP, Sk = sky(8);
  const balls = [[-3,13.2],[-8.2,12.4],[-11,8.2],[11.6,-3],[-6,-11.6],[8,-10.6]].map(([x,z]) => ({ x, z, y: .3, vx: 0, vz: 0, vy: 0, rx: 0, ry: rnd()*6, home: [x,z], out: 0 }));

  function resize() { const w = innerWidth, h = canvas.clientHeight || innerHeight, cw = max(1, w*st.dpr|0), ch = max(1, h*st.dpr|0); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; } W = w; H = h; }

  /* ---------- car ---------- */
  function stepCar(dt) {
    const c = st.car, k = st.keys; let gas = 0, steer = 0;
    if (st.driving || st.target) {
      if (st.driving && (k.up || k.down || k.left || k.right)) { st.target = null; st.moved = true; gas = (k.up?1:0) - (k.down?.7:0); steer = (k.left?1:0) - (k.right?1:0); }
      else if (st.target) { const dx = st.target[0]-c.x, dz = st.target[1]-c.z, d = hypot(dx, dz), da = wrap(atan2(dx, dz) - c.a); steer = clamp(da*2.4, -1, 1); gas = abs(da) > 2 ? .5 : 1; if (d < 1) st.target = null; }
      c.v += gas*19*dt; c.v *= exp(-2.1*dt); if (abs(c.v) < .02) c.v = 0;
      c.a += steer*dt*2.7*clamp(abs(c.v)/3, 0, 1)*(c.v < 0 ? -1 : 1); c.x += sin(c.a)*c.v*dt; c.z += cos(c.a)*c.v*dt;
      for (const [hx, hz, r] of hits) { const dx = c.x-hx, dz = c.z-hz, d = hypot(dx, dz), m = r+.55; if (d < m) { const nx = dx/(d||1), nz = dz/(d||1); c.x = hx+nx*m; c.z = hz+nz*m; c.v *= .96; if (st.target) { const s = (nx*(st.target[1]-c.z) - nz*(st.target[0]-c.x)) > 0 ? 1 : -1; c.x += -nz*s*dt*3; c.z += nx*s*dt*3; } } }
      const rr = hypot(c.x, c.z), lim = rim(atan2(c.x, c.z))*.92; if (rr > lim) { c.x *= lim/rr; c.z *= lim/rr; c.v *= .94; }
      c.ang = atan2(c.x, c.z); c.free = 1;
    } else {
      // スクロールに応じた位置へ。指定がなければのんびり周回
      let d; if (st.route !== null) { d = wrap(st.route - c.ang); d = clamp(d*min(1, dt*7), -.09, .09); } else d = dt*-.12;
      c.ang += d; const tx = sin(c.ang)*ROAD, tz = cos(c.ang)*ROAD, k2 = c.free ? 1-exp(-dt*4) : 1; c.x = lerp(c.x, tx, k2); c.z = lerp(c.z, tz, k2); if (c.free && hypot(tx-c.x, tz-c.z) < .05) c.free = 0;
      if (abs(d) > 1e-5) st.dir = d > 0 ? 1 : -1; const want = c.ang + PI/2*(st.dir || -1); c.a += wrap(want-c.a)*min(1, dt*8); c.v = d/dt*ROAD*(st.dir||-1);
    }
  }
  function props(dt) {
    const c = st.car;
    for (const b of balls) {
      const dx = b.x-c.x, dz = b.z-c.z, d = hypot(dx, dz);
      if (d < 1.15 && b.y < 1) { const f = max(abs(c.v), 2)*1.35; b.vx = dx/d*f; b.vz = dz/d*f; b.vy = 3+abs(c.v)*.25; cb.hit('ball'); }
      b.x += b.vx*dt; b.z += b.vz*dt; b.vy -= 13*dt; b.y += b.vy*dt; const r = hypot(b.x, b.z), g = r > rim(atan2(b.x,b.z))*.97 ? SEA+.2+sin(st.t*1.4+b.x)*.06 : .3; if (b.y < g) { b.y = g; b.vy = abs(b.vy) > 1.2 ? -b.vy*.5 : 0; }
      const fr = exp(-(g < 0 ? .5 : 1.3)*dt); b.vx *= fr; b.vz *= fr; b.rx += b.vz*dt*3; b.ry += b.vx*dt*3;
      for (const [hx,hz,hr] of hits) { const ex = b.x-hx, ez = b.z-hz, q = hypot(ex, ez), m = hr+.34; if (q < m) { const nx = ex/q, nz = ez/q, vn = b.vx*nx+b.vz*nz; b.x = hx+nx*m; b.z = hz+nz*m; if (vn < 0) { b.vx -= 1.7*vn*nx; b.vz -= 1.7*vn*nz; } } }
      if (g < 0) { b.out += dt; if (b.out > 14) { b.x = b.home[0]; b.z = b.home[1]; b.y = 6; b.vx = b.vz = b.vy = b.out = 0; } }
    }
    for (const k in st.pop) { st.pop[k] -= dt; if (st.pop[k] <= 0) delete st.pop[k]; }
  }
  function checkNear() { let n = null, bd = 1e9; if (st.driving && st.moved) for (const l of LM) { const d = hypot(st.car.x-l.x, st.car.z-l.z)-l.hit; if (d < 1.9 && d < bd) { bd = d; n = l.id; } } if (n !== st.near) { st.near = n; cb.near(n); } }

  /* ---------- カメラ ---------- */
  const P3 = (deg, r, y) => { const [x,z] = pol(deg, r); return [x, y, z]; };
  const portrait = (id, side, r, y, cy, fov) => port => { const l = lm(id); return { e: P3(l.deg+side*(port ? .5 : 1), port ? (r > 15 ? r*1.12 : r*.86) : r, y), c: P3(l.deg, l.r, cy), fov: port ? fov*1.25 : fov, s: [0, port ? .12 : 0] }; };
  const WIDE = { hf: 1.5 };
  const SHOT = {
    hero: (port, asp) => { const wide = W > 1000 || asp > 1.6, yaw = st.dragYaw+.12+(reduce ? 0 : sin(st.t*.12)*.045)+st.px*.045, D = wide ? clamp(118/asp, 60, 100) : clamp(66/asp, 80, 150), pit = wide ? .27 : .30; return { e: [sin(yaw)*cos(pit)*D, sin(pit+st.py*.012)*D, cos(yaw)*cos(pit)*D], c: [0, 2, 0], fov: .5, s: wide ? [.37, -.02] : [0, H < 520 ? .1 : .38] }; },
    about: port => ({ e: P3(31, port ? 24 : 25.5, 1.75), c: P3(16, 15.5, port ? 1.6 : 1.2), fov: .62, s: port ? [0, .42] : [.42, -.06] }),
    front: port => ({ e: [1.2, port ? 2.4 : 3.1, port ? 21 : 17.6], c: [0, 3.5, 0], fov: .8, s: [0, 0] }),
    gl: portrait('gl', 14, 19.6, 2.3, 2.0, .74), toku: portrait('toku', 17, 6.2, 2.2, 2.5, .98), ai: port => ({ e: port ? [8.6,1.7,8.4] : [7.4,1.5,4.6], c: [12.9,2.7,-.45], fov: port ? 1.16 : .86, s: [port ? -.06 : 0, port ? .06 : -.02] }), odd: portrait('odd', 16, 7.9, 1.5, 1.75, .95), proxi: port => { const q = portrait('proxi', 9, port ? 19.6 : 18.8, 2.0, 1.05, .66)(port); if (port) q.fov = 1.02; return q; },
    glP: (port, asp) => { const l = lm('gl'), a = l.deg*PI/180*.55, D = port ? 4.5/asp : clamp(7.6/asp, 4.6, 6.6); return { e: [l.x+sin(a)*D, 2.15, l.z+cos(a)*D], c: [l.x, 2.05, l.z], fov: .74, s: port ? [0, .12] : [0, .17] }; },
    // 作品の画面: 説明パネルの横(スマホでは上)に建物を見せ、切り替えると島の外側をまわって移る
    work: (port, asp) => {
      const get = id => { const q = SHOT[id === 'hf' ? 'front' : id](port, asp); return { e: q.e, c: q.c, fov: q.fov*(WIDE[id] || 1.4) }; }, b = get(st.work), s = port || W <= 1000 ? [0, .56] : [.62, -.06];
      if (st.workT >= 1) return { ...b, s }; const a = get(st.from), t = ease(st.workT), h = sin(PI*t), turn = (p, q) => { const x = atan2(p[0], p[2]), r = hypot(p[0], p[2]), n = x+wrap(atan2(q[0], q[2])-x)*t; return [sin(n), cos(n), lerp(r, hypot(q[0], q[2]), t)]; }, E = turn(a.e, b.e), C = turn(a.c, b.c), R = E[2]+h*9;
      return { e: [E[0]*R, lerp(a.e[1], b.e[1], t)+h*7, E[1]*R], c: [C[0]*C[2], lerp(a.c[1], b.c[1], t), C[1]*C[2]], fov: lerp(a.fov, b.fov, t), s };
    },
    finale: (port, asp) => { const yaw = st.dragYaw+sin(st.t*.08)*(port ? .02 : .07), D = port ? clamp(66/asp, 84, 150) : clamp(150/asp, 84, 120); return { e: [sin(yaw)*cos(.24)*D, sin(.24)*D, cos(yaw)*cos(.24)*D], c: [0, 2, 0], fov: .5, s: [0, port ? .34 : .36] }; },
    chase: port => { const k = st.car, D0 = port ? 8.5 : 7.2, f0 = st.cam ? st.cam.fa : k.a, clear = a => !hits.some(h => h[2] > .9 && [.45,.75,1].some(j => hypot(k.x-sin(a)*D0*j-h[0], k.z-cos(a)*D0*j-h[1]) < h[2]+.8)); if (st.driving) { const q = [st.yo > 0 ? .01 : -.01, .45, -.45, .9, -.9, 1.35, -1.35, 1.8, -1.8].sort((a, b) => abs(a-st.yo)*.35+abs(a)-abs(b-st.yo)*.35-abs(b)).find(o => clear(f0+o)); st.yo += ((q === undefined ? 0 : q)-st.yo)*.05; } const fa = f0+st.yo*(st.driving ? 1 : 0), F = [1,.85,.7,.58].find(f => !hits.some(h => h[2] > 1.2 && [.6,1].some(j => hypot(k.x-sin(fa)*D0*f*j-h[0], k.z-cos(fa)*D0*f*j-h[1]) < h[2]+.4))) || .62, up = F < 1 && hits.some(h => h[2] > 1.2 && hypot(k.x-sin(fa)*D0*F-h[0], k.z-cos(fa)*D0*F-h[1]) < h[2]+.6) ? 1.6 : (1-F)*3, D = D0*F; return { e: [k.x-sin(fa)*D, 3.7+up+(st.up || 0), k.z-cos(fa)*D], c: [k.x+sin(fa)*2, 1.0, k.z+cos(fa)*2], fov: port ? 1.0 : .86, s: [0, -.02] }; }
  };
  function camera(dt) {
    const asp = W/H, port = asp < .9; let q; const c = st.car;
    let fa = st.cam ? st.cam.fa : c.a; fa += wrap(c.a-fa)*min(1, dt*3); if (st.cam) st.cam.fa = fa;
    if (st.driving) q = SHOT.chase(port); else { const a = SHOT[st.A](port, asp), b = st.B === st.A || !st.mix ? a : SHOT[st.B](port, asp), t = ease(st.mix); q = { e: mix3(a.e, b.e, t), c: mix3(a.c, b.c, t), fov: lerp(a.fov, b.fov, t), s: [lerp(a.s[0], b.s[0], t), lerp(a.s[1], b.s[1], t)] }; if (st.A === 'chase' && st.B !== 'chase') { const w = sin(PI*t); q.e[1] += w*4.6; q.e[0] *= 1+w*.10; q.e[2] *= 1+w*.10; }
      // 島の中心(城)を突き抜けないよう外側へふくらませる
      const r = hypot(q.e[0], q.e[2]); if (r < 5.4) { const f = 5.4/max(r, .1); q.e[0] *= f; q.e[2] *= f; } }
    if (!st.cam || st.snap) { st.cam = { ...q, fa }; st.snap = false; }
    const k = 1-exp(-dt*(st.driving ? 4 : 6.5)); st.cam = { e: mix3(st.cam.e, q.e, k), c: mix3(st.cam.c, q.c, k), fov: lerp(st.cam.fov, q.fov, k), s: [lerp(st.cam.s[0], q.s[0], k), lerp(st.cam.s[1], q.s[1], k)], fa };
    if (st.driving) for (const [hx, hz, r] of hits) if (r > .9) { const dx = st.cam.e[0]-hx, dz = st.cam.e[2]-hz, d = hypot(dx, dz) || 1, m = r+2.3; if (d < m) {  st.cam.e[0] = hx+dx/d*m; st.cam.e[2] = hz+dz/d*m; } }
    if (st.driving) st.up = lerp(st.up || 0, LM.some(l => l.id !== 'hf' && hypot(st.cam.e[0]-l.x, st.cam.e[2]-l.z) < l.hit+4) ? 1.3 : 0, min(1, dt*4));
    for (const l of LM) { let f = 1; if (st.driving) { const e = st.cam.e, dx = st.car.x-e[0], dz = st.car.z-e[2], q = dx*dx+dz*dz, u = ((l.x-e[0])*dx+(l.z-e[2])*dz)/q; if (u > 0 && u < .95 && hypot(e[0]+dx*u-l.x, e[2]+dz*u-l.z) < l.hit*1.05) f = 0; } st.fa[l.id] = lerp(st.fa[l.id] === undefined ? 1 : st.fa[l.id], f, min(1, dt*7)); }
    const V = mul(persp(st.cam.fov, asp, .5, 520), look(st.cam.e, st.cam.c)); for (let i = 0; i < 4; i++) { V[i*4] += st.cam.s[0]*V[i*4+3]; V[i*4+1] += st.cam.s[1]*V[i*4+3]; } VP = V;
  }
  function inv(a) { const r = new Array(16), b = [a[0]*a[5]-a[1]*a[4],a[0]*a[6]-a[2]*a[4],a[0]*a[7]-a[3]*a[4],a[1]*a[6]-a[2]*a[5],a[1]*a[7]-a[3]*a[5],a[2]*a[7]-a[3]*a[6],a[8]*a[13]-a[9]*a[12],a[8]*a[14]-a[10]*a[12],a[8]*a[15]-a[11]*a[12],a[9]*a[14]-a[10]*a[13],a[9]*a[15]-a[11]*a[13],a[10]*a[15]-a[11]*a[14]];
    const d = 1/(b[0]*b[11]-b[1]*b[10]+b[2]*b[9]+b[3]*b[8]-b[4]*b[7]+b[5]*b[6]);
    r[0]=(a[5]*b[11]-a[6]*b[10]+a[7]*b[9])*d;r[1]=(a[2]*b[10]-a[1]*b[11]-a[3]*b[9])*d;r[2]=(a[13]*b[5]-a[14]*b[4]+a[15]*b[3])*d;r[3]=(a[10]*b[4]-a[9]*b[5]-a[11]*b[3])*d;r[4]=(a[6]*b[8]-a[4]*b[11]-a[7]*b[7])*d;r[5]=(a[0]*b[11]-a[2]*b[8]+a[3]*b[7])*d;r[6]=(a[14]*b[2]-a[12]*b[5]-a[15]*b[1])*d;r[7]=(a[8]*b[5]-a[10]*b[2]+a[11]*b[1])*d;r[8]=(a[4]*b[10]-a[5]*b[8]+a[7]*b[6])*d;r[9]=(a[1]*b[8]-a[0]*b[10]-a[3]*b[6])*d;r[10]=(a[12]*b[4]-a[13]*b[2]+a[15]*b[0])*d;r[11]=(a[9]*b[2]-a[8]*b[4]-a[11]*b[0])*d;r[12]=(a[5]*b[7]-a[4]*b[9]-a[6]*b[6])*d;r[13]=(a[0]*b[9]-a[1]*b[7]+a[2]*b[6])*d;r[14]=(a[13]*b[1]-a[12]*b[3]-a[14]*b[0])*d;r[15]=(a[8]*b[3]-a[9]*b[1]+a[10]*b[0])*d; return r; }

  /* ---------- 動くもの ---------- */
  const PIER = RY(19*PI/180), I = ident(), STATIC = ['castle','town','toku','gl','oddbase','proxi','ai','flora'], OWN = { castle: 'hf', toku: 'toku', gl: 'gl', oddbase: 'odd', proxi: 'proxi', ai: 'ai' };
  function squash(k) { const p = st.pop[k]; if (!p) return null; const q = sin((.9-p)*16)*p*.32; return [1-q*.55, 1+q, 1-q*.55]; }
  function movers() {
    const t = reduce ? 1 : st.t, o = [], c = st.car, L = lm('odd'), P2 = lm('proxi'), G = lm('gl'), pp = k => { const q = squash(k); return q ? S(...q) : I; };
    for (const s of STATIC) { const id = OWN[s], q = id && squash(id); if (q) { const l = lm(id); o.push([s, M(T(l.x,0,l.z), S(...q), T(-l.x,0,-l.z))]); } else o.push([s, I]); }
    { const l = lm('ai'); o.push(['h1', M(T(l.x,0,l.z), pp('ai'), RY(-.85+(reduce ? 0 : sin(t*.6)*.05)))]); }
    const bob = abs(c.v) > .5 ? sin(t*24)*.012 : 0;
    o.push(['car', M(T(c.x,.06+bob,c.z), RY(c.a), RX(clamp(-c.v*.004,-.05,.05)), S(1.15))]);
    o.push(['die1', M(T(L.x-.62,1.25+sin(t*1.3)*.08,L.z+.35), pp('odd'), RY(t*.5), RX(.6), RZ(.5))]); o.push(['die2', M(T(L.x+.85,.95+sin(t*1.7+1)*.08,L.z+.35), pp('odd'), RY(-t*.7), RX(.5), RZ(.7))]);
    o.push(['pier', PIER]); o.push(['dinghy', M(PIER, T(1.52,SEA+.0+sin(t*1.3)*.05,17.1), RY(.06+sin(t*.5)*.05), RZ(sin(t*1.1)*.05), RX(sin(t*.9)*.03))]);
    flags.forEach(([x,y,z], i) => o.push(['pennant', M(pp('hf'), T(x,y,z), RY(-.35+sin(t*1.7+i*1.3)*.22), S(i > 3 ? 1.15 : 1, 1, 1+sin(t*3.1+i)*.5))]));
    const E0 = st.cam ? st.cam.e : [0,10,40], ex = L.x+.25, ez = L.z-.45, ey = 2.75+sin(t)*.1; o.push(['eye', M(T(ex,ey,ez), RY(atan2(E0[0]-ex,E0[2]-ez)+sin(t*.7)*.18), RX(-atan2(E0[1]-ey, hypot(E0[0]-ex,E0[2]-ez))*.8), S(1.15))]);
    o.push(['glcube', M(T(G.x+1.3,3.7+sin(t*1.1)*.1,G.z+.1), pp('gl'), RY(t*.8), RX(.6))]);
    for (let i = 0; i < 3; i++) { const u = (t*.22+i/3)%1; o.push(['plane', M(T(P2.x,0,P2.z), RY(-.2), T(lerp(-1.1,1.1,u),1.1+sin(u*PI)*1.5,0), RY(PI/2), RX(-cos(u*PI)*.8), S(sin(u*PI)*.5+.45))]); }
    for (const b of balls) o.push(['beach', M(T(b.x,b.y,b.z), RX(b.rx), RZ(-b.ry))]);
    for (let i = 0; i < 5; i++) { const u = (t*.16+i/5)%1, [x,z] = pol(-55, 6.4); o.push(['puff', M(T(x+.5+u*u*1.2, 2.1+u*2.3, z-.3), S((.25+u*.75)*(u > .8 ? (1-u)*5 : 1)))]); }
    if (st.blue < .5) {
      const ba = 2.66+sin(t*.05)*.1; o.push(['boat', M(T(sin(ba)*30,SEA+.05+sin(t*1.2)*.07,cos(ba)*30), RY(ba+(cos(t*.05)>0?PI/2:-PI/2)), RZ(sin(t)*.06), S(1.5))]); o.push(['boat', M(T(-30,SEA+.05+sin(t*1.1+2)*.07,8+sin(t*.06)*5), RY(cos(t*.06)>0?0:PI), RZ(sin(t+1)*.05), S(1.3))]);
      for (let i = 0; i < 8; i++) { const a = PI+(i-3.5)*.5+sin(t*.02+i)*.1, r = 84+i%3*20; o.push(['cloud', M(T(sin(a)*r,17+i%4*5.5,cos(a)*r), S(2.1+i%3*.8))]); }
      for (let i = 0; i < 4; i++) { const a = t*.16+i*.32, r = 19+i*1.8; o.push(['gull', M(T(sin(a)*r,5.6+i*.7+sin(t*.7+i)*.4,cos(a)*r), RY(a+PI/2), RZ(.22), S(.8,.8*(.55+sin(t*6+i*1.7)*.95),.8))]); }
    }
    o.push(['island', I]); // 地面は最後に描き、隠れる部分の計算を省く
    return o;
  }
  let LV = null, tickN = 0;
  const STARS = Array.from({ length: 420 }, () => { const a = rnd()*2*PI, u = .03+rnd()*.95, r = 300; return [sin(a)*r*Math.sqrt(1-u*u), u*r, cos(a)*r*Math.sqrt(1-u*u), rnd()*6, .4+rnd(), .55+rnd()*rnd()*1.7]; });

  function draw() {
    const mv = movers(), b = st.build, blue = st.blue, sea = blue < .98; Sk = sky(st.hour);
    const shNow = !LV || st.build < 5 || tickN++ % 2 === 0; if (shNow) LV = mul(ortho(22, 1, 95), look([Sk.sun[0]*48, Sk.sun[1]*48, Sk.sun[2]*48], [0,0,0]));
    const PO = { ...OWN, die1: 'odd', die2: 'odd', eye: 'odd', glcube: 'gl', plane: 'proxi', h1: 'ai' };
    const all = (u, skip) => { for (const [p, m] of mv) { if (skip && skip(p)) continue; if (st.driving && st.fa[PO[p]] < (u.uFa ? .08 : .5)) continue; if (u.uFa) { gl.uniform1f(u.uMk, p === 'town' || p === 'flora' ? 1 : 0); gl.uniform1f(u.uFa, st.fa[PO[p]] === undefined ? 1 : st.fa[PO[p]]); } if (u.uGround !== undefined) gl.uniform1i(u.uGround, p === 'island' ? 1 : 0); gl.uniformMatrix4fv(u.uM, false, m); gl.drawArrays(gl.TRIANGLES, parts[p][0], parts[p][1]); } };
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); st.driving ? gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE) : gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    if (b > 3 && shNow) { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0,0,SH,SH); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(P.depth.p); gl.uniformMatrix4fv(P.depth.u.uL, false, LV); gl.bindVertexArray(vao); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5,3); all(P.depth.u, p => p === 'cloud' || p === 'gull' || p === 'flora'); gl.disable(gl.POLYGON_OFFSET_FILL); }
    const BL = [.035,.13,.27], hor = mix3(Sk.hor, BL, blue), zen = mix3(Sk.zen, BL, blue), n = Sk.night, L8 = new Float32Array(32); lamps.slice(0,8).forEach((l,i) => L8.set(l, i*4));
    const common = (u, vp, eye) => { gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniformMatrix4fv(u.uL, false, LV); gl.uniform3fv(u.uSun, Sk.sun); gl.uniform3fv(u.uSunC, Sk.sunC); gl.uniform3fv(u.uAmbL, Sk.ambL); gl.uniform3fv(u.uAmbH, Sk.ambH); gl.uniform3fv(u.uEye, eye); gl.uniform3fv(u.uHor, hor); gl.uniform1f(u.uNight, n); gl.uniform1i(u.uSh, 0); gl.uniform4fv(u.uLamp, L8); };
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, aotex); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, dtex);
    const solid = (vp, eye, clip, skip) => { const u = P.main.u; gl.useProgram(P.main.p); common(u, vp, eye); gl.bindVertexArray(vao); gl.uniform3fv(u.uInk, blue > .3 ? [.62,.85,1] : [.06,.16,.30]); gl.uniform1i(u.uAO, 1); gl.uniform4f(u.uCar, st.car.x, .7, st.car.z, st.driving && clip < -50 ? 1 : 0); gl.uniform1f(u.uClip, clip); gl.uniform1f(u.uGlow, n);
      gl.uniform1f(u.uPt, clamp(b,0,1)*1.05); gl.uniform1f(u.uWire, clamp(b-1,0,1)*1.05); gl.uniform1f(u.uFill, clamp(b-2,0,1)*1.05); gl.uniform1f(u.uLit, clamp(b-3,0,1)); gl.uniform1f(u.uTex, clamp(b-4,0,1)); gl.uniform1f(u.uPS, max(2, 2.4*st.dpr));
      gl.uniform1i(u.uMode, 0); if (b > 1) all(u, skip); if (b < 1.7) { gl.uniform1i(u.uMode, 1); all0(u); } };
    const all0 = u => { for (const [p, m] of mv) { gl.uniformMatrix4fv(u.uM, false, m); gl.drawArrays(gl.POINTS, parts[p][0], parts[p][1]); } };
    const refl = st.refl && sea && b > 2;
    // 影と反射は1コマおきに交互に計算して軽くする
    if (refl && (!shNow || b < 5 || !st.rf || st.rf !== canvas.width+'x'+canvas.height)) { st.rf = canvas.width+'x'+canvas.height; sizeRef(max(2, canvas.width/2.5|0), max(2, canvas.height/2.5|0)); gl.bindTexture(gl.TEXTURE_2D, dtex); gl.bindFramebuffer(gl.FRAMEBUFFER, rfbo); gl.viewport(0,0,rw,rh); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT); const mir = [1,0,0,0, 0,-1,0,0, 0,0,1,0, 0,2*SEA,0,1]; solid(mul(VP, mir), [st.cam.e[0], 2*SEA-st.cam.e[1], st.cam.e[2]], SEA+.02, p => p === 'flora' || p === 'gull' || p === 'cloud' || p === 'plane' || p === 'puff'); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0,0,canvas.width,canvas.height); gl.clearColor(...BL, 1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    solid(VP, st.cam.e, -99);
    if (sea) {
      const w = P.water.u; gl.useProgram(P.water.p); common(w, VP, st.cam.e); gl.uniform1f(w.uT, st.t); gl.uniform3fv(w.uDeep, mix3(Sk.deep, BL, blue)); gl.uniform3fv(w.uShal, mix3(Sk.shal, BL, blue)); gl.uniform2f(w.uRes, canvas.width, canvas.height); gl.uniform1f(w.uRefOn, refl ? 1 : 0); gl.uniform1i(w.uRef, 2);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, rtex); gl.activeTexture(gl.TEXTURE0); gl.bindVertexArray(wvao); gl.drawArrays(gl.TRIANGLES, 0, wv.length/2);
      const s = P.sky.u; gl.useProgram(P.sky.p); gl.uniformMatrix4fv(s.uIVP, false, inv(VP)); gl.uniform2f(s.uRes, canvas.width, canvas.height); gl.uniform3fv(s.uEye, st.cam.e); gl.uniform3fv(s.uSun, Sk.sun); gl.uniform3fv(s.uSunC, Sk.sunC.map(v => v*(1-blue))); gl.uniform3fv(s.uHor, hor); gl.uniform3fv(s.uZen, zen); gl.uniform1f(s.uNight, n); gl.uniform1f(s.uT, st.t); gl.depthFunc(gl.LEQUAL); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS);
    }
    if (n > .3 && sea) {
      let k = 0; const push = (x,y,z,r,g,bl,a,s) => { if (k < MAXP) pbuf.set([x,y,z,r,g,bl,a,s], k++*8); }; const l = lamps[lamps.length-1], a = st.t*.45;
      for (const o of [0, PI]) for (const w of [.10,.045]) { const f = (q, s) => [l[0]+sin(a+o+q)*s, l[2]+cos(a+o+q)*s], [x1,z1] = f(-w,34), [x2,z2] = f(w,34); push(l[0],l[1],l[2],1,.86,.5,.34*n,1); push(x1,l[1]+.8,z1,1,.86,.5,0,1); push(x2,l[1]+.8,z2,1,.86,.5,0,1); }
      const beams = k; for (const s of STARS) push(s[0],s[1],s[2],.85,.9,1,(.35+.65*abs(sin(st.t*s[4]+s[3])))*max(0,n-.4)*1.6, s[5]);
      for (const q of lamps) push(q[0],q[1],q[2],1,.62,.25,.42*n, q[3] > 1 ? 5 : 1.7);
      for (let i = 0; i < 26; i++) { const p = i*2.4, r = 5.5+i%9*1.05, y = .5+abs(sin(st.t*.5+i))*1.1; push(sin(p+st.t*.05)*r, y, cos(p+st.t*.05)*r, .7,1,.3, max(0,sin(st.t*1.6+i*2))*.8*n, .28); }
      const u = P.pt.u; gl.useProgram(P.pt.p); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform1f(u.uH, canvas.height*.5/Math.tan(st.cam.fov/2)*.8); gl.bindVertexArray(pvao); gl.bindBuffer(gl.ARRAY_BUFFER, pvbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pbuf, 0, k*8);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.uniform1i(u.uPnt, 0); gl.drawArrays(gl.TRIANGLES, 0, beams); gl.uniform1i(u.uPnt, 1); gl.drawArrays(gl.POINTS, beams, k-beams); gl.depthMask(true); gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
  }

  function project(x, y, z) { const v = VP, w = v[3]*x+v[7]*y+v[11]*z+v[15]; return [(v[0]*x+v[4]*y+v[8]*z+v[12])/w*.5*W+W/2, H/2-(v[1]*x+v[5]*y+v[9]*z+v[13])/w*.5*H, w]; }
  function ground(px, py) {
    const m = inv(VP), nx = px/W*2-1, ny = 1-py/H*2, f = z => { const x = m[0]*nx+m[4]*ny+m[8]*z+m[12], y = m[1]*nx+m[5]*ny+m[9]*z+m[13], q = m[2]*nx+m[6]*ny+m[10]*z+m[14], w = m[3]*nx+m[7]*ny+m[11]*z+m[15]; return [x/w,y/w,q/w]; };
    const a = f(-1), b = f(1), t = a[1]/(a[1]-b[1]); if (!(t > 0 && t < 1)) return null; const x = lerp(a[0],b[0],t), z = lerp(a[2],b[2],t); return hypot(x,z) < rim(atan2(x,z))*1.02 ? [x,z] : null;
  }
  // 看板の画面の四隅(動画をはめこむ)
  const tv = () => { const l = lm('gl'), a = l.deg*PI/180*.55; return [[-1.49,2.93],[1.49,2.93],[1.49,1.17],[-1.49,1.17]].map(([x,y]) => project(l.x+cos(a)*x+sin(a)*.13, y, l.z-sin(a)*x+cos(a)*.13)); };
  // 画面上の点にどの作品の建物があるか
  function pick(px, py) {
    let best = null, bd = 1e9; const chk = (k, x, y, z, r) => { const a = project(x, y, z); if (a[2] <= 0) return; const s = r/a[2]*H*.5/Math.tan(st.cam.fov/2), d = hypot(px-a[0], py-a[1])/s; if (d < 1 && a[2]*(.4+d) < bd) { bd = a[2]*(.4+d); best = k; } };
    for (const l of LM) chk(l.id, l.x, l.top*.42, l.z, l.top*.5); return best;
  }

  let last = 0, slow = 0, frames = 0, warm = 0, cool = 0;
  function tick(now) {
    requestAnimationFrame(tick); const raw = (now-last)/1000; last = now; if (!st.active || document.hidden) return; const dt = clamp(raw, .001, .05);
    if ((warm += min(raw, .1)) > 2.5 && raw < .3) { frames++; slow += raw; if (frames === 40) { const f = slow/40; const top = min(devicePixelRatio || 1, 1.75); if (f > .024) { cool = 0; if (st.dpr > 1) st.dpr = max(1, st.dpr*.8); else if (st.refl) st.refl = false; else if (st.dpr > .8) st.dpr = max(.75, st.dpr*.85); } else if (f < .0175 && ++cool > 5 && st.dpr < min(1, top)) { cool = -20; st.dpr = min(1, st.dpr*1.18); } frames = slow = 0; } }
    st.t += dt; if (st.build !== st.buildTo) { const d = st.buildTo-st.build, s = dt*(st.blueTo ? (st.blue < .97 ? 5 : 2.6) : st.opened ? 6 : 1.5); st.build = abs(d) < s ? st.buildTo : st.build+Math.sign(d)*s; }
    if (st.workT < 1) st.workT = min(1, st.workT+dt/1.3);
    st.hour += (st.hourTo-st.hour)*(1-exp(-dt*5)); st.blue += (st.blueTo-st.blue)*(1-exp(-dt*5)); if (abs(st.blueTo-st.blue) < .01) st.blue = st.blueTo;
    if (st.build >= 5) st.opened = true;
    resize(); if (st.build > 3) { stepCar(dt); props(dt); checkNear(); }
    camera(dt); draw(); cb.frame(st);
  }
  requestAnimationFrame(tick);
  window.World = { tv, canvas, state: st, LM, on: (k, f) => { cb[k] = f; }, ground, project, pick, pop: k => { st.pop[k] = .9; }, carDeg: () => st.car.ang*180/PI };
})();
