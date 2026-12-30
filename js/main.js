(function () {
  'use strict';
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const W = window.World, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NAMES = { hf: "Heaven's Fortress", gl: 'OpenGL講座', toku: 'Tokudiverse', odd: 'ODD ODDS', proxi: 'ProxiPass', ai: '画像認識AI' };
  const IDS = Object.keys(NAMES);
  if (!W) document.body.classList.add('no-gl');

  /* ---------- スタンプ ---------- */
  let got = new Set();
  try { got = new Set((JSON.parse(localStorage.getItem('stamps')) || []).filter(i => NAMES[i])); } catch (e) {}
  const toast = $('#toast'); let toastT;
  const nextId = () => { const y = scrollY; const rest = IDS.filter(i => !got.has(i)); return rest.find(i => $('#' + i).getBoundingClientRect().top + scrollY > y + 200) || rest[0]; };
  function paintStamps() {
    $$('[data-s]').forEach(e => { e.classList.toggle('got', got.has(e.dataset.s)); });
    $('#stampN').textContent = got.size;
    const done = got.size === 6, n = nextId();
    $('#finTitle').textContent = done ? '6つの作品、制覇です。' : 'おつかれさまでした。';
    $('#finMsg').textContent = done ? 'ぜんぶ遊んでくれて、ありがとうございます。お祝いの花火をどうぞ。' : got.size ? `あと${6 - got.size}つ遊ぶと、島に花火が上がります。` : '作品で遊ぶたびにスタンプがたまります。6つそろうと、島に花火が上がります。';
    const b = $('#finNext'); if (done) { b.textContent = '花火を打ち上げる'; b.removeAttribute('href'); b.setAttribute('role', 'button'); b.tabIndex = 0; } else { b.textContent = NAMES[n] + 'で遊ぶ'; b.href = '#' + n; }
    if (W) W.state.big = done;
  }
  function stamp(id) {
    if (got.has(id)) return; got.add(id);
    try { localStorage.setItem('stamps', JSON.stringify([...got])); } catch (e) {}
    paintStamps();
    const n = nextId(); toast.hidden = true; void toast.offsetWidth; toast.hidden = false;
    toast.querySelector('p').textContent = n ? `スタンプ ${got.size}/6` : '6つそろいました';
    const a = toast.querySelector('a'); a.href = n ? '#' + n : '#finale'; a.textContent = n ? `次は ${NAMES[n]}` : '花火を見にいく';
    clearTimeout(toastT); toastT = setTimeout(() => { toast.hidden = true; }, 6000);
  }
  toast.querySelector('a').addEventListener('click', () => { toast.hidden = true; });
  const fire = () => { if (W && got.size === 6) for (let i = 0; i < 7; i++) setTimeout(() => W.burst((i % 2 ? -1 : 1) * (innerWidth < innerHeight ? 3 + Math.random() * 8 : 17 + Math.random() * 14), 13 + Math.random() * 10, -8 - Math.random() * 12, 150), i * 170); };
  $('#finNext').addEventListener('click', fire); $('#finNext').addEventListener('keydown', e => { if (got.size === 6 && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fire(); } });

  /* ---------- 3D島 ---------- */
  if (W) {
    const labels = $('#labels'), L = {};
    IDS.forEach(id => { const a = document.createElement('a'); a.className = 'lb'; a.href = '#' + id; a.dataset.s = id; a.textContent = NAMES[id]; labels.append(a); L[id] = a; });
    W.on('labels', (ls, driving, build) => {
      for (const [id, x, y] of ls) { const e = L[id]; e.classList.toggle('show', !driving && build > 4.2); const w = e.offsetWidth / 2, W2 = labels.clientWidth; e.style.transform = `translate(${Math.max(w + 6, Math.min(W2 - w - 6, x)) - w}px, ${y - 36}px)`; }
    });
    const near = $('#near');
    W.on('near', id => { near.hidden = !id; if (id) { $('#nearName').textContent = NAMES[id]; near.href = '#' + id; } });

    const drive = on => { W.state.driving = on; W.state.target = null; W.state.keys = {}; if (on) W.state.touched = true; document.body.classList.toggle('driving', on); $('#hud').hidden = !on; if (on) { scrollTo({ top: 0, behavior: 'auto' }); $('#exitBtn').focus({ preventScroll: true }); } else $('#driveBtn').focus({ preventScroll: true }); };
    $('#driveBtn').addEventListener('click', () => drive(true)); $('#exitBtn').addEventListener('click', () => drive(false));
    near.addEventListener('click', () => { if (W.state.driving) drive(false); });
    const KEY = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
    addEventListener('keydown', e => { if (!W.state.driving) return; if (e.key === 'Escape') return drive(false); const k = KEY[e.code]; if (k) { W.state.keys[k] = true; e.preventDefault(); } });
    addEventListener('keyup', e => { const k = KEY[e.code]; if (k) W.state.keys[k] = false; });
    addEventListener('blur', () => { W.state.keys = {}; });

    // ドラッグで回転 / クリックで車を走らせる
    $$('.stage').forEach(s => {
      let d = null, hold = null; const again = () => { if (hold && W.state.driving) { goto(hold); requestAnimationFrame(again); } };
      const goto = e => { const r = s.getBoundingClientRect(), p = W.ground(e.clientX - r.left, e.clientY - r.top); if (p) { W.state.target = p; W.state.touched = true; document.body.classList.add('touched'); } };
      s.addEventListener('pointerdown', e => { if (e.target.closest('a')) return; d = { x: e.clientX, y: e.clientY, yaw: W.state.dragYaw, m: 0 }; s.setPointerCapture(e.pointerId); if (W.state.driving) { const idle = !hold; hold = { clientX: e.clientX, clientY: e.clientY }; if (idle) again(); } });
      s.addEventListener('pointermove', e => {
        const r = s.getBoundingClientRect(); if (e.pointerType === 'mouse') { W.state.px = (e.clientX - r.left) / r.width * 2 - 1; W.state.py = (e.clientY - r.top) / r.height * 2 - 1; }
        if (!d) return; d.m = Math.max(d.m, Math.hypot(e.clientX - d.x, e.clientY - d.y));
        if (W.state.driving) hold = { clientX: e.clientX, clientY: e.clientY }; else if (d.m > 6) W.state.dragYaw = d.yaw - (e.clientX - d.x) * .006;
      });
      s.addEventListener('pointerup', e => { if (d && d.m <= 6 && s.id === 'heroStage' && !W.state.driving) goto(e); if (hold) { hold = null; W.state.target = null; } d = null; });
      s.addEventListener('pointercancel', () => { d = hold = null; W.state.target = null; });
    });

    // 1つのcanvasを、見えている舞台へ移動させて使い回す
    const seen = new Map(), stages = [[$('#heroStage'), 'hero'], [$('#pipeStage'), 'pipeline'], [$('#finStage'), 'finale']];
    const pick = () => { let b = null, m = 0; for (const s of stages) { const v = seen.get(s[0]) || 0; if (v > m) { m = v; b = s; } } if (!b) return W.hide(); if (W.state.host !== b[0] && W.state.driving) drive(false); const ch = W.state.host !== b[0]; W.mount(b[0], b[1]); if (ch && b[1] === 'pipeline') pipe(+range.value, true); };
    const io = new IntersectionObserver(es => { es.forEach(e => seen.set(e.target, e.isIntersecting ? e.intersectionRect.height + 1 : 0)); pick(); }, { threshold: [0, .1, .3, .6, 1], rootMargin: '80px 0px' });

    /* 描画パイプライン */
    const range = $('#pipeRange'), steps = $$('#pipeSteps button');
    const MSG = ['', '頂点：点の位置を決める', '線：3つずつ結んで三角形にする', '面：三角形を色で塗る', '光：太陽の向きで明るさと影をつける', '質感：レンガや石の模様を貼る'];
    function pipe(v, snap) { W.state.buildTo = v; if (snap) W.state.build = v; range.style.setProperty('--p', v / 5 * 100 + '%'); const i = Math.max(1, Math.ceil(v - .02)); steps.forEach((b, k) => b.classList.toggle('on', k + 1 === i)); return i; }
    const touchPipe = v => { const i = pipe(v); $('#pipeMsg').textContent = MSG[i]; range.setAttribute('aria-valuetext', MSG[i]); stamp('gl'); };
    range.addEventListener('input', () => touchPipe(+range.value)); steps.forEach(b => b.addEventListener('click', () => { range.value = b.dataset.v; touchPipe(+b.dataset.v); }));
    pipe(5);
    W.mount(stages[0][0], 'hero'); if (!reduce && scrollY < 200) { W.state.build = 0; } W.state.buildTo = 5;
    stages.forEach(s => io.observe(s[0]));
  } else { $('#driveBtn').hidden = true; $('#heroTip').hidden = true; $('.pipe').hidden = true; }
  paintStamps();

  /* ---------- ナビ現在地 ---------- */
  const links = $$('.nav nav a'), secs = ['about', 'works', 'research', 'skills'].map(i => $('#' + i));
  const bg = $('.hf-bg'); let tk = false;
  const road = $('#road'); let py = scrollY;
  const onScroll = () => { tk = false; const pr = scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight); road.style.setProperty('--sp', Math.min(1, pr).toFixed(4)); if (Math.abs(scrollY - py) > 4) { road.style.setProperty('--dir', scrollY < py ? -1 : 1); py = scrollY; } let c = -1; secs.forEach((s, i) => { if (s.getBoundingClientRect().top < innerHeight * .4) c = i; }); if (c === 2 && $('#odd').getBoundingClientRect().top < innerHeight * .4) c = 1; if ($('#finale').getBoundingClientRect().top < innerHeight * .4) c = -1; links.forEach((a, i) => a.classList.toggle('on', i === c)); if (!reduce) { const r = bg.parentNode.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) bg.style.transform = `translateY(${Math.max(-15, Math.min(0, (r.top - innerHeight * .1) / innerHeight * 14 - 4))}%)`; } };
  addEventListener('scroll', () => { if (!tk) { tk = true; requestAnimationFrame(onScroll); } }, { passive: true }); onScroll();

  /* ---------- 自己紹介 ---------- */
  const tabs = $$('#aboutSeg button');
  const tab = (i, f) => tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1; $('#p' + k).hidden = k !== i; if (k === i && f) t.focus(); });
  tabs.forEach((t, i) => { t.addEventListener('click', () => tab(i)); t.addEventListener('keydown', e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) tab((i + d + 3) % 3, true); }); });

  /* ---------- Heaven's Fortress ---------- */
  const G = { tank: ['TOKUDAI OF TANKS', ['tank-1', 'tank-2']], chess: ['ULTIMATE CHESS', ['chess-1', 'chess-2']], fps: ['MODERN NINJA', ['fps-1', 'fps-2']], race: ['ASFALT FURY', ['race-3', 'race-1', 'race-2']] };
  let cur = null, gi = 0;
  const gimg = $('#gateImg'); const showG = () => { const [n, a] = G[cur]; gimg.src = `images/web/${a[gi]}.webp`; gimg.alt = `${n}のプレイ画面 ${gi + 1}`; $('#gateName').textContent = `${n}　${gi + 1}/${a.length}`; };
  $$('#gateGrid button').forEach(b => b.addEventListener('click', () => { if (cur) return; cur = b.dataset.g; gi = 0; b.classList.add('enter'); setTimeout(() => { showG(); $('#gateGrid').hidden = true; $('#gateView').hidden = false; b.classList.remove('enter'); $('#gateNext').focus({ preventScroll: true }); stamp('hf'); }, reduce ? 0 : 420); }));
  $('#gateNext').addEventListener('click', () => { gi = (gi + 1) % G[cur][1].length; showG(); });
  $('#gateBack').addEventListener('click', () => { const g = cur; cur = null; $('#gateView').hidden = true; $('#gateGrid').hidden = false; $(`[data-g=${g}]`).focus({ preventScroll: true }); });

  /* ---------- 動画 ---------- */
  $$('.yt').forEach(b => b.addEventListener('click', () => { const f = document.createElement('iframe'); f.src = `https://www.youtube-nocookie.com/embed/${b.dataset.id}?start=${b.dataset.t}&autoplay=1`; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.title = b.getAttribute('aria-label'); f.referrerPolicy = 'strict-origin-when-cross-origin'; b.replaceWith(f); }));

  /* ---------- 遅延ロードの概念図 ---------- */
  (function () {
    const c = $('#tiles'), x = c.getContext('2d'), CX = 16, CY = 10, S = 60, load = new Float32Array(CX * CY), all = $('#tileAll');
    const p = { x: 7.5, y: 5.4, tx: 7.5, ty: 5.4 }; let on = false, last = 0, moved = false;
    const B = [[1,1,3,2,'#F6F5F0'],[5,1,2,1,'#E9DCC3'],[9,1,4,2,'#F6F5F0'],[1,5,2,3,'#E9DCC3'],[4,7,3,2,'#F6F5F0'],[9,5,2,2,'#DCE6EC'],[12,5,3,3,'#F6F5F0'],[8,8,3,1,'#E9DCC3'],[14,1,1,2,'#DCE6EC']];
    const trees = []; let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 150; i++) { const a = r() * CX, b = r() * CY; if (!B.some(q => a > q[0] - .25 && a < q[0] + q[2] + .25 && b > q[1] - .25 && b < q[1] + q[3] + .25) && Math.abs(b - 4) > .55 && Math.abs(a - 7.7) > .5 && Math.abs(a - 11.5) > .4) trees.push([a, b, .13 + r() * .13]); }
    const map = document.createElement('canvas'); map.width = 960; map.height = 600; const m = map.getContext('2d');
    m.fillStyle = '#83C25E'; m.fillRect(0, 0, 960, 600); m.fillStyle = '#D8D2C4'; m.fillRect(0, 3.65 * S, 960, .7 * S); m.fillRect(7.4 * S, 0, .6 * S, 600); m.fillRect(11.25 * S, 0, .5 * S, 600);
    B.forEach(([a, b, w, h, col]) => { m.fillStyle = 'rgba(15,39,66,.28)'; m.fillRect(a * S + 12, b * S + 14, w * S - 8, h * S - 8); m.fillStyle = col; m.fillRect(a * S + 4, b * S + 4, w * S - 8, h * S - 8); m.fillStyle = 'rgba(15,39,66,.13)'; for (let i = 0; i < w * 2; i++) for (let j = 0; j < h * 2; j++) m.fillRect(a * S + 14 + i * 29, b * S + 14 + j * 28, 13, 11); });
    trees.forEach(([a, b, q]) => { m.fillStyle = 'rgba(15,39,66,.25)'; m.beginPath(); m.arc(a * S + 4, b * S + 5, q * S, 0, 7); m.fill(); m.fillStyle = '#2F8451'; m.beginPath(); m.arc(a * S, b * S, q * S, 0, 7); m.fill(); m.fillStyle = '#48A85A'; m.beginPath(); m.arc(a * S - 2, b * S - 3, q * S * .6, 0, 7); m.fill(); });
    function frame(t) {
      if (!on) return; requestAnimationFrame(frame); const dt = Math.min(.05, (t - last) / 1000); last = t;
      if (!moved && !reduce) { p.tx = 7.7 + Math.sin(t * .0004) * 5; p.ty = 4 + Math.sin(t * .0007) * .3; }
      const sp = all.checked ? .7 : 4.2, dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy); if (d > .02) { const v = Math.min(d, sp * dt) * (all.checked && Math.random() > .35 ? 0 : 1); p.x += dx / d * v; p.y += dy / d * v; }
      let n = 0; for (let j = 0; j < CY; j++) for (let i = 0; i < CX; i++) { const k = j * CX + i, near = all.checked || Math.hypot(i + .5 - p.x, j + .5 - p.y) < 2.3; if (near) n++; load[k] = Math.max(0, Math.min(1, load[k] + (near ? 3.2 : -2) * dt)); }
      x.clearRect(0, 0, 960, 600);
      for (let j = 0; j < CY; j++) for (let i = 0; i < CX; i++) { const l = load[j * CX + i], X = i * S, Y = j * S; if (l < 1) { x.strokeStyle = 'rgba(15,39,66,.2)'; x.lineWidth = 1.5; x.strokeRect(X + 1, Y + 1, S - 2, S - 2); } if (l > 0) { const e = 1 - Math.pow(1 - l, 3), z = S * e; x.globalAlpha = Math.min(1, l * 1.6); x.drawImage(map, X, Y, S, S, X + (S - z) / 2, Y + (S - z) / 2, z, z); x.globalAlpha = 1; } }
      const X = p.x * S, Y = p.y * S; x.fillStyle = 'rgba(15,39,66,.35)'; x.beginPath(); x.ellipse(X, Y + 15, 14, 6, 0, 0, 7); x.fill(); x.fillStyle = '#1ED24B'; x.strokeStyle = '#0F2742'; x.lineWidth = 4; x.beginPath(); x.roundRect(X - 10, Y - 12, 20, 28, 9); x.fill(); x.stroke(); x.beginPath(); x.arc(X, Y - 20, 11, 0, 7); x.fill(); x.stroke();
      const msg = all.checked ? `${n}区画すべてを読み込み中。重くて進めません` : `読み込み中 ${n} / ${CX * CY} 区画`; const el = $('#tileMsg'); if ((moved || all.checked) && el.textContent !== msg) el.textContent = msg;
    }
    const go = e => { const q = c.getBoundingClientRect(); p.tx = Math.max(.3, Math.min(CX - .3, (e.clientX - q.left) / q.width * CX)); p.ty = Math.max(.5, Math.min(CY - .3, (e.clientY - q.top) / q.height * CY)); if (!moved) { moved = true; setTimeout(() => stamp('toku'), 900); } };
    c.addEventListener('pointermove', go); c.addEventListener('pointerdown', go);
    c.addEventListener('keydown', e => { const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (k) { e.preventDefault(); moved = true; p.tx = Math.max(.3, Math.min(CX - .3, p.x + k[0])); p.ty = Math.max(.5, Math.min(CY - .3, p.y + k[1])); stamp('toku'); } });
    all.addEventListener('change', () => stamp('toku'));
    new IntersectionObserver(e => { const v = e[0].isIntersecting; if (v && !on) { on = true; last = performance.now(); requestAnimationFrame(frame); } else if (!v) on = false; }).observe(c);
  })();

  /* ---------- ODD ODDS ---------- */
  (function () {
    const art = $('#oddArt'); let manual = 0;
    art.addEventListener('pointermove', e => { const r = art.getBoundingClientRect(); art.style.setProperty('--x', e.clientX - r.left + 'px'); art.style.setProperty('--y', e.clientY - r.top + 'px'); manual = performance.now(); });
    let vis = false; new IntersectionObserver(e => { const v = e[0].isIntersecting; if (v && !vis) requestAnimationFrame(sway); vis = v; }).observe(art);
    function sway(t) { if (!vis) return; if (!reduce && t - manual > 2500) { art.style.setProperty('--x', 50 + Math.sin(t * .0006) * 27 + '%'); art.style.setProperty('--y', 42 + Math.sin(t * .0011) * 13 + '%'); } requestAnimationFrame(sway); }
    const die = $('#die'), F = { 1: 'rotateY(0)', 2: 'rotateY(90deg)', 3: 'rotateX(90deg)', 4: 'rotateX(-90deg)', 5: 'rotateY(-90deg)', 6: 'rotateY(180deg)' }, SHOW = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
    const PIP = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
    for (let n = 1; n < 7; n++) { const f = document.createElement('div'); f.style.transform = F[n] + ' translateZ(55px)'; if (n === 1) f.className = 'one'; PIP[n].forEach(k => { const i = document.createElement('i'); i.style.gridArea = `${Math.ceil(k / 3)} / ${(k - 1) % 3 + 1}`; f.append(i); }); die.append(f); }
    let life = 3, win = 0, spin = 0, busy = false; const msg = $('#betMsg'), btns = $$('.bet-btns button');
    const paint = () => { $('#betLife').innerHTML = [0, 1, 2].map(i => `<i class="${i < life ? '' : 'off'}"></i>`).join(''); $('#betLife').setAttribute('aria-label', `残り${life}回`); $('#betWin').textContent = win; }; paint();
    btns.forEach(b => b.addEventListener('click', () => {
      if (busy) return; if (life === 0) { life = 3; win = 0; paint(); }
      busy = true; btns.forEach(q => q.disabled = true); const n = 1 + Math.floor(Math.random() * 6), odd = n % 2, ok = odd === +b.dataset.b; spin += 720; msg.textContent = '……';
      const [rx, ry] = SHOW[n]; die.style.transform = `rotateX(-14deg) rotateY(16deg) rotateX(${rx + spin}deg) rotateY(${ry + spin}deg)`;
      setTimeout(() => { if (ok) win++; else { life--; art.classList.add('out'); setTimeout(() => art.classList.remove('out'), 900); } msg.textContent = `${n}。` + (ok ? (win > 2 ? 'ツキが、怖いほど来ています。' : '読みが当たりました。') : life ? '外れ。明かりが、ひとつ消えた。' : `全部、閉じた。連勝${win}で終了です。`); if (!ok && life === 0) { paint(); } else { if (!ok) win = win; paint(); } busy = false; btns.forEach(q => q.disabled = false); stamp('odd'); }, reduce ? 100 : 1350);
    }));
  })();

  /* ---------- ProxiPass ---------- */
  (function () {
    const f = $('#file'), drop = $('#drop'), msg = $('#dropMsg'), cable = $('.cable'); let d = null, sent = false;
    const over = e => { const r = drop.getBoundingClientRect(); return e.clientX > r.left - 20 && e.clientX < r.right + 20 && e.clientY > r.top - 30 && e.clientY < r.bottom + 30; };
    const send = () => { sent = true; f.classList.add('sent'); drop.classList.remove('over'); cable.classList.add('on'); const a = f.getBoundingClientRect(), r = drop.getBoundingClientRect(), t = new DOMMatrix(getComputedStyle(f).transform); f.style.transition = 'transform .5s cubic-bezier(.2,.8,.2,1)'; f.style.transform = `translate(${t.e + r.left + r.width / 2 - a.left - a.width / 2}px, ${t.f + r.top + r.height * .42 - a.top - a.height / 2}px)`; msg.textContent = ''; 
      setTimeout(() => { drop.classList.add('done'); cable.classList.remove('on'); msg.style.paddingTop = '46%'; msg.textContent = '届きました'; stamp('proxi'); }, 750);
      setTimeout(() => { f.style.transform = ''; drop.classList.remove('done'); msg.style.paddingTop = ''; msg.textContent = 'もう一度どうぞ'; f.classList.remove('sent'); sent = false; }, 3600); };
    f.addEventListener('pointerdown', e => { if (sent) return; d = { x: e.clientX, y: e.clientY, m: 0 }; f.setPointerCapture(e.pointerId); f.classList.add('drag'); f.style.transition = 'none'; });
    f.addEventListener('pointermove', e => { if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.m = Math.max(d.m, Math.hypot(dx, dy)); f.style.transform = `translate(${dx}px, ${dy}px) rotate(${Math.max(-10, Math.min(10, dx * .04))}deg)`; drop.classList.toggle('over', over(e)); });
    const up = e => { if (!d) return; const ok = over(e), tap = d.m < 6; d = null; f.classList.remove('drag'); if (ok || tap) send(); else { f.style.transition = 'transform .4s cubic-bezier(.2,.8,.2,1)'; f.style.transform = ''; } };
    f.addEventListener('pointerup', up); f.addEventListener('pointercancel', () => { d = null; f.classList.remove('drag'); f.style.transform = ''; drop.classList.remove('over'); });
    f.addEventListener('click', e => { if (e.detail === 0 && !sent) send(); });
  })();

  /* ---------- じゃんけん ---------- */
  (function () {
    const st = 'fill="#fff" stroke="#0F2742" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"';
    const fin = (x, y, h, r) => `<rect x="${x - 13}" y="${y - h}" width="26" height="${h + 20}" rx="13" ${st} transform="rotate(${r} ${x} ${y})"/>`;
    const wrist = `<path d="M46 168v28h68v-28" ${st}/>`, palm = `<rect x="30" y="92" width="100" height="86" rx="30" ${st}/>`;
    const H = [
      ['グー', wrist + `<rect x="28" y="82" width="104" height="92" rx="32" ${st}/>` + [44, 68, 92, 116].map(x => `<rect x="${x - 14}" y="72" width="28" height="48" rx="14" ${st}/>`).join('') + `<rect x="34" y="116" width="72" height="28" rx="14" ${st}/>`],
      ['チョキ', wrist + fin(60, 96, 72, -12) + fin(94, 96, 74, 12) + palm + `<rect x="92" y="98" width="28" height="42" rx="14" ${st}/><rect x="112" y="102" width="26" height="38" rx="13" ${st}/><rect x="46" y="122" width="66" height="27" rx="13" ${st}/>`],
      ['パー', wrist + fin(42, 100, 62, -14) + fin(67, 96, 78, -4) + fin(93, 96, 76, 5) + fin(117, 102, 60, 15) + `<rect x="-6" y="118" width="58" height="27" rx="13" ${st} transform="rotate(32 40 130)"/>` + `<rect x="30" y="92" width="100" height="86" rx="30" fill="#fff"/><path d="M31 122v26a30 30 0 0 0 30 30h38a30 30 0 0 0 30-30v-30" ${st} fill="none"/>`]
    ];
    const svg = i => `<svg viewBox="-14 0 188 200" aria-hidden="true">${H[i][1]}</svg>`;
    const me = $('#handMe'), cp = $('#handCpu'), res = $('#jkRes'), hist = [], sc = [0, 0, 0]; me.innerHTML = svg(0); cp.innerHTML = svg(0); let busy = false;
    $('#bars').innerHTML = H.map(h => `<div><span>${h[0]}</span><i></i><span>33%</span></div>`).join('');
    const predict = () => { const w = [1, 1, 1], n = hist.length; hist.forEach((h, i) => { w[h] += .25; if (i > 0 && hist[i - 1] === hist[n - 1]) w[h] += 1.2; if (i > 1 && hist[i - 1] === hist[n - 1] && hist[i - 2] === hist[n - 2]) w[h] += 2; }); const t = w[0] + w[1] + w[2]; return w.map(v => v / t); };
    H.forEach((h, i) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = svg(i) + `<span>${h[0]}</span>`; b.addEventListener('click', () => play(i)); $('#jkBtns').append(b); });
    function play(i) {
      if (busy) return; busy = true; const p = predict(), mx = Math.max(...p), top = [0, 1, 2].filter(k => p[k] > mx - 1e-6), g = top[Math.random() * top.length | 0], c = (g + 2) % 3; // 予想した手に勝つ手を出す
      me.innerHTML = svg(0); cp.innerHTML = svg(0); $('.arena').classList.add('shake'); res.textContent = 'じゃん、けん';
      setTimeout(() => { $('.arena').classList.remove('shake'); me.innerHTML = svg(i); cp.innerHTML = svg(c); const r = (c - i + 3) % 3; sc[r === 0 ? 1 : r === 1 ? 0 : 2]++; res.textContent = r === 0 ? 'あいこ' : r === 1 ? 'あなたの勝ち' : '読まれました'; $('#sMe').textContent = sc[0]; $('#sDraw').textContent = sc[1]; $('#sCpu').textContent = sc[2];
        [...$('#bars').children].forEach((d, k) => { d.children[1].style.setProperty('--w', p[k] * 100 + '%'); d.children[2].textContent = Math.round(p[k] * 100) + '%'; }); $('#mindMsg').textContent = hist.length < 2 ? 'まだクセを観察中です' : `いまの読み：あなたは「${H[g][0]}」を出す`; hist.push(i); busy = false; stamp('ai'); }, reduce ? 50 : 700);
    }
  })();

  /* ---------- 技術と作品 ---------- */
  (function () {
    const TECH = [['ゲーム', { Unity: 'toku odd', 'C#': 'toku odd', URP: '', OpenGL: 'hf gl', SDL: 'hf gl', 'C++': 'hf gl job', Blender: 'hf gl', 'Substance 3D Painter': '' }], ['Python', { Keras: 'ai', '画像認識': 'ai', 'PyAutoGUI / RPA': 'job', conda: '', 'Blenderアドオン開発': '' }], ['Web・ツール', { WebGL: 'toku', 'HTML / CSS / JS': 'proxi', 'LAN P2Pアプリ': 'proxi', 'Git / GitHub': 'hf proxi', 'Qt / QtGIS': 'job', 'Cloudflare Tunnel': '' }], ['研究', { '防災シミュレーション': 'toku', VR: 'toku', 'Photon Fusion': 'toku', 'マルチプレイヤー': 'hf toku', 'メタバース空間のWeb化': 'toku', '美波町・小学生避難訓練': '' }]];
    const WK = { ...NAMES, job: '地図製作会社での開発' }, root = $('#sk'), tb = [], wb = {};
    TECH.forEach(([n, o]) => { const r = document.createElement('div'); r.className = 'sk-row'; r.innerHTML = `<h3>${n}</h3><ul></ul>`; for (const k in o) { const li = document.createElement('li'), e = document.createElement(o[k] ? 'button' : 'span'); e.textContent = k; if (o[k]) { e.type = 'button'; const it = { e, w: o[k].split(' ') }; tb.push(it); e.addEventListener('click', () => sel([it], it.w)); e.addEventListener('mouseenter', () => sel([it], it.w)); } li.append(e); r.lastChild.append(li); } $('#skTech').append(r); });
    for (const k in WK) { const b = document.createElement('button'); b.type = 'button'; b.textContent = WK[k]; const f = () => sel(tb.filter(t => t.w.includes(k)), [k]); b.addEventListener('click', f); b.addEventListener('mouseenter', f); $('#skWork').append(b); wb[k] = b; }
    let last; function sel(ts, ws) { last = [ts, ws]; root.classList.add('sel'); tb.forEach(t => { t.e.classList.toggle('on', ts.includes(t)); t.e.setAttribute('aria-pressed', ts.includes(t)); }); for (const k in wb) { wb[k].classList.toggle('on', ws.includes(k)); wb[k].setAttribute('aria-pressed', ws.includes(k)); }
      $('#skNow').innerHTML = ts.length === 1 ? `<b>${ts[0].e.textContent}</b> を使った場所：${ws.map(w => WK[w]).join('、')}` : ''; const R = root.getBoundingClientRect(); $('#skSvg').innerHTML = ts.flatMap(t => ws.filter(w => t.w.includes(w)).map(w => { const a = t.e.getBoundingClientRect(), b = wb[w].getBoundingClientRect(), x1 = $('#skTech').getBoundingClientRect().right - R.left + 8, y1 = a.top + a.height / 2 - R.top, x2 = b.left - R.left, y2 = b.top + b.height / 2 - R.top, m = Math.max(60, (x2 - x1) * .5); return `<circle cx="${x1}" cy="${y1}" r="6"/><path pathLength="1" d="M${x1} ${y1}C${x1 + m} ${y1} ${x2 - m} ${y2} ${x2} ${y2}"/>`; })).join(''); }
    const init = () => { const t = tb.find(q => q.e.textContent === 'OpenGL'); sel([t], t.w); }; (document.fonts ? document.fonts.ready : Promise.resolve()).then(init); addEventListener('resize', () => last && sel(...last));
  })();
})();
