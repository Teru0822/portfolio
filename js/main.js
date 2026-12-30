(function () {
  'use strict';
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const W = window.World, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* en/index.html も同じスクリプトを使う */
  const EN = document.documentElement.lang === 'en', say = (ja, en) => EN ? en : ja, ROOT = EN ? '../' : '';
  const NAMES = { hf: "Heaven's Fortress", gl: say('OpenGL講座', 'OpenGL Tutorials'), toku: 'Tokudiverse', ai: say('画像認識AI', 'Hand Sign AI'), odd: 'ODD ODDS', proxi: 'ProxiPass' };
  const IDS = Object.keys(NAMES);
  let stage = () => {}, relay = () => {}, sel = 'hf';

  /* ---------- 作品の切り替え ---------- */
  const works = $('#works'), next = $('#nextWork');
  function show(id, move) {
    const prev = sel; sel = id;
    IDS.forEach(k => { const on = k === id, t = $('#tab-' + k); $('#' + k).hidden = !on; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
    if (prev !== id) $$('.videos iframe').forEach(f => { f.nextElementSibling.hidden = false; f.remove(); });
    next.textContent = say('次の作品：', 'Next: ') + NAMES[IDS[(IDS.indexOf(id) + 1) % IDS.length]];
    if (W && prev !== id) { W.state.from = prev; W.state.work = id; W.state.workT = move === 'jump' || reduce ? 1 : 0; }
    relay(); if (move) works.scrollIntoView();
  }
  IDS.forEach((id, i) => { const t = $('#tab-' + id); t.addEventListener('click', () => show(id, works.getBoundingClientRect().top < -4)); t.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); const n = IDS[(i + d + IDS.length) % IDS.length]; show(n); $('#tab-' + n).focus({ preventScroll: true }); } }); });
  next.addEventListener('click', () => { show(IDS[(IDS.indexOf(sel) + 1) % IDS.length], true); $('#tab-' + sel).focus({ preventScroll: true }); });

  if (W) {
    const S = W.state, body = document.body, rad = Math.PI / 180, L = {};
    if (reduce || scrollY > 200) S.build = 5;

    /* 島の建物につける作品名。押すと作品へ */
    IDS.forEach(id => { const e = document.createElement('a'); e.className = 'lb'; e.href = '#works'; e.dataset.w = id; e.addEventListener('click', v => { v.preventDefault(); show(id, 'jump'); }); e.textContent = NAMES[id]; e.append(document.createElement('i')); $('#labels').append(e); L[id] = e; });
    const TOP = { hf: .9, proxi: .8 }, RISE = { hf: 30, gl: 30, toku: 34, ai: 34, odd: 62, proxi: 30 };

    /* 運転中の地図 */
    const pt = (x, z) => [100 + x * 5.6, 100 + z * 5.6]; let d = ''; for (let i = 0; i <= 60; i++) { const q = i / 60 * 2 * Math.PI, [x, y] = pt(Math.sin(q) * Geo.rim(q), Math.cos(q) * Geo.rim(q)); d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); }
    $('#map').innerHTML = `<svg viewBox="0 0 200 200"><path d="${d}Z" fill="#6DBB45" stroke="#F0DDA8" stroke-width="12" stroke-linejoin="round"/><circle cx="100" cy="100" r="${Geo.ROAD * 5.6}" fill="none" stroke="#4A5566" stroke-width="10"/>` + W.LM.map(l => { const [x, y] = pt(l.x * .97, l.z * .97); return `<circle class="pin" cx="${x}" cy="${y}" r="9"/>`; }).join('') + '<g id="mapCar"><path d="M0-19L14 14 0 7-14 14Z" fill="#FFC93C" stroke="#0F2742" stroke-width="4" stroke-linejoin="round"/></g></svg>';
    const mc = $('#mapCar');
    W.on('frame', () => {
      const show = S.B === 'hero' && innerWidth > 760 && innerHeight > 520 && !S.driving && S.build > 4.2;
      for (const l of W.LM) { const e = L[l.id]; if (show) { const [x, y] = W.project(l.x, l.top * (TOP[l.id] || .95), l.z), up = RISE[l.id], w = e.offsetWidth / 2, X = Math.min(innerWidth - w - 10, x); e.style.transform = `translate(${X - w}px, ${y - up - e.offsetHeight}px)`; e.lastChild.style.cssText = `height:${up}px;margin-left:${x - X - 1.5}px`; } e.classList.toggle('show', show); }
      if (S.driving) { const [x, y] = pt(S.car.x, S.car.z); mc.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(180 - S.car.a / rad).toFixed(0)})`); }
    });

    /* スクロール位置 → カメラ・時刻・車の位置 */
    const DEG = { hf: 8, gl: -86, toku: -142, ai: -236, odd: -352, proxi: -398 }, HR = { hf: 9.5, gl: 11, toku: 13.5, ai: 17.5, odd: 19.5, proxi: 21 };
    let K = [], total = 0;
    function layout() {
      const vh = innerHeight, top = e => e.getBoundingClientRect().top + scrollY, ab = top($('#about')), wk = top(works), sk = top($('#skills')), ct = top($('#contact')), h = HR[sel], d = DEG[sel];
      K = [[0, 'hero', 8.2, null], [vh * .3, 'hero', 8.3, null], [ab - vh * .1, 'about', 8.4, 40], [Math.max(ab, wk - vh * .7), 'about', 8.6, 30], [wk - vh * .1, 'work', h, d], [sk - vh * .5, 'work', h, d], [Math.max(sk - vh * .4, ct - vh * .8), 'finale', 24, d], [ct, 'finale', 24, null]]; total = document.documentElement.scrollHeight;
    }
    stage = () => {
      if (S.driving) return; const y = scrollY; let i = 0; while (i < K.length - 2 && y > K[i + 1][0]) i++;
      const a = K[i], b = K[i + 1], t = Math.max(0, Math.min(1, (y - a[0]) / Math.max(1, b[0] - a[0])));
      S.A = a[1]; S.B = b[1]; S.mix = reduce ? (t > .5 ? 1 : 0) : t; S.hourTo = a[2] + (b[2] - a[2]) * t;
      S.route = a[3] === null || b[3] === null ? (t > .5 ? b[3] : a[3]) : a[3] + (b[3] - a[3]) * t; if (S.route !== null) S.route *= rad;
    };
    relay = () => { layout(); stage(); }; relay(); addEventListener('resize', relay); addEventListener('load', relay); new ResizeObserver(() => { if (document.documentElement.scrollHeight !== total) relay(); }).observe($('main')); if (document.fonts) document.fonts.ready.then(relay);

    /* 運転 */
    const near = $('#near'); let hold = null;
    W.on('near', id => { near.hidden = !id; if (id) { $('#nearName').textContent = NAMES[id]; near.dataset.w = id; } });
    const drive = on => { if (on) { scrollTo({ top: 0, behavior: 'instant' }); S.hourTo = 8.5; S.route = null; S.buildTo = 5; } S.driving = on; S.moved = false; S.active = true; S.target = null; S.keys = {}; hold = null; body.classList.toggle('driving', on); $('#hud').hidden = !on; if (on) $('#exitBtn').focus({ preventScroll: true }); else { near.hidden = true; $('#driveBtn').focus({ preventScroll: true }); stage(); } };
    $('#driveBtn').addEventListener('click', () => drive(true)); $('#exitBtn').addEventListener('click', () => drive(false)); near.addEventListener('click', e => { e.preventDefault(); drive(false); show(near.dataset.w, 'jump'); });
    const KEY = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
    addEventListener('keydown', e => { if (!S.driving) return; if (e.key === 'Escape') return drive(false); const k = KEY[e.code]; if (k) { S.keys[k] = true; e.preventDefault(); } });
    addEventListener('keyup', e => { const k = KEY[e.code]; if (k) S.keys[k] = false; }); addEventListener('blur', () => { S.keys = {}; });
    const go = () => { if (!hold || !S.driving) return; const p = W.ground(hold.clientX, hold.clientY); if (p) { S.target = p; S.moved = true; } requestAnimationFrame(go); };
    addEventListener('pointerdown', e => { if (S.driving && !e.target.closest('a, button')) { hold = e; go(); } }); addEventListener('pointermove', e => { if (hold) hold = e; });
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { if (hold) { hold = null; S.target = null; } });

    /* 最初の画面: 建物も押せる */
    const hero = $('#hero'), at = e => e.target.closest('.hero-copy') || S.build < 4 ? null : W.pick(e.clientX, e.clientY); let hot = null;
    hero.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; S.px = e.clientX / innerWidth * 2 - 1; S.py = e.clientY / innerHeight * 2 - 1; const k = at(e); if (k !== hot) { if (hot) L[hot].classList.remove('on'); if (k) { W.pop(k); L[k].classList.add('on'); } hot = k; hero.classList.toggle('hot', !!k); } });
    hero.addEventListener('click', e => { const k = at(e); if (k) show(k, 'jump'); });
  } else { document.body.classList.add('no-gl'); $('#driveBtn').hidden = true; }

  /* ---------- スクロール ---------- */
  const links = $$('.nav nav a[href^="#"]'), secs = links.map(a => $(a.hash)), hc = $('.hero-copy'); let tk = false;
  const onScroll = () => {
    tk = false; stage(); const vh = innerHeight, o = Math.max(0, 1 - scrollY / vh * 2.2); hc.style.opacity = o; hc.style.visibility = o ? '' : 'hidden';
    let c = -1; secs.forEach((s, i) => { if (s.getBoundingClientRect().top < vh * .4) c = i; }); links.forEach((q, i) => { q.classList.toggle('on', i === c); if (i === c) q.setAttribute('aria-current', 'true'); else q.removeAttribute('aria-current'); });
  };
  addEventListener('scroll', () => { if (!tk) { tk = true; requestAnimationFrame(onScroll); } }, { passive: true }); onScroll();

  /* ---------- Heaven's Fortress の写真 ---------- */
  const G = EN ? [
    ['World', '', [['hf-street', 'A street lined with brick houses'], ['hf-title', 'Title screen: a fortress floating in the sky with a red crest'], ['hf-plaza', 'A player standing in the plaza'], ['hf-garden', 'A garden with trees and benches'], ['hf-door', 'A wooden door at the end of a stone path'], ['hf-result', 'The match results on a board in the sky']]],
    ['TOKUDAI OF TANKS', 'Tank battle', [['tank-1', 'Aiming at an enemy tank on a grassy field'], ['tank-2', 'A shell hitting its target'], ['gate-tank', 'The entrance: stone towers and an iron gate']]],
    ['ULTIMATE CHESS', 'Chess', [['chess-1', 'The chessboard on your turn'], ['chess-2', 'The chessboard with a victory message'], ['gate-chess', 'The entrance: white columns']]],
    ['MODERN NINJA', 'FPS', [['fps-1', 'Moving through a building with a gun raised'], ['fps-2', 'Aiming down a dark corridor'], ['gate-fps', 'The entrance: a Japanese-style building']]],
    ['ASFALT FURY', 'Racing', [['race-3', 'Racing around the track'], ['race-1', 'A showroom with cars on display'], ['race-2', 'The car selection screen'], ['gate-race', 'The entrance: a wooden arch']]]
  ] : [
    ['ワールド', '', [['hf-street', 'レンガの家が並ぶ通り'], ['hf-title', 'タイトル画面。空に浮かぶ要塞と赤い紋章'], ['hf-plaza', 'プレイヤーが立つ広場'], ['hf-garden', '木々とベンチのある庭'], ['hf-door', '石畳の先にある木の扉'], ['hf-result', '空に掲げられた対戦結果のボード']]],
    ['TOKUDAI OF TANKS', '戦車戦', [['tank-1', '草地で敵の戦車をねらう場面'], ['tank-2', '砲弾が命中した場面'], ['gate-tank', '石の塔と鉄の門の入口']]],
    ['ULTIMATE CHESS', 'チェス', [['chess-1', '自分の番のチェス盤'], ['chess-2', '勝利の表示が出たチェス盤'], ['gate-chess', '白い柱の入口']]],
    ['MODERN NINJA', 'FPS', [['fps-1', '銃をかまえて屋内を進む場面'], ['fps-2', '暗い通路をねらう場面'], ['gate-fps', '和風の建物の入口']]],
    ['ASFALT FURY', 'レース', [['race-3', 'コースを走るレース中の画面'], ['race-1', '車が展示されたショールーム'], ['race-2', '乗る車を選ぶ画面'], ['gate-race', '木のアーチの入口']]]
  ], ALL = G.flatMap(([n, k, a], g) => a.map(([f, t], i) => ({ f, t, g, no: `${i + 1} / ${a.length}`, name: k ? say(`${n}（${k}）`, `${n} (${k})`) : say('ワールドの風景', 'Around the world') })));
  let at = 0; const im = $('#shotImg'), src = f => `${ROOT}images/web/${f}.webp`;
  $('#shotTabs').innerHTML = G.map(([n, k, a]) => `<button type="button"><img src="${src(a[0][0])}" alt="" width="120" height="68"><b>${n}</b>${k ? `<small>${k}</small>` : `<small>${say('街の風景', 'Scenery')}</small>`}</button>`).join('');
  const tabs = $$('#shotTabs button');
  const shot = i => { at = (i + ALL.length) % ALL.length; const o = ALL[at]; im.src = src(o.f); im.alt = o.t; $('#shotName').textContent = o.name; $('#shotNo').textContent = o.no; tabs.forEach((b, k) => b.setAttribute('aria-pressed', k === o.g)); new Image().src = src(ALL[(at + 1) % ALL.length].f); };
  tabs.forEach((b, g) => b.addEventListener('click', () => shot(ALL.findIndex(o => o.g === g))));
  $('#shotPrev').addEventListener('click', () => shot(at - 1)); $('#shotNext').addEventListener('click', () => shot(at + 1));
  let sx = null; im.draggable = false; $('#shot').addEventListener('pointerdown', e => { sx = e.target === im ? e.clientX : null; }); $('#shot').addEventListener('pointerup', e => { if (sx !== null && Math.abs(e.clientX - sx) > 40) shot(at + (e.clientX < sx ? 1 : -1)); sx = null; }); shot(0);

  /* ---------- 動画 ---------- */
  $$('.yt').forEach(b => b.addEventListener('click', () => { const f = document.createElement('iframe'); f.src = `https://www.youtube-nocookie.com/embed/${b.dataset.v}?start=${b.dataset.t}&autoplay=1`; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.title = b.getAttribute('aria-label'); f.referrerPolicy = 'strict-origin-when-cross-origin'; b.before(f); b.hidden = true; f.focus(); }));

  /* ---------- 遅延ロードの概念図 ---------- */
  (function () {
    const c = $('#tiles'), x = c.getContext('2d'), CX = 16, CY = 10, S = 60, load = new Float32Array(CX * CY), all = $('#tileAll');
    const p = { x: 7.5, y: 5.4, tx: 7.5, ty: 5.4 }; let on = false, last = 0, moved = false;
    // 斜めから見た街。まわりの区画だけが、地面から組み上がる
    const B = [[1,1,3,2,3,'#F7F5EE'],[5,1,2,1,2,'#F0DDB8'],[8,1,3,2,4,'#F7F5EE'],[12,1,1,2,2,'#D3E3EE'],[14,1,1,2,3,'#F7F5EE'],[1,5,2,3,2,'#F0DDB8'],[4,6,2,3,4,'#D3E3EE'],[9,5,2,2,3,'#F7F5EE'],[12,5,3,3,3,'#F7F5EE'],[8,8,3,1,1,'#F0DDB8']], HX = 36, HY = 20, OX = 372, OY = 104, FL = 21;
    const cam = { x: 0, y: 0, z: 1 }, cell = Array.from({ length: CX * CY }, (_, k) => { const i = k % CX, j = k / CX | 0, b = B.find(q => i >= q[0] && i < q[0] + q[2] && j >= q[1] && j < q[1] + q[3]); return { b, road: j === 4 || i === 7 || i === 11, t: [] }; });
    let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647; cell.forEach(q => { if (!q.b && !q.road) for (let n = r() * 3.4 | 0; n--;) q.t.push([.2 + r() * .6, .2 + r() * .6, .75 + r() * .5]); q.t.sort((a, b) => a[0] + a[1] - b[0] - b[1]); });
    const shade = (h, k) => 'rgb(' + [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) * k | 0) + ')', poly = (col, ...q) => { x.fillStyle = col; x.beginPath(); q.forEach((v, i) => i ? x.lineTo(v[0], v[1]) : x.moveTo(v[0], v[1])); x.closePath(); x.fill(); }, iso = (i, j, h = 0) => [OX + (i - j) * HX, OY + (i + j) * HY - h];
    function block(i, j, h0, h, col) { const [a, b, c2, d] = [iso(i, j, h), iso(i + 1, j, h), iso(i + 1, j + 1, h), iso(i, j + 1, h)], dn = q => [q[0], q[1] + h - h0]; poly(shade(col, .84), d, c2, dn(c2), dn(d)); poly(shade(col, .66), c2, b, dn(b), dn(c2)); poly(col, a, b, c2, d); }
    function tile(k) {
      const i = k % CX, j = k / CX | 0, l = load[k], q = cell[k]; if (l <= .01) { x.strokeStyle = 'rgba(15,39,66,.22)'; x.lineWidth = 1.5; x.beginPath(); [iso(i, j), iso(i + 1, j), iso(i + 1, j + 1), iso(i, j + 1)].forEach((v, n) => n ? x.lineTo(...v) : x.moveTo(...v)); x.closePath(); x.stroke(); return; }
      const e1 = 1 - Math.pow(1 - l, 3), g = -34 * (1 - e1); x.globalAlpha = Math.min(1, l * 2); block(i, j, g - 9, g, q.road ? '#A9AFB8' : (i + j) % 2 ? '#86C95F' : '#7DC058');
      if (q.road) { const v = j === 4 && i !== 7 && i !== 11; if (v || j !== 4) { x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.moveTo(...iso(i + (v ? .28 : .5), j + (v ? .5 : .28), g)); x.lineTo(...iso(i + (v ? .72 : .5), j + (v ? .5 : .72), g)); x.stroke(); } }
      if (q.b) { const h = q.b[4] * FL * Math.max(0, Math.min(1, l * 1.7 - .7)); if (h > 1) { block(i, j, g, g + h, q.b[5]); x.fillStyle = '#5B86A6'; for (let f = 0; (f + 1) * FL <= h + 1; f++) for (const u of [.18, .62]) for (const sd of [0, 1]) { const P = sd ? (a, z) => iso(i + 1, j + a, g + z) : (a, z) => iso(i + a, j + 1, g + z), z = f * FL + 6; if (sd ? i + 1 < q.b[0] + q.b[2] : j + 1 < q.b[1] + q.b[3]) continue; poly(sd ? '#47708F' : '#6C9AB9', P(u, z), P(u + .22, z), P(u + .22, z + 10), P(u, z + 10)); } } }
      for (const [a, b, w] of q.t) { const [X, Y] = iso(i + a, j + b, g), z = w * Math.max(0, Math.min(1, l * 1.7 - .7)); if (z < .05) continue; x.fillStyle = 'rgba(15,39,66,.22)'; x.beginPath(); x.ellipse(X + 5 * z, Y + 1, 12 * z, 6 * z, 0, 0, 7); x.fill(); x.fillStyle = '#7A5236'; x.fillRect(X - 2 * z, Y - 11 * z, 4 * z, 11 * z); for (const [dx, dy, R, cl] of [[0, -20, 12, '#2F8451'], [-2, -23, 9, '#3F9C57'], [-4, -26, 5, '#5DB868']]) { x.fillStyle = cl; x.beginPath(); x.arc(X + dx * z, Y + dy * z, R * z, 0, 7); x.fill(); } }
      x.globalAlpha = 1;
    }
    function mark() { const k = Math.min(CY - 1, p.y | 0) * CX + Math.min(CX - 1, p.x | 0), b = cell[k].b, [X, Y] = iso(p.x, p.y, b ? b[4] * FL * load[k] : 0); x.fillStyle = 'rgba(15,39,66,.35)'; x.beginPath(); x.ellipse(X, Y, 11, 6, 0, 0, 7); x.fill(); x.fillStyle = '#FFC93C'; x.strokeStyle = '#0F2742'; x.lineWidth = 3.5; x.beginPath(); x.moveTo(X, Y); x.bezierCurveTo(X - 4, Y - 14, X - 17, Y - 20, X - 17, Y - 34); x.arc(X, Y - 34, 17, Math.PI, 0); x.bezierCurveTo(X + 17, Y - 20, X + 4, Y - 14, X, Y); x.fill(); x.stroke(); x.fillStyle = '#0F2742'; x.beginPath(); x.arc(X, Y - 34, 6, 0, 7); x.fill(); }
    function frame(t) {
      if (!on) return; requestAnimationFrame(frame); const dt = Math.min(.05, (t - last) / 1000); last = t;
      if (!moved && !reduce) { p.tx = 7.7 + Math.sin(t * .0004) * 5; p.ty = 4.5; }
      const sp = all.checked ? .7 : 4.2, dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy); if (d > .02) { const v = Math.min(d, sp * dt) * (all.checked && Math.random() > .35 ? 0 : 1); p.x += dx / d * v; p.y += dy / d * v; }
      let n = 0; for (let k = 0; k < CX * CY; k++) { const near = all.checked || Math.hypot(k % CX + .5 - p.x, (k / CX | 0) + .5 - p.y) < 2.6; if (near) n++; load[k] = Math.max(0, Math.min(1, load[k] + (near ? 2.6 : -1.8) * dt)); }
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 960, 640); const z = c.clientWidth < 560 ? 1.75 : 1, [hx, hy] = iso(p.x, p.y), f = 1 - Math.exp(-dt * 5); cam.z = z; const wx = z > 1 ? 480 - hx * z : 0, wy = z > 1 ? 350 - hy * z : 0; cam.x += (wx - cam.x) * f; cam.y += (wy - cam.y) * f; x.setTransform(z, 0, 0, z, cam.x, cam.y); const row = (p.x | 0) + (p.y | 0); for (let q = 0; q < CX + CY - 1; q++) { for (let j = Math.max(0, q - CX + 1); j <= Math.min(CY - 1, q); j++) tile(j * CX + q - j); if (q === Math.min(row, CX + CY - 2)) mark(); }
      const msg = all.checked ? say(`${n}区画すべてを読み込み中。重くて進めません`, `Loading all ${n} areas. Too heavy to move`) : say(`読み込み中 ${n} / ${CX * CY} 区画`, `Loading ${n} / ${CX * CY} areas`); const el = $('#tileMsg'); if ((moved || all.checked) && el.textContent !== msg) el.textContent = msg;
    }
    const go = e => { const q = c.getBoundingClientRect(), a = (((e.clientX - q.left) / q.width * 960 - cam.x) / cam.z - OX) / HX, b = (((e.clientY - q.top) / q.height * 640 - cam.y) / cam.z - OY) / HY; p.tx = Math.max(.3, Math.min(CX - .3, (a + b) / 2)); p.ty = Math.max(.5, Math.min(CY - .3, (b - a) / 2)); if (!moved) moved = true };
    c.addEventListener('pointermove', go); c.addEventListener('pointerdown', go);
    c.addEventListener('keydown', e => { const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (k) { e.preventDefault(); moved = true; p.tx = Math.max(.3, Math.min(CX - .3, p.x + k[0])); p.ty = Math.max(.5, Math.min(CY - .3, p.y + k[1])); } });
    new IntersectionObserver(e => { const v = e[0].isIntersecting; if (v && !on) { on = true; last = performance.now(); requestAnimationFrame(frame); } else if (!v) on = false; }).observe(c);
  })();

  /* 言語を切り替えても、見ていた場所と作品を引き継ぐ */
  const lang = $('.lang'); lang.addEventListener('click', () => { const c = $('.nav a.on'); lang.hash = !c ? '' : c.hash === '#works' ? sel : c.hash; });

  /* #odd のような直接リンクでも、その作品を開く */
  const open = () => { const id = location.hash.slice(1); show(NAMES[id] ? id : sel, NAMES[id] ? 'jump' : false); }; addEventListener('hashchange', () => { if (NAMES[location.hash.slice(1)]) open(); }); open();
})();
