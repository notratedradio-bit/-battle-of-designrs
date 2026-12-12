// Threads of Deception \u2014 Level 1 "Alley Sneak", Part 1 (Piece 1: movement, sneaking, hiding).
// Self-contained: TOD.start(basePath) opens a full-screen game over the page; TOD.stop() closes it.
(function () {
  'use strict';
  const WH = 540;            // world height (background drawn this tall)
  const TILE = 1080;         // background tile width in world units (1600x800 art scaled to 540 tall)
  const TILES = 3;
  const LEVEL_W = TILE * TILES;
  const GROUND = 392;        // feet line in world units
  const WALK = 210, SNEAK = 95;
  const FINISH_X = LEVEL_W - 200;
  // Spots Ethan can hide behind, per tile (dumpsters and box stacks in the alley art)
  const SPOTS_TILE = [[40, 150], [205, 440], [640, 875], [930, 1040]];
  const SPOTS = [];
  for (let t = 0; t < TILES; t++) for (const [a, b] of SPOTS_TILE) {
    const flip = t % 2 === 1;
    const lo = flip ? TILE - b : a, hi = flip ? TILE - a : b;
    SPOTS.push([t * TILE + lo, t * TILE + hi]);
  }
  const IMGS = ['alley.jpg', 'e_stand.webp', 'e_walk.webp', 'e_sneak.webp', 'e_hide.webp', 'm_talk.webp', 'm_stand.webp', 'comic1.jpg', 'comic2.jpg', 'comic3.jpg'];
  const TIPS = [
    ['move', 'Hold \u25c0 or \u25b6 to move'],
    ['sneak', 'Tap <b>SNEAK</b> to move quietly'],
    ['hide', 'Get behind a dumpster or boxes, then tap <b>HIDE</b>'],
    ['go', 'Nice. Catch up with Mia at the end of the alley'],
  ];

  let root, cv, cx, img = {}, raf = 0, last = 0, W = 0, H = 0, dpr = 1;
  let st, keys, held, base = 'game/';

  const css = `
.tod{position:fixed;inset:0;z-index:60;background:#050505;color:#f4f4f4;font-family:Inter,system-ui,sans-serif;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:none;overflow:hidden}
.tod canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.tod-top{position:absolute;left:0;right:0;top:0;padding:calc(10px + env(safe-area-inset-top)) 12px 8px;display:flex;align-items:center;gap:10px;z-index:2;background:linear-gradient(#000c,#0000)}
.tod-x{width:40px;height:40px;border-radius:50%;border:1px solid #fff3;background:#0008;color:#fff;font:700 18px Inter,sans-serif;cursor:pointer;flex:none}
.tod-title{flex:1;text-align:center;font:400 18px Anton,Impact,sans-serif;letter-spacing:.06em;margin-right:50px}
.tod-tip{position:absolute;left:50%;transform:translateX(-50%);top:calc(60px + env(safe-area-inset-top));z-index:2;background:#0b0b0bdd;border:1px solid #c8f03166;color:#fff;border-radius:999px;padding:8px 16px;font:600 14px Inter,sans-serif;white-space:nowrap;max-width:94vw;overflow:hidden;text-overflow:ellipsis;transition:opacity .3s}
.tod-tip b{color:#c8f031}
.tod-pad{position:absolute;left:0;right:0;bottom:0;padding:0 16px calc(18px + env(safe-area-inset-bottom));display:flex;justify-content:space-between;align-items:flex-end;z-index:2;pointer-events:none}
.tod-pad>div{display:flex;gap:12px;pointer-events:auto}
.tod-b{width:72px;height:72px;border-radius:50%;border:2px solid #fff4;background:#151515cc;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font:400 13px Anton,Impact,sans-serif;letter-spacing:.06em;gap:2px;touch-action:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.tod-b svg{width:26px;height:26px}
.tod-b.dir{font-size:28px;font-family:Inter,sans-serif;font-weight:800}
.tod-b.down{background:#2a2a2a;border-color:#fff8}
.tod-b.on{background:#c8f031;color:#0b0b0b;border-color:#c8f031}
.tod-b.ready{border-color:#c8f031;box-shadow:0 0 0 0 #c8f03199;animation:todpulse 1.2s infinite}
.tod-b.off{opacity:.45}
@keyframes todpulse{0%{box-shadow:0 0 0 0 #c8f03199}100%{box-shadow:0 0 0 14px #c8f03100}}
.tod-comic{position:absolute;inset:0;z-index:5;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:20px}
.tod-comic img{max-width:100%;max-height:70vh;border:3px solid #fff;border-radius:6px;box-shadow:0 10px 40px #000;animation:todin .45s ease-out}
.tod-comic p{margin:0;color:#b5b5b5;font:600 14px Inter,sans-serif}
.tod-skip{position:absolute;top:calc(14px + env(safe-area-inset-top));right:14px;background:#0008;border:1px solid #fff4;color:#fff;border-radius:999px;padding:8px 14px;font:700 14px Inter,sans-serif;cursor:pointer}
.tod-dots{display:flex;gap:8px}.tod-dots i{width:8px;height:8px;border-radius:50%;background:#fff3}.tod-dots i.on{background:#c8f031}
@keyframes todin{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}
.tod-end{position:absolute;inset:0;z-index:6;background:#000c;display:flex;align-items:center;justify-content:center;padding:20px}
.tod-card{background:#161616;border:1px solid #2a2a2a;border-radius:18px;padding:22px;max-width:360px;width:100%;text-align:center}
.tod-card h2{font:400 34px Anton,Impact,sans-serif;margin:0 0 6px;color:#c8f031}
.tod-card p{margin:0 0 16px;color:#b5b5b5;font-size:15px;line-height:1.5}
.tod-card button{display:block;width:100%;min-height:48px;border-radius:999px;border:0;font:800 15px Inter,sans-serif;margin-top:10px;cursor:pointer}
.tod-card .p{background:#c8f031;color:#0b0b0b}.tod-card .s{background:#2a2a2a;color:#fff}
.tod-load{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:600 15px Inter,sans-serif;color:#b5b5b5;z-index:7;background:#050505}
`;

  const icSneak = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="14" cy="5" r="2"/><path d="M6 20l3-5 3 1 1-5-4-1-3 3M13 11l4 2 2 4M9 15l-3 0"/></svg>';
  const icHide = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.5"/><path d="M4 4l16 16"/></svg>';

  function load(src) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not load ' + src)); i.src = base + src; });
  }

  function reset() {
    st = { x: 140, face: 1, mode: 'idle', sneak: false, hidden: false, t: 0, step: 0, tip: 0, miaGone: false, miaT: 0, done: false, cam: 0, seenSpot: false };
    keys = {}; held = { l: false, r: false };
  }

  async function start(path) {
    if (root) return;
    base = path || base;
    if (!document.getElementById('tod-css')) { const s = document.createElement('style'); s.id = 'tod-css'; s.textContent = css; document.head.appendChild(s); }
    root = document.createElement('div'); root.className = 'tod'; root.setAttribute('role', 'application'); root.setAttribute('aria-label', 'Threads of Deception game');
    root.innerHTML = `<canvas></canvas>
<div class="tod-top"><button class="tod-x" data-k="exit" aria-label="Exit game">\u2715</button><div class="tod-title">LEVEL 1 \u00b7 ALLEY SNEAK</div></div>
<div class="tod-tip" id="tod-tip"></div>
<div class="tod-pad"><div><button class="tod-b dir" data-k="l" aria-label="Move left">\u25c0</button><button class="tod-b dir" data-k="r" aria-label="Move right">\u25b6</button></div>
<div><button class="tod-b" data-k="sneak" aria-label="Sneak">${icSneak}SNEAK</button><button class="tod-b off" data-k="hide" aria-label="Hide">${icHide}HIDE</button></div></div>
<div class="tod-load">Loading\u2026</div>`;
    document.body.appendChild(root);
    document.documentElement.style.overflow = 'hidden';
    cv = root.querySelector('canvas'); cx = cv.getContext('2d');
    bind();
    try {
      const list = await Promise.all(IMGS.map(load));
      IMGS.forEach((n, i) => { img[n.split('.')[0]] = list[i]; });
    } catch (e) { root.querySelector('.tod-load').textContent = 'Could not load the game. Check your connection and try again.'; return; }
    img.e_hide_dark = shade(img.e_hide);
    root.querySelector('.tod-load').remove();
    reset(); resize();
    comic(() => { setTip(); last = performance.now(); raf = requestAnimationFrame(loop); });
  }

  // Darkened copy of a sprite, used while Ethan is in the shadows
  function shade(im) {
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(8,12,28,.62)'; x.fillRect(0, 0, c.width, c.height);
    return c;
  }

  function stop() {
    cancelAnimationFrame(raf); raf = 0;
    window.removeEventListener('resize', resize); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
    if (root) root.remove(); root = null;
    document.documentElement.style.overflow = '';
  }

  function comic(done) {
    const box = document.createElement('div'); box.className = 'tod-comic';
    let i = 0, timer;
    const show = () => {
      if (i > 2) { clearTimeout(timer); box.remove(); done(); return; }
      box.innerHTML = `<button class="tod-skip" data-c="skip">Skip \u203a</button><img src="${img['comic' + (i + 1)].src}" alt="Comic panel ${i + 1} of 3"><div class="tod-dots">${[0, 1, 2].map(j => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div><p>Tap to continue</p>`;
      clearTimeout(timer); timer = setTimeout(() => { i++; show(); }, 4500);
    };
    box.addEventListener('click', e => { if (e.target.dataset.c === 'skip') i = 3; else i++; show(); });
    root.appendChild(box); show();
  }

  function setTip() {
    const el = root && root.querySelector('#tod-tip'); if (!el) return;
    const t = TIPS[st.tip];
    if (!t) { el.style.opacity = 0; return; }
    el.innerHTML = t[1]; el.style.opacity = 1;
  }
  function tipDone(id) { if (TIPS[st.tip] && TIPS[st.tip][0] === id) { st.tip++; setTip(); if (st.tip === TIPS.length - 1) setTimeout(() => { if (st.tip === TIPS.length - 1) { st.tip++; setTip(); } }, 4000); } }

  function bind() {
    window.addEventListener('resize', resize); window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    root.addEventListener('contextmenu', e => e.preventDefault());
    root.querySelectorAll('.tod-b, .tod-x').forEach(b => {
      const k = b.dataset.k;
      const down = e => { e.preventDefault(); b.setPointerCapture && b.setPointerCapture(e.pointerId); press(k, true); b.classList.add('down'); };
      const up = e => { e.preventDefault(); press(k, false); b.classList.remove('down'); };
      b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    });
  }
  function press(k, on) {
    if (!st) { if (k === 'exit' && !on) stop(); return; }
    if (k === 'l' || k === 'r') { held[k] = on; return; }
    if (!on) { if (k === 'exit') stop(); return; }
    if (st.done) return;
    if (k === 'sneak') { if (st.hidden) return; st.sneak = !st.sneak; if (st.sneak) tipDone('sneak'); }
    if (k === 'hide') toggleHide();
  }
  function kd(e) {
    if (!st) return;
    const k = e.key.toLowerCase();
    if (['arrowleft', 'a'].includes(k)) held.l = true;
    else if (['arrowright', 'd'].includes(k)) held.r = true;
    else if (['shift', 's', 'arrowdown'].includes(k) && !e.repeat) press('sneak', true);
    else if ([' ', 'e', 'h'].includes(k) && !e.repeat) press('hide', true);
    else if (k === 'escape') stop();
    else return;
    e.preventDefault();
  }
  function ku(e) {
    const k = e.key.toLowerCase();
    if (['arrowleft', 'a'].includes(k)) held.l = false;
    if (['arrowright', 'd'].includes(k)) held.r = false;
  }

  const spotAt = x => SPOTS.find(([a, b]) => x > a + 10 && x < b - 10);
  function toggleHide() {
    if (st.hidden) { st.hidden = false; return; }
    if (spotAt(st.x)) { st.hidden = true; st.sneak = false; held.l = held.r = false; tipDone('hide'); }
  }

  function resize() {
    if (!root) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = root.clientWidth; H = root.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }

  // Scene placement: portrait leaves room for the buttons under the scene; landscape lets them float over the floor.
  function view() {
    const portrait = H > W;
    const top = 50, bottom = portrait ? H - 130 : H;
    const areaH = bottom - top;
    const s = Math.min(areaH / WH, W / (portrait ? 430 : 560));
    const sceneH = WH * s;
    const oy = portrait ? top + (areaH - sceneH) * 0.45 : top + (areaH - sceneH) / 2;
    return { s, oy, vw: W / s };
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    update(dt); draw(now / 1000);
    raf = requestAnimationFrame(loop);
  }

  function update(dt) {
    if (st.done) return;
    st.t += dt;
    const dir = (held.r ? 1 : 0) - (held.l ? 1 : 0);
    if (dir && st.hidden) st.hidden = false;
    if (dir) {
      st.face = dir; st.x += dir * (st.sneak ? SNEAK : WALK) * dt; st.step += dt * (st.sneak ? 5 : 9);
      st.x = Math.max(60, Math.min(LEVEL_W - 60, st.x));
      st.mode = st.sneak ? 'sneak' : 'walk';
      tipDone('move');
      if (!st.miaGone && st.x > 330) st.miaGone = true;
    } else st.mode = st.hidden ? 'hide' : (st.sneak ? 'sneak' : 'idle');
    if (st.miaGone) st.miaT = Math.min(1, st.miaT + dt * 2);
    const hb = root.querySelector('[data-k="hide"]'), sb = root.querySelector('[data-k="sneak"]');
    const near = !!spotAt(st.x);
    hb.classList.toggle('off', !near && !st.hidden); hb.classList.toggle('ready', near && !st.hidden); hb.classList.toggle('on', st.hidden);
    sb.classList.toggle('on', st.sneak);
    const { vw } = view();
    const target = Math.max(0, Math.min(LEVEL_W - vw, st.x - vw * 0.4));
    st.cam += (target - st.cam) * Math.min(1, dt * 6);
    if (st.x >= FINISH_X) finish();
  }

  function drawSprite(im, x, scale, flip, alpha, bob) {
    const w = im.width / 2 * scale, h = im.height / 2 * scale;
    cx.save(); cx.globalAlpha = alpha == null ? 1 : alpha;
    cx.translate(x, GROUND + (bob || 0));
    if (flip) cx.scale(-1, 1);
    cx.drawImage(im, -w / 2, -h, w, h);
    cx.restore();
  }

  function bubble(x, y, text) {
    cx.save();
    cx.font = '600 15px Inter, system-ui, sans-serif';
    const lines = text.split('\n'), pad = 10, lh = 19;
    const w = Math.max(...lines.map(l => cx.measureText(l).width)) + pad * 2, h = lines.length * lh + pad * 2 - 4;
    const bx = Math.max(st.cam + 8, x - w / 2), by = y - h;
    cx.fillStyle = '#fff'; cx.strokeStyle = '#111'; cx.lineWidth = 2;
    cx.beginPath(); cx.roundRect ? cx.roundRect(bx, by, w, h, 12) : cx.rect(bx, by, w, h); cx.fill(); cx.stroke();
    cx.beginPath(); cx.moveTo(x - 6, by + h - 1); cx.lineTo(x + 2, by + h + 12); cx.lineTo(x + 10, by + h - 1); cx.fill();
    cx.fillStyle = '#111'; cx.textBaseline = 'top';
    lines.forEach((l, i) => cx.fillText(l, bx + pad, by + pad + i * lh));
    cx.restore();
  }

  function draw(time) {
    const { s, oy, vw } = view();
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.fillStyle = '#050505'; cx.fillRect(0, 0, W, H);
    cx.save();
    cx.translate(0, oy); cx.scale(s, s); cx.translate(-st.cam, 0);
    // background tiles (every other one mirrored so the seams match)
    for (let t = 0; t < TILES; t++) {
      const x0 = t * TILE; if (x0 > st.cam + vw || x0 + TILE < st.cam) continue;
      cx.save();
      if (t % 2) { cx.translate(x0 + TILE, 0); cx.scale(-1, 1); cx.drawImage(img.alley, 0, 0, TILE, WH); }
      else cx.drawImage(img.alley, x0, 0, TILE, WH);
      cx.restore();
    }
    // Mia: teaches at the start, waits at the end
    if (st.miaT < 1) drawSprite(img.m_talk, 300, 0.98, true, 1 - st.miaT);
    if (st.miaT < 0.3 && st.tip < 2) bubble(300, GROUND - 178, 'You want in? Follow me.\nStay out of the light.');
    drawSprite(img.m_stand, LEVEL_W - 110, 0.98, true, 1);
    if (st.x > LEVEL_W - 700 && !st.done) bubble(LEVEL_W - 110, GROUND - 178, 'Over here. Quiet.');
    // finish marker glow
    const g = cx.createRadialGradient(FINISH_X + 40, GROUND - 20, 5, FINISH_X + 40, GROUND - 20, 120);
    g.addColorStop(0, 'rgba(200,240,49,.22)'); g.addColorStop(1, 'rgba(200,240,49,0)');
    cx.fillStyle = g; cx.fillRect(FINISH_X - 80, GROUND - 140, 240, 200);
    // Ethan
    const flip = st.face < 0;
    if (st.mode === 'hide') {
      drawSprite(img.e_hide_dark, st.x, 1, flip, 0.9, 0);
    } else if (st.mode === 'walk') drawSprite(img.e_walk, st.x, 1, flip, 1, -Math.abs(Math.sin(st.step)) * 5);
    else if (st.mode === 'sneak') drawSprite(img.e_sneak, st.x, 1, flip, 1, -Math.abs(Math.sin(st.step)) * 2);
    else drawSprite(img.e_stand, st.x, 1, flip, 1, Math.sin(time * 2) * 0.8);
    if (st.hidden) { cx.save(); cx.font = '400 16px Anton, Impact, sans-serif'; cx.textAlign = 'center'; cx.fillStyle = '#c8f031'; cx.fillText('HIDDEN', st.x, GROUND - 120); cx.restore(); }
    cx.restore();
    // edge darkness so the scene sits in the night
    const fade = cx.createLinearGradient(0, oy, 0, oy + WH * s);
    fade.addColorStop(0, 'rgba(5,5,5,.6)'); fade.addColorStop(0.12, 'rgba(5,5,5,0)'); fade.addColorStop(0.85, 'rgba(5,5,5,0)'); fade.addColorStop(1, 'rgba(5,5,5,.9)');
    cx.fillStyle = fade; cx.fillRect(0, oy, W, WH * s);
    // progress bar along the bottom of the scene
    const p = Math.min(1, (st.x - 140) / (FINISH_X - 140));
    const by = oy + WH * s - 10;
    cx.fillStyle = '#ffffff22'; cx.fillRect(20, by, W - 40, 4);
    cx.fillStyle = '#c8f031'; cx.fillRect(20, by, (W - 40) * p, 4);
  }

  function finish() {
    st.done = true; held.l = held.r = false;
    const box = document.createElement('div'); box.className = 'tod-end';
    box.innerHTML = `<div class="tod-card"><h2>PART 1 CLEAR</h2><p>Mia: "Good. Next stretch has a guard. Don't let him see you."</p><p style="font-size:13px">Preview build. The guard, stealth meter and checkpoints come next.</p><button class="p" data-e="again">Play again</button><button class="s" data-e="exit">Exit</button></div>`;
    box.addEventListener('click', e => {
      const a = e.target.dataset.e; if (!a) return;
      box.remove(); if (a === 'exit') stop(); else { reset(); setTip(); }
    });
    root.appendChild(box);
  }

  window.TOD = { start, stop };
})();
