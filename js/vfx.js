'use strict';
/* ===== VFX — เอฟเฟคการต่อสู้ตามธาตุ/ฮีโร่ (วาดบน canvas ทับหน้าจอ ไม่แตะกติกาเกม) =====
   ใช้จาก script.js:
     VFX.attack(ธาตุ, ต้นทาง, เป้า, ใหญ่?)   ยัด Energy / พลิกฝั่ง   ธาตุ: fire | holy | nature | shadow | arcane
     VFX.skill(คีย์, ต้นทาง, เป้า, {allies, foes, foeGod, hand})   สกิลฮีโร่/เทพ/ชาร์จ ฯลฯ
     VFX.summon(el, ธาตุ)                    ฮีโร่ลงสนาม
     VFX.impactIn() / untilImpact()          เวลา (ms) ที่เหลือก่อนเอฟเฟคชนเป้า → ให้เกมรอแล้วค่อยอัปเดตตัวเลข
   ต้นทาง/เป้าคือ DOM element (หรือ null) — จุดกลางของมันถูกจับไว้ตอนเรียก ต่อให้ render ใหม่ทีหลังก็ไม่กระทบ */
const VFX = (() => {
  const cv = document.createElement('canvas');
  cv.id = 'vfx';
  cv.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:950';
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  const resize = () => { dpr = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; };
  addEventListener('resize', resize); resize();

  let on = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  let parts = [], draws = [], queue = [], raf = 0, last = 0, clock = 0, impactAt = 0, endAt = 0;
  const PI2 = Math.PI * 2;
  const R = (a, b) => a + Math.random() * (b - a);
  const nrate = (dt, rate) => Math.floor(rate * dt + Math.random());
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ----- สีตามธาตุ ----- */
  const PAL = {
    fire:   { core: '#fff3c4', mid: '#ff9a2e', edge: '#e8381a' },
    holy:   { core: '#ffffff', mid: '#ffe27a', edge: '#e0a81c' },
    nature: { core: '#efffd8', mid: '#6fe06a', edge: '#1f9b3f' },
    shadow: { core: '#f3dcff', mid: '#a85bff', edge: '#5a1c9a' },
    bolt:   { core: '#ffffff', mid: '#9fd8ff', edge: '#4a7dff' },
    arcane: { core: '#ffffff', mid: '#8fe3ff', edge: '#3b7bd8' },
    smoke:  { core: '#8a8294', mid: '#5a5360', edge: '#3a3540' }
  };
  const pick = p => { const r = Math.random(); return r < .45 ? p.mid : r < .75 ? p.edge : p.core; };
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const sprites = {};
  function spr(c) {
    if (sprites[c]) return sprites[c];
    const k = document.createElement('canvas'); k.width = k.height = 64;
    const g = k.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, rgba('#ffffff', 1)); gr.addColorStop(.28, rgba(c, .95)); gr.addColorStop(1, rgba(c, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return (sprites[c] = k);
  }

  /* ----- ตัวช่วยจัดเวลา/อนุภาค ----- */
  const tw = (delay, dur, fn) => { queue.push({ t0: clock + delay, dur, fn }); kick(); }; // ต้อง kick ด้วย ไม่งั้นเอฟเฟคที่เริ่มจากไทม์ไลน์ล้วนๆ (ชาร์จ/กระสุน) ไม่เริ่มวาด
  const at = (delay, fn) => tw(delay, 0, fn);
  const P = o => { parts.push(Object.assign({ x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 0, life: .5, age: 0, s0: 10, s1: 0, a: 1, c: '#fff', k: 'dot', rot: 0, vr: 0, t: '', l: 30, comp: 'lighter' }, o)); kick(); };
  const D_ = o => { draws.push(Object.assign({ z: 1, age: 0 }, o)); kick(); };
  const mark = (i, e) => { const n = performance.now(); impactAt = Math.max(impactAt, n + i); endAt = Math.max(endAt, n + e); };
  const pt = el => {
    if (!el) return null;
    if (typeof el.x === 'number') return el;
    if (!el.getBoundingClientRect) return null;
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  };

  function burst(x, y, pal, n, o = {}) {
    const sp = o.sp || [80, 300], s = o.s || [4, 11], lf = o.life || [.3, .8];
    for (let i = 0; i < n; i++) {
      const a = R(0, PI2), v = R(sp[0], sp[1]);
      P({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: o.g || 0, drag: o.drag == null ? 2.2 : o.drag, life: R(lf[0], lf[1]), s0: R(s[0], s[1]), s1: 0, c: pick(pal) });
    }
  }
  const ring = (x, y, r0, r1, c, life = .45, w = 5, a = 1) => P({ k: 'ring', x, y, s0: r0, s1: r1, l: w, c, life, a });
  const flash = (c, a, life) => D_({ z: 2, comp: 'source-over', life, draw(g, p) { g.globalAlpha = a * (1 - p); g.fillStyle = c; g.fillRect(0, 0, W, H); } });
  const dim = (a, life) => D_({ z: 0, comp: 'source-over', life, draw(g, p) { const f = p < .2 ? p / .2 : p > .75 ? (1 - p) / .25 : 1; g.globalAlpha = a * f; g.fillStyle = '#04030f'; g.fillRect(0, 0, W, H); } });
  function shake(px) {
    if (!on) return;
    const el = document.getElementById('arena') || document.body;
    if (!el.animate) return;
    const f = [];
    for (let i = 0; i < 7; i++) { const d = 1 - i / 7; f.push({ transform: `translate(${R(-px, px) * d}px,${R(-px, px) * d}px)` }); }
    f.push({ transform: 'none' });
    el.animate(f, { duration: 320, easing: 'linear' });
  }

  function jag(x0, y0, x1, y1, n, amp) {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, out = [[x0, y0]];
    for (let i = 1; i < n; i++) { const t = i / n, o = R(-1, 1) * L * amp * Math.sin(Math.PI * t) * 1.4; out.push([x0 + dx * t + nx * o, y0 + dy * t + ny * o]); }
    out.push([x1, y1]); return out;
  }
  function bolt(x0, y0, x1, y1, pal, o = {}) {
    const w = o.w || 3, life = o.life || .35, pts = jag(x0, y0, x1, y1, o.n || 14, o.amp == null ? .06 : o.amp), paths = [pts];
    if (o.branch !== false) for (let i = 3; i < pts.length - 2; i += 3) if (Math.random() < .65) {
      const ang = Math.atan2(y1 - y0, x1 - x0) + R(-.9, .9), len = R(40, 110);
      paths.push(jag(pts[i][0], pts[i][1], pts[i][0] + Math.cos(ang) * len, pts[i][1] + Math.sin(ang) * len, 5, .2));
    }
    D_({ z: 1, life, draw(g, p) {
      const a = (p < .2 ? 1 : 1 - (p - .2) / .8) * (Math.random() < .25 ? .55 : 1);
      g.lineJoin = g.lineCap = 'round'; g.shadowColor = pal.mid; g.shadowBlur = 16;
      [[w * 3.2, pal.edge, .45], [w * 1.6, pal.mid, .8], [w * .6, pal.core, 1]].forEach(([lw, c, al], pi) => paths.forEach((pa, bi) => {
        g.globalAlpha = a * al; g.strokeStyle = c; g.lineWidth = bi ? lw * .55 : lw;
        g.beginPath(); pa.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.stroke();
      }));
      g.shadowBlur = 0;
    } });
  }
  function circle(x, y, r, pal, life) { // วงเวทย์หมุน (ร่ายเวทย์)
    D_({ z: .5, life, draw(g, p, age) {
      const fi = Math.min(1, age / .18), fo = Math.min(1, (life - age) / .2), a = Math.max(0, Math.min(fi, fo)), rr = r * (.55 + .45 * fi);
      g.save(); g.translate(x, y); g.globalAlpha = a; g.strokeStyle = pal.mid; g.shadowColor = pal.mid; g.shadowBlur = 14;
      g.lineWidth = 2.5; g.beginPath(); g.arc(0, 0, rr, 0, PI2); g.stroke();
      g.lineWidth = 1.4; g.beginPath(); g.arc(0, 0, rr * .8, 0, PI2); g.stroke();
      g.rotate(age * 1.7); g.strokeStyle = pal.core;
      for (let t = 0; t < 2; t++) { g.beginPath(); for (let i = 0; i < 3; i++) { const an = t * Math.PI / 3 + i * PI2 / 3 - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](Math.cos(an) * rr * .8, Math.sin(an) * rr * .8); } g.closePath(); g.stroke(); }
      g.rotate(-age * 3.2); g.lineWidth = 2;
      for (let i = 0; i < 12; i++) { const an = i * PI2 / 12; g.beginPath(); g.moveTo(Math.cos(an) * rr * .9, Math.sin(an) * rr * .9); g.lineTo(Math.cos(an) * rr * 1.06, Math.sin(an) * rr * 1.06); g.stroke(); }
      g.restore();
    } });
  }
  function slashArc(x, y, ang, len, pal, w = 14, life = .24, curve = .32) { // เส้นฟัน
    const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
    const A = [x - dx * len / 2, y - dy * len / 2], B = [x + dx * len / 2, y + dy * len / 2], C = [x + nx * len * curve, y + ny * len * curve];
    const at_ = t => { const u = 1 - t; return [u * u * A[0] + 2 * u * t * C[0] + t * t * B[0], u * u * A[1] + 2 * u * t * C[1] + t * t * B[1]]; };
    D_({ z: 1, life, draw(g, p) {
      const head = Math.min(1, p / .5), tail = Math.max(0, (p - .25) / .75), N = 16;
      g.lineCap = 'round'; g.shadowColor = pal.mid; g.shadowBlur = 12;
      [[w * 1.9, pal.mid, .55], [w * .75, pal.core, 1]].forEach(([lw, c, al]) => {
        for (let i = 0; i < N; i++) {
          const t0 = tail + (head - tail) * i / N, t1 = tail + (head - tail) * (i + 1) / N, a0 = at_(t0), a1 = at_(t1);
          g.lineWidth = Math.max(.5, lw * ((i + 1) / N) * (1 - p * .4)); g.globalAlpha = al * (1 - Math.max(0, (p - .6) / .4)); g.strokeStyle = c;
          g.beginPath(); g.moveTo(a0[0], a0[1]); g.lineTo(a1[0], a1[1]); g.stroke();
        }
      });
      g.shadowBlur = 0;
    } });
  }
  function pillarFx(x, y, pal, life, wd = 42) { // เสาแสงจากฟ้า
    D_({ z: 1, life, draw(g, p) {
      const a = p < .18 ? p / .18 : 1 - (p - .18) / .82, w = wd * (1 - p * .55) * (p < .18 ? .5 + p / .36 : 1);
      const gr = g.createLinearGradient(0, 0, 0, y);
      gr.addColorStop(0, rgba(pal.mid, 0)); gr.addColorStop(.65, rgba(pal.mid, .5 * a)); gr.addColorStop(1, rgba(pal.core, .95 * a));
      g.fillStyle = gr; g.fillRect(x - w, 0, w * 2, y);
      g.fillStyle = rgba('#ffffff', .55 * a); g.fillRect(x - w * .35, 0, w * .7, y);
      const bg = g.createRadialGradient(x, y, 0, x, y, w * 2.4); bg.addColorStop(0, rgba(pal.core, .9 * a)); bg.addColorStop(1, rgba(pal.mid, 0));
      g.fillStyle = bg; g.fillRect(x - w * 2.4, y - w * 2.4, w * 4.8, w * 4.8);
    } });
  }
  function rays(x, y, pal, n, life, len) {
    const base = R(0, PI2);
    D_({ z: 1, life, draw(g, p) {
      g.lineCap = 'round'; g.strokeStyle = pal.core; g.shadowColor = pal.mid; g.shadowBlur = 10;
      for (let i = 0; i < n; i++) {
        const an = base + i * PI2 / n, r0 = len * .15 + len * .7 * p, r1 = r0 + len * .3 * (1 - p);
        g.globalAlpha = 1 - p; g.lineWidth = 3 * (1 - p) + .5;
        g.beginPath(); g.moveTo(x + Math.cos(an) * r0, y + Math.sin(an) * r0); g.lineTo(x + Math.cos(an) * r1, y + Math.sin(an) * r1); g.stroke();
      }
      g.shadowBlur = 0;
    } });
  }
  const glyphs = (x, y, list, n, o = {}) => { for (let i = 0; i < n; i++) { const a = R(0, PI2), v = R(o.sp ? o.sp[0] : 80, o.sp ? o.sp[1] : 240); P({ k: 'glyph', comp: 'source-over', t: list[Math.floor(Math.random() * list.length)], x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + (o.up || 0), g: o.g || 0, drag: 1.8, life: R(.6, 1.1), s0: R(o.s ? o.s[0] : 14, o.s ? o.s[1] : 24), s1: 4, rot: R(0, PI2), vr: R(-6, 6) }); } };

  function gather(S, pal, ms, r = 70, rate = 60) { // อนุภาคไหลเข้าหาตัวร่าย
    tw(0, ms, (p, dt) => {
      for (let i = nrate(dt, rate); i > 0; i--) {
        const a = R(0, PI2), d = R(r * .6, r), life = R(.18, .32);
        P({ x: S.x + Math.cos(a) * d, y: S.y + Math.sin(a) * d, vx: -Math.cos(a) * d / life, vy: -Math.sin(a) * d / life, life, s0: R(5, 9), s1: 1, c: pick(pal) });
      }
      P({ x: S.x, y: S.y, life: .06, s0: 8 + p * 28, s1: 8 + p * 28, c: pal.core, a: .9 });
    });
  }
  function proj(S, Dp, delay, dur, o, trail) { // กระสุนวิ่งจาก S → D
    const nx = -(Dp.y - S.y), ny = Dp.x - S.x, nl = Math.hypot(nx, ny) || 1;
    tw(delay, dur, (p, dt) => {
      const e = p * .6 + p * p * .4, wob = o.wob ? Math.sin(p * 18) * o.wob * (1 - p) : 0;
      const x = lerp(S.x, Dp.x, e) + nx / nl * wob, y = lerp(S.y, Dp.y, e) - Math.sin(Math.PI * e) * (o.arc || 0) + ny / nl * wob;
      trail(x, y, p, dt, Math.atan2(Dp.y - S.y, Dp.x - S.x));
    });
  }
  function boom(Dp, pal, k = 1, o = {}) { // ระเบิดตรงเป้า
    flash(pal.core, .26 * Math.min(k, 1.5), .22);
    ring(Dp.x, Dp.y, 8, 90 * k, pal.mid, .45, 7);
    ring(Dp.x, Dp.y, 4, 55 * k, pal.core, .3, 4);
    if (k > 1) at(140, () => ring(Dp.x, Dp.y, 20, 150 * k, pal.edge, .55, 6));
    burst(Dp.x, Dp.y, pal, Math.round(30 * k), { sp: [120, 420], g: o.g == null ? 480 : o.g, life: [.4, 1] });
    for (let i = 0, n = Math.round((o.plume == null ? 14 : o.plume) * k); i < n; i++) P({ x: Dp.x + R(-20, 20), y: Dp.y + R(-5, 15), vx: R(-35, 35), vy: R(-270, -90), life: R(.5, .95), s0: R(18, 34), s1: 3, c: pick(pal), a: .9 });
    P({ x: Dp.x, y: Dp.y, life: .35, s0: 80 * k, s1: 10, c: pal.core });
    shake(o.shake == null ? 8 * k : o.shake);
  }

  /* ----- เอฟเฟคโจมตีตามธาตุ ----- */
  const A = {};
  A.fire = (S, Dp, k) => { // ลูกไฟ: ชาร์จที่ตัว → พุ่งโค้ง พร้อมเศษไฟ/ควัน → ระเบิดไฟ
    gather(S, PAL.fire, 300, 62);
    proj(S, Dp, 300, 420, { arc: 70 }, (x, y, p, dt) => {
      for (let i = nrate(dt, 100); i > 0; i--) P({ x: x + R(-5, 5), y: y + R(-5, 5), vx: R(-35, 35), vy: R(-70, -10), life: R(.25, .5), s0: R(10, 19), s1: 0, c: pick(PAL.fire) });
      if (Math.random() < .5) P({ x, y, vy: -40, life: .7, s0: 8, s1: 24, c: '#2a1f1a', comp: 'source-over', a: .45 });
      P({ x, y, life: .06, s0: 24, s1: 20, c: PAL.fire.core });
    });
    at(720, () => boom(Dp, PAL.fire, k));
    mark(720, 1800);
  };
  A.holy = (S, Dp, k) => { // หอกแสงทอง: ชาร์จ → พุ่งตรงเป็นดาวหาง → ระเบิดแสง+รัศมี
    gather(S, PAL.holy, 260, 62);
    proj(S, Dp, 260, 280, { arc: -25 }, (x, y, p, dt, ang) => {
      for (let i = nrate(dt, 70); i > 0; i--) P({ x: x + R(-4, 4), y: y + R(-4, 4), vx: R(-20, 20), vy: R(-20, 20), life: R(.25, .5), s0: R(7, 14), s1: 0, c: pick(PAL.holy) });
      P({ k: 'streak', x, y, vx: Math.cos(ang) * 500, vy: Math.sin(ang) * 500, l: 70, s0: 8, life: .14, c: PAL.holy.core });
      if (Math.random() < .25) glyphs(x, y, ['✦', '✧'], 1, { sp: [10, 60], s: [12, 18] });
      P({ x, y, life: .06, s0: 28, s1: 24, c: '#ffffff' });
    });
    at(540, () => { boom(Dp, PAL.holy, k, { plume: 8 }); rays(Dp.x, Dp.y, PAL.holy, 12, .5, 120 * k); glyphs(Dp.x, Dp.y, ['✦', '✧', '★'], 10, { sp: [80, 260], s: [14, 26] }); });
    mark(540, 1600);
  };
  A.nature = (S, Dp, k) => { // หนามเถาวัลย์+ใบไม้หมุนวน
    gather(S, PAL.nature, 260, 62);
    proj(S, Dp, 260, 420, { wob: 26, arc: 30 }, (x, y, p, dt) => {
      for (let i = nrate(dt, 70); i > 0; i--) P({ x: x + R(-4, 4), y: y + R(-4, 4), vx: R(-30, 30), vy: R(-30, 30), life: R(.25, .5), s0: R(6, 12), s1: 0, c: pick(PAL.nature) });
      if (Math.random() < .35) glyphs(x, y, ['🍃', '🌿', '🍀'], 1, { sp: [10, 60], s: [14, 20] });
      P({ x, y, life: .06, s0: 22, s1: 18, c: PAL.nature.core });
    });
    at(680, () => {
      boom(Dp, PAL.nature, k, { plume: 6, g: 250 });
      glyphs(Dp.x, Dp.y, ['🍃', '🌿', '🍀'], 12, { sp: [100, 300], s: [16, 26] });
      for (let i = 0; i < 14; i++) { const a = i * PI2 / 14 + R(-.1, .1); P({ k: 'streak', x: Dp.x + Math.cos(a) * 24, y: Dp.y + Math.sin(a) * 24, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, l: 36, s0: 6, life: .3, c: PAL.nature.mid }); }
    });
    mark(680, 1700);
  };
  A.shadow = (S, Dp, k) => { // ลูกพลังมืด: ควันดำ → ดูดเข้าหาเป้า แล้วระเบิดออก
    dim(.22, .9);
    gather(S, PAL.shadow, 280, 62);
    proj(S, Dp, 280, 450, { wob: 18, arc: -30 }, (x, y, p, dt) => {
      for (let i = nrate(dt, 70); i > 0; i--) P({ x: x + R(-5, 5), y: y + R(-5, 5), vx: R(-40, 40), vy: R(-40, 40), life: R(.3, .55), s0: R(8, 15), s1: 0, c: pick(PAL.shadow) });
      if (Math.random() < .6) P({ x, y, life: .55, s0: 8, s1: 26, c: '#0a0412', comp: 'source-over', a: .6 });
      P({ x, y, life: .06, s0: 24, s1: 20, c: PAL.shadow.core });
    });
    at(730, () => { // ดูดเข้า
      for (let i = 0; i < 26 * k; i++) { const a = R(0, PI2), d = R(70, 120), life = .26; P({ x: Dp.x + Math.cos(a) * d, y: Dp.y + Math.sin(a) * d, vx: -Math.cos(a) * d / life, vy: -Math.sin(a) * d / life, life, s0: R(5, 10), s1: 1, c: pick(PAL.shadow) }); }
    });
    at(1000, () => { boom(Dp, PAL.shadow, k, { plume: 6, g: -60 }); glyphs(Dp.x, Dp.y, ['💀'], 1, { sp: [0, 1], s: [44, 52], up: -90 }); });
    mark(1000, 2100);
  };
  A.arcane = (S, Dp, k) => { // ไม่มีเทพ: ลูกพลังงานฟ้า
    gather(S, PAL.arcane, 220, 55);
    proj(S, Dp, 220, 320, { arc: 25 }, (x, y, p, dt) => {
      for (let i = nrate(dt, 70); i > 0; i--) P({ x: x + R(-4, 4), y: y + R(-4, 4), vx: R(-25, 25), vy: R(-25, 25), life: R(.25, .45), s0: R(6, 12), s1: 0, c: pick(PAL.arcane) });
      P({ x, y, life: .06, s0: 22, s1: 18, c: '#ffffff' });
    });
    at(540, () => boom(Dp, PAL.arcane, k, { plume: 8 }));
    mark(540, 1500);
  };

  /* ----- เอฟเฟคสกิลฮีโร่ ----- */
  const E = {};
  E.lightning = (S, Ds) => { // ร่ายเวทย์ ~0.8 วิ (วงเวทย์+ฟ้าแลบรอบตัว+ฟ้ามืด) แล้วฟ้าผ่าลงตัวศัตรูทุกตัว
    const c = S || { x: W / 2, y: H * .8 };
    circle(c.x, c.y, 66, PAL.bolt, .95);
    dim(.4, 1.25);
    gather(c, PAL.bolt, 760, 90, 80);
    tw(0, 760, (p, dt) => {
      if (Math.random() < dt * 14) { const a1 = R(0, PI2), a2 = a1 + R(1, 2.6); bolt(c.x + Math.cos(a1) * 66, c.y + Math.sin(a1) * 66, c.x + Math.cos(a2) * 66, c.y + Math.sin(a2) * 66, PAL.bolt, { w: 2, life: .16, branch: false, amp: .12, n: 6 }); }
      if (p > .6 && Math.random() < dt * 8) bolt(c.x, c.y, c.x + R(-40, 40), c.y - R(70, 130), PAL.bolt, { w: 2, life: .2, branch: false, amp: .1, n: 6 });
    });
    Ds.forEach((Dp, i) => {
      const x = Dp.x;
      at(800 + i * 130, () => {
        bolt(x + R(-45, 45), -30, Dp.x, Dp.y, PAL.bolt, { w: 5, life: .42 });
        flash('#dfefff', .55, .24);
        ring(Dp.x, Dp.y, 8, 100, PAL.bolt.mid, .4, 6);
        P({ x: Dp.x, y: Dp.y, life: .4, s0: 85, s1: 8, c: '#cfe8ff' });
        burst(Dp.x, Dp.y, PAL.bolt, 28, { sp: [150, 520], g: 300 });
        shake(11);
      });
      at(900 + i * 130, () => { bolt(Dp.x + R(-8, 8), -30, Dp.x, Dp.y, PAL.bolt, { w: 3, life: .3 }); for (let j = 0; j < 3; j++) { const a = R(0, PI2); bolt(Dp.x, Dp.y, Dp.x + Math.cos(a) * 52, Dp.y + Math.sin(a) * 52, PAL.bolt, { w: 2, life: .22, branch: false, amp: .2, n: 5 }); } });
    });
    mark(800, 1700 + Ds.length * 130);
  };
  E.slash = (S, Ds, pal, o = {}) => { // ฟันดาบ/กริช: พุ่งเข้าหา → ฟันไขว้หลายครั้ง + ประกายแสง
    const n = o.n || 3;
    Ds.forEach(Dp => {
      if (S) { const dx = Dp.x - S.x, dy = Dp.y - S.y; for (let i = 0; i < 9; i++) P({ k: 'streak', x: lerp(S.x, Dp.x, i / 9), y: lerp(S.y, Dp.y, i / 9), vx: dx * 4, vy: dy * 4, l: 70, s0: 5, life: .2, c: pal.core, a: .8 }); }
      const angs = o.dagger ? [-1.0, .7, -.2] : [-.8, .8, -Math.PI / 2 + .1];
      for (let i = 0; i < n; i++) at(160 + i * 105, () => {
        const a = angs[i % 3] + R(-.12, .12), big = i === n - 1 && n > 2;
        slashArc(Dp.x, Dp.y, a, o.dagger ? 110 : (big ? 210 : 170), pal, o.dagger ? 9 : (big ? 20 : 14), .24, o.dagger ? .1 : .3);
        burst(Dp.x, Dp.y, pal, big ? 22 : 12, { sp: [120, 380], s: [3, 7], life: [.2, .5] });
        for (let j = 0; j < 6; j++) { const sa = a + Math.PI / 2 + R(-.5, .5) + (Math.random() < .5 ? Math.PI : 0); P({ k: 'streak', x: Dp.x, y: Dp.y, vx: Math.cos(sa) * R(250, 520), vy: Math.sin(sa) * R(250, 520), l: 26, s0: 3, life: .22, c: pal.core }); }
        shake(big ? 8 : 4);
      });
      at(160 + n * 105, () => { ring(Dp.x, Dp.y, 6, 70, pal.mid, .3, 4); flash(pal.core, .15, .16); });
    });
    mark(160, 900 + n * 105);
  };
  E.breath = (S, Dp) => { // มังกรพ่นไฟ: คำรามชาร์จ → ลำไฟพุ่ง → ไฟลุกท่วมเป้า
    gather(S, PAL.fire, 260, 70, 90);
    const dx = Dp.x - S.x, dy = Dp.y - S.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    tw(260, 650, (p, dt) => {
      for (let i = nrate(dt, 240); i > 0; i--) {
        const sp = R(750, 1050), sd = R(-110, 110);
        P({ x: S.x + ux * R(0, 22), y: S.y + uy * R(0, 22), vx: ux * sp - uy * sd, vy: uy * sp + ux * sd, life: R(.34, .55), s0: R(8, 14), s1: R(28, 42), c: pick(PAL.fire), a: .75 });
      }
      if (Math.random() < dt * 30) P({ k: 'streak', x: S.x, y: S.y, vx: ux * 1100, vy: uy * 1100, l: 60, s0: 4, life: .3, c: PAL.fire.core });
    });
    at(640, () => boom(Dp, PAL.fire, 1.1, { plume: 6 }));
    tw(640, 700, (p, dt) => {
      for (let i = nrate(dt, 70); i > 0; i--) P({ x: Dp.x + R(-34, 34), y: Dp.y + R(-10, 30), vx: R(-30, 30), vy: R(-220, -80), life: R(.4, .8), s0: R(16, 30), s1: 2, c: pick(PAL.fire), a: .85 });
    });
    mark(640, 1900);
  };
  E.arrow = (S, Dp) => { // ธนูเพลิง
    gather(S, PAL.fire, 170, 42, 50);
    proj(S, Dp, 170, 280, { arc: 22 }, (x, y, p, dt, ang) => {
      P({ k: 'streak', x, y, vx: Math.cos(ang) * 300, vy: Math.sin(ang) * 300, l: 54, s0: 5, life: .16, c: PAL.fire.core });
      for (let i = nrate(dt, 60); i > 0; i--) P({ x: x + R(-3, 3), y: y + R(-3, 3), vy: R(-40, -5), life: R(.2, .4), s0: R(7, 13), s1: 0, c: pick(PAL.fire) });
      P({ x, y, life: .06, s0: 14, s1: 12, c: '#fff3c4' });
    });
    at(450, () => boom(Dp, PAL.fire, .6, { plume: 8 }));
    mark(450, 1300);
  };
  E.drain = (S, Dp) => { // โจรดูดวิญญาณ: วิญญาณม่วงไหลจากเป้ากลับมาหาตัวเรา + ประกายทองตอนถึง
    ring(Dp.x, Dp.y, 80, 8, PAL.shadow.mid, .35, 5);
    dim(.2, .8);
    P({ x: Dp.x, y: Dp.y, life: .4, s0: 60, s1: 6, c: PAL.shadow.mid });
    for (let i = 0; i < 8; i++) {
      const cx = (Dp.x + (S ? S.x : Dp.x)) / 2 + R(-110, 110), cy = (Dp.y + (S ? S.y : Dp.y - 200)) / 2 + R(-110, 110), T = S || { x: Dp.x, y: Dp.y - 220 }, dur = 560;
      let done = false;
      tw(60 + i * 70, dur, (p, dt) => {
        const e = p * p * (3 - 2 * p), u = 1 - e, x = u * u * Dp.x + 2 * u * e * cx + e * e * T.x, y = u * u * Dp.y + 2 * u * e * cy + e * e * T.y;
        P({ x, y, life: .3, s0: 9, s1: 0, c: p > .75 ? PAL.holy.mid : PAL.shadow.mid });
        P({ x: x + R(-4, 4), y: y + R(-4, 4), life: .22, s0: 5, s1: 0, c: PAL.shadow.core });
        if (p >= 1 && !done) { done = true; burst(T.x, T.y, PAL.holy, 8, { sp: [60, 200], s: [3, 7] }); ring(T.x, T.y, 5, 40, PAL.holy.mid, .3, 3); }
      });
    }
    mark(100, 1300);
  };
  E.bloom = (Dp, pal, o = {}) => { // วงฟื้นฟู: ประกายลอยขึ้น + ใบไม้ + วงแหวน (+โล่)
    ring(Dp.x, Dp.y, 8, 80, pal.mid, .55, 5);
    at(150, () => ring(Dp.x, Dp.y, 8, 105, pal.core, .6, 3));
    P({ x: Dp.x, y: Dp.y, life: .6, s0: 55, s1: 10, c: pal.mid, a: .8 });
    if (o.leaves) glyphs(Dp.x, Dp.y, ['🍃', '🌿'], 8, { sp: [30, 110], s: [14, 22], up: -60 });
    tw(0, 700, (p, dt) => { for (let i = nrate(dt, 50); i > 0; i--) P({ x: Dp.x + R(-(Dp.w || 80) / 2, (Dp.w || 80) / 2), y: Dp.y + R(0, (Dp.h || 90) / 2), vx: R(-20, 20), vy: R(-130, -50), life: R(.5, .9), s0: R(4, 9), s1: 1, c: pick(pal) }); });
    if (o.shield) { glyphs(Dp.x, Dp.y, ['🛡️'], 1, { sp: [0, 1], s: [64, 72] }); ring(Dp.x, Dp.y, 20, 85, '#7fd0ff', .6, 6); }
  };
  E.heal = (S, Dp, o) => { // ส่งลูกพลังจากผู้ใช้ไปหาเป้า แล้วบานเป็นวงฟื้นฟู
    let d = 0;
    if (S) { d = 330; gather(S, PAL.nature, 120, 36, 40); proj(S, Dp, 60, 270, { arc: 55 }, (x, y, p, dt) => { for (let i = nrate(dt, 60); i > 0; i--) P({ x: x + R(-3, 3), y: y + R(-3, 3), life: R(.25, .45), s0: R(6, 11), s1: 0, c: pick(PAL.nature) }); P({ x, y, life: .06, s0: 16, s1: 14, c: PAL.nature.core }); }); }
    at(d, () => E.bloom(Dp, PAL.nature, { leaves: true, shield: o && o.shield }));
    mark(d, d + 1100);
  };
  E.song = (S, Ds) => { // นักกวี: โน้ตดนตรีทองลอยขึ้น + คลื่นเสียง → ประกายทองที่เพื่อน
    const c = S || { x: W / 2, y: H * .7 };
    for (let i = 0; i < 3; i++) at(i * 140, () => ring(c.x, c.y, 10, 130 + i * 25, PAL.holy.mid, .6, 4));
    glyphs(c.x, c.y, ['♪', '♫', '♬'], 14, { sp: [40, 160], s: [20, 32], up: -110 });
    P({ x: c.x, y: c.y, life: .5, s0: 60, s1: 10, c: PAL.holy.mid });
    Ds.forEach(Dp => at(350, () => E.bloom(Dp, PAL.holy, {})));
    mark(350, 1500);
  };
  E.orb = (S, Dp, pal, fin) => { // ลูกพลังบินจาก S ไป D (ใช้กับสกิลจั่วการ์ด/ชาร์จ/เสกการ์ด)
    gather(S, pal, 100, 34, 40);
    proj(S, Dp, 80, 420, { arc: 70 }, (x, y, p, dt) => { for (let i = nrate(dt, 80); i > 0; i--) P({ x: x + R(-3, 3), y: y + R(-3, 3), life: R(.25, .5), s0: R(6, 12), s1: 0, c: pick(pal) }); P({ x, y, life: .06, s0: 17, s1: 15, c: pal.core }); });
    at(500, () => { ring(Dp.x, Dp.y, 6, 60, pal.mid, .4, 4); burst(Dp.x, Dp.y, pal, 14, { sp: [60, 240], s: [3, 8] }); if (fin) fin(); });
    mark(500, 1200);
  };
  const EN = { core: '#ffffff', mid: '#ffd95a', edge: '#35c8ff' }; // สีพลัง Energy: ทอง-ฟ้า
  E.charge = (S, Dp) => { // ชาร์จ Energy: ลูกพลังบินจากแถบ Energy → เกลียวพลังพุ่งขึ้นรอบการ์ด + ⚡
    const from = S || { x: Dp.x, y: Dp.y + 200 };
    gather(from, EN, 100, 34, 40);
    proj(from, Dp, 80, 380, { arc: 60 }, (x, y, p, dt) => { for (let i = nrate(dt, 80); i > 0; i--) P({ x: x + R(-3, 3), y: y + R(-3, 3), life: R(.25, .5), s0: R(6, 12), s1: 0, c: pick(EN) }); P({ x, y, life: .06, s0: 17, s1: 15, c: EN.core }); });
    at(460, () => {
      ring(Dp.x, Dp.y, 10, 90, EN.mid, .55, 5);
      at(130, () => ring(Dp.x, Dp.y, 10, 115, EN.edge, .6, 3));
      P({ x: Dp.x, y: Dp.y, life: .6, s0: 60, s1: 10, c: EN.mid, a: .85 });
      glyphs(Dp.x, Dp.y, ['⚡'], 1, { sp: [0, 1], s: [46, 54], up: -70 });
      tw(0, 700, (p, dt) => { for (let i = nrate(dt, 70); i > 0; i--) { const a = p * 16 + R(0, PI2); P({ x: Dp.x + Math.cos(a) * 38, y: Dp.y + 40 - p * 80 + R(-6, 6), vx: 0, vy: -50, life: R(.3, .5), s0: R(4, 8), s1: 0, c: pick(EN) }); } });
    });
    mark(460, 1300);
  };
  E.gain = (S, Dp, perfect) => { // ทิ้งการ์ดรับ Energy: ลูกพลังบินเข้าแถบ Energy (ตรงตำแหน่งพอดี = ทอง+ประกายดาว)
    const pal = perfect ? PAL.holy : EN;
    proj(S, Dp, 0, 380, { arc: 45 }, (x, y, p, dt) => { for (let i = nrate(dt, 70); i > 0; i--) P({ x: x + R(-3, 3), y: y + R(-3, 3), life: R(.2, .4), s0: R(5, 10), s1: 0, c: pick(pal) }); P({ x, y, life: .06, s0: perfect ? 20 : 14, s1: 12, c: pal.core }); });
    at(380, () => {
      ring(Dp.x, Dp.y, 6, perfect ? 70 : 46, pal.mid, .4, 4);
      burst(Dp.x, Dp.y, pal, perfect ? 22 : 10, { sp: [60, 240], s: [3, 8] });
      if (perfect) glyphs(Dp.x, Dp.y, ['✦', '✧'], 6, { sp: [60, 200], s: [14, 22] });
    });
  };
  E.burn = (S, Dp) => { // เผาการ์ด: เปลวไฟลุกที่ใบ แล้วประกายไฟลอยเข้าแถบ Energy
    tw(0, 350, (p, dt) => { for (let i = nrate(dt, 60); i > 0; i--) P({ x: S.x + R(-24, 24), y: S.y + R(-10, 30), vx: R(-20, 20), vy: R(-200, -80), life: R(.35, .7), s0: R(12, 22), s1: 2, c: pick(PAL.fire) }); });
    burst(S.x, S.y, PAL.fire, 12, { sp: [60, 220], g: 300 });
    proj(S, Dp, 120, 420, { arc: 50 }, (x, y, p, dt) => { for (let i = nrate(dt, 50); i > 0; i--) P({ x, y, life: R(.2, .4), s0: R(4, 9), s1: 0, c: pick(PAL.fire) }); });
    at(540, () => { ring(Dp.x, Dp.y, 6, 40, PAL.fire.mid, .35, 3); burst(Dp.x, Dp.y, PAL.fire, 8, { sp: [50, 180], s: [3, 6] }); });
  };
  E.inf = (Dp, side, n) => { // Influence เปลี่ยน: ประกายพุ่งที่รอยต่อแถบพลัง (ฝั่งเราทอง/ฝั่งศัตรูแดง)
    const pal = side === 'p' ? PAL.holy : PAL.fire;
    at(380, () => {
      ring(Dp.x, Dp.y, 6, 44, pal.mid, .45, 4);
      burst(Dp.x, Dp.y, pal, 8 + 4 * Math.min(n || 1, 4), { sp: [80, 300], s: [3, 8], g: 120 });
      P({ x: Dp.x, y: Dp.y, life: .4, s0: 34, s1: 6, c: pal.core });
      glyphs(Dp.x, Dp.y - 14, ['+' + (n || 1)], 1, { sp: [0, 1], s: [20, 24], up: -60 });
    });
  };
  E.pillar = (Dp, pal, o = {}) => { // เสาแสงจากฟ้า (พาลาดิน/ตื่นรู้)
    flash(pal.core, .2, .3);
    pillarFx(Dp.x, Dp.y, pal, o.life || .9, o.w || 42);
    ring(Dp.x, Dp.y, 10, 100, pal.mid, .6, 6);
    at(200, () => ring(Dp.x, Dp.y, 10, 130, pal.core, .6, 4));
    tw(0, 800, (p, dt) => { for (let i = nrate(dt, 60); i > 0; i--) P({ x: Dp.x + R(-34, 34), y: Dp.y + R(-10, 30), vy: R(-200, -70), vx: R(-16, 16), life: R(.5, .9), s0: R(4, 9), s1: 1, c: pick(pal) }); });
    shake(5);
    mark(250, 1400);
  };
  E.illusion = (Dp) => { // จอมมายา: หน้ากากลอย + วงควันม่วงหมุนวน
    const pal = { core: '#ffe6ff', mid: '#e070ff', edge: '#7a2aa8' };
    ring(Dp.x, Dp.y, 100, 10, pal.mid, .5, 5);
    at(200, () => ring(Dp.x, Dp.y, 10, 120, pal.mid, .6, 5));
    glyphs(Dp.x, Dp.y, ['🎭'], 1, { sp: [0, 1], s: [70, 84], up: -50 });
    tw(0, 800, (p, dt) => { for (let i = nrate(dt, 80); i > 0; i--) { const a = p * 14 + R(0, 1), r = 70 * (1 - p * .6); P({ x: Dp.x + Math.cos(a) * r, y: Dp.y + Math.sin(a) * r, vx: -Math.sin(a) * 80, vy: Math.cos(a) * 80, life: R(.3, .5), s0: R(6, 11), s1: 0, c: pick(pal) }); } });
    P({ x: Dp.x, y: Dp.y, life: .6, s0: 70, s1: 10, c: pal.mid, a: .7 });
    mark(200, 1200);
  };
  const EARTH = { core: '#f2e0c0', mid: '#c08a4a', edge: '#6b4423' };
  E.quake = (S, Ds) => { // แผ่นดินไหว: จอสั่นแรง + ฝุ่นหินพุ่งใต้ยูนิตศัตรูทุกตัว
    if (S) ring(S.x, S.y, 10, 130, EARTH.mid, .5, 5);
    shake(14);
    Ds.forEach((Dp, i) => at(260 + i * 80, () => {
      ring(Dp.x, Dp.y + 20, 6, 80, EARTH.mid, .5, 6);
      burst(Dp.x, Dp.y + 20, EARTH, 22, { sp: [100, 360], g: 500, s: [4, 11], life: [.4, .9] });
      for (let j = 0; j < 8; j++) P({ x: Dp.x + R(-30, 30), y: Dp.y + 30, vx: R(-20, 20), vy: R(-90, -30), life: R(.5, 1), s0: R(14, 26), s1: 36, c: '#7a6a58', comp: 'source-over', a: .45 });
      shake(7);
    }));
    mark(260, 1300 + Ds.length * 80);
  };
  E.dissolve = (Dp) => { // สลายฮีโร่: ควันฟุ้ง + ประกายพลังลอยขึ้น
    for (let i = 0; i < 14; i++) P({ x: Dp.x + R(-30, 30), y: Dp.y + R(-30, 30), vx: R(-30, 30), vy: R(-90, -20), life: R(.6, 1.1), s0: R(14, 24), s1: 40, c: '#7a7285', comp: 'source-over', a: .5 });
    burst(Dp.x, Dp.y, PAL.holy, 14, { sp: [30, 150], s: [3, 7], g: -200, life: [.5, 1] });
    ring(Dp.x, Dp.y, 6, 60, PAL.shadow.mid, .4, 4);
  };

  /* ----- เสียงประกอบเอฟเฟค (SFX) — ตารางจังหวะ [ms, ชื่อเสียง] ให้ตรงกับจังหวะภาพ ----- */
  const SK = {
    knight: [[160, 'slash'], [265, 'slash'], [370, 'slash']], paladin: [[0, 'pillar']], 'paladin-play': [[0, 'pillar']], 'trickster-play': [[0, 'illusion']],
    apprentice: [[100, 'orb'], [520, 'gain']], medic: [[60, 'orb'], [400, 'heal']], guardian: [[60, 'orb'], [400, 'heal']],
    stalker: [[160, 'stab'], [265, 'stab'], [370, 'stab']], archer: [[170, 'arrow'], [450, 'hit']], bard: [[0, 'song']], thief: [[60, 'drain']],
    mage: [[0, 'charge'], [800, 'lightning']], dragon: [[250, 'breath'], [640, 'boom_fire']],
    'god:creation': [[0, 'pillar'], [300, 'orb'], [800, 'gain']], 'god:destruction': [[300, 'shoot'], [720, 'boom_fire']], 'god:death': [[60, 'drain']], 'god:life': [[0, 'heal'], [250, 'heal']],
    charge: [[80, 'charge'], [460, 'heal']], gain: [[0, 'orb'], [380, 'gain']], gain2: [[0, 'orb'], [380, 'gain2']], burn: [[0, 'burn']],
    dissolve: [[0, 'dissolve']], awaken: [[0, 'awaken']],
    messenger: [[60, 'orb'], [400, 'heal']], torchbearer: [[0, 'pillar']], ranger: [[100, 'orb'], [520, 'gain']], cutpurse: [[60, 'drain']], priest: [[60, 'heal']],
    duelist: [[160, 'stab'], [265, 'stab']], quake: [[0, 'quake']], moon: [[250, 'heal']], griffin: [[260, 'shoot'], [540, 'boom_holy']],
    commander: [[0, 'pillar']], king: [[0, 'pillar'], [300, 'heal']], alchemist: [[100, 'orb'], [520, 'gain']]
  };
  const AT = { fire: [300, 720, 'boom_fire'], holy: [260, 540, 'boom_holy'], nature: [260, 680, 'boom_nature'], shadow: [280, 1000, 'boom_shadow'], arcane: [220, 540, 'boom_arcane'] };
  function sfxSkill(k, c) {
    const list = k === 'inf' ? [[380, c && c.side === 'p' ? 'inf_up' : 'inf_down']] : SK[k];
    if (list) list.forEach(x => SFX.at(x[0], x[1]));
  }
  function sfxAttack(elem, big) {
    let shoot, hit, boom;
    if (elem.indexOf('orb:') === 0) { shoot = 120; hit = 580; boom = 'boom_' + elem.slice(4); } else { const a = AT[elem] || AT.arcane; shoot = a[0]; hit = a[1]; boom = a[2]; }
    SFX.at(shoot, 'shoot'); SFX.at(hit, big ? 'bigboom' : boom);
  }

  /* ----- สกิลเทพ/ฮีโร่ รวมศูนย์ ----- */
  function skill(k, s, d, c) {
    sfxSkill(k, c); // เสียงเล่นแม้ปิดอนิเมชัน (ควบคุมที่ SFX.enable)
    if (!on) return;
    c = c || {};
    const S = pt(s), Dp = pt(d), allies = (c.allies || []).map(pt).filter(Boolean), foes = (c.foes || []).map(pt).filter(Boolean), hand = pt(c.hand), foeGod = pt(c.foeGod);
    const ownGod = pt(c.ownGod), foeEn = pt(c.foeEnergy), myEn = pt(c.myEnergy), hits = (c.hits || []).map(pt).filter(Boolean);
    switch (k) {
      // ----- ฮีโร่ชุดที่ 2 (13–24) -----
      case 'messenger': if (S && Dp) E.orb(S, Dp, PAL.arcane); break;
      case 'torchbearer': if (S) E.pillar(S, PAL.fire, { w: 24, life: .7 }); break;
      case 'ranger': if (S) E.orb(S, hand || { x: S.x, y: S.y + 200 }, PAL.nature); break;
      case 'cutpurse': if (S && foeEn) E.drain(S, foeEn); break;
      case 'priest': if (S && ownGod) E.heal(S, ownGod, { shield: true }); break;
      case 'duelist': if (hits.length) E.slash(S, hits, PAL.arcane, { n: 2, dagger: true }); break;
      case 'quake': if (hits.length) E.quake(S, hits); break;
      case 'moon': { const t = allies.concat(ownGod ? [ownGod] : []); t.forEach(a => at(250, () => E.bloom(a, PAL.arcane, {}))); if (S) ring(S.x, S.y, 10, 150, PAL.arcane.mid, .6, 5); mark(250, 1300); break; }
      case 'griffin': if (S && Dp) A.holy(S, Dp, 1); break;
      case 'commander': if (S) { E.pillar(S, PAL.holy, { w: 32, life: .8 }); allies.forEach(a => at(200, () => E.bloom(a, PAL.holy, {}))); } break;
      case 'king': if (S) { E.pillar(S, PAL.holy, { w: 54, life: 1 }); allies.forEach(a => at(300, () => E.bloom(a, PAL.holy, {}))); } break;
      case 'alchemist': if (ownGod && myEn) E.orb(ownGod, myEn, PAL.arcane); break;
      case 'knight': { const t = foeGod || foes[0]; if (t) E.slash(S, [t], PAL.holy, { n: 3 }); break; }
      case 'paladin': if (S) E.pillar(S, PAL.holy); break;
      case 'paladin-play': if (Dp) E.pillar(Dp, PAL.holy); break;
      case 'trickster-play': if (Dp) E.illusion(Dp); break;
      case 'apprentice': if (S) E.orb(S, hand || { x: S.x, y: S.y + 200 }, PAL.arcane); break;
      case 'medic': if (Dp) E.heal(S, Dp); break;
      case 'guardian': if (Dp) E.heal(S, Dp, { shield: true }); break;
      case 'stalker': if (Dp) E.slash(S, [Dp], PAL.shadow, { n: 3, dagger: true }); break;
      case 'archer': if (S && Dp) E.arrow(S, Dp); break;
      case 'bard': E.song(S, allies); break;
      case 'thief': if (Dp) E.drain(S, Dp); break;
      case 'mage': if (foes.length) E.lightning(S, foes); break;
      case 'dragon': if (S && Dp) E.breath(S, Dp); break;
      case 'god:creation': if (S) { E.pillar(S, PAL.holy, { w: 26, life: .7 }); at(300, () => E.orb(S, hand || { x: S.x, y: S.y + 200 }, PAL.holy)); } break;
      case 'god:destruction': if (S && Dp) A.fire(S, Dp, 1); break;
      case 'god:death': if (S && Dp) E.drain(S, Dp); break;
      case 'god:life': if (S) { ring(S.x, S.y, 10, 160, PAL.nature.mid, .6, 6); allies.forEach(a => at(250, () => E.bloom(a, PAL.nature, { leaves: true }))); mark(250, 1300); } break;
      case 'charge': if (Dp) E.charge(S, Dp); break;
      case 'gain': case 'gain2': if (S && Dp) E.gain(S, Dp, k === 'gain2'); break;
      case 'burn': if (S && Dp) E.burn(S, Dp); break;
      case 'inf': if (Dp) E.inf(Dp, c.side, c.n); break;
      case 'dissolve': if (Dp) E.dissolve(Dp); break;
      case 'awaken': if (Dp) { E.pillar(Dp, PAL.holy, { w: 70, life: 1.3 }); flash('#fff6c8', .45, .6); [0, 200, 400].forEach(t => at(t, () => ring(Dp.x, Dp.y, 10, 220, PAL.holy.mid, .8, 6))); glyphs(Dp.x, Dp.y, ['✦', '✧', '★'], 18, { sp: [80, 320], s: [16, 30] }); } break;
    }
  }
  // ยัด Energy ธรรมดา: ลูกแสง Energy สีเดียวกับเทพ ลอยจากช่อง Energy ไปโจมตีการ์ดศัตรู
  function energyShot(S, Dp, pal) {
    gather(S, pal, 200, 46, 50);
    proj(S, Dp, 200, 380, { arc: 55 }, (x, y, p, dt) => {
      for (let i = nrate(dt, 80); i > 0; i--) P({ x: x + R(-4, 4), y: y + R(-4, 4), vx: R(-25, 25), vy: R(-25, 25), life: R(.25, .5), s0: R(6, 12), s1: 0, c: pick(pal) });
      P({ x, y, life: .06, s0: 24, s1: 20, c: pal.core });
    });
    at(580, () => boom(Dp, pal, .8, { plume: 6 }));
    mark(580, 1500);
  }
  // elem: 'orb:<ธาตุ>' = ลูกแสง Energy (ยัดธรรมดา) · ธาตุเปล่าๆ = เอฟเฟคเทพตอนพลิกฝั่ง (big)
  function attack(elem, s, d, big) {
    sfxAttack(elem, big);
    if (!on) return;
    const S = pt(s), Dp = pt(d);
    if (!Dp) return;
    const from = S || { x: Dp.x, y: Math.max(40, Dp.y - 260) };
    if (elem.startsWith('orb:')) return energyShot(from, Dp, PAL[elem.slice(4)] || PAL.arcane);
    (A[elem] || A.arcane)(from, Dp, big ? 1.7 : 1);
  }
  function finish(kind) {
    SFX.play(kind === 'win' ? 'win' : kind === 'lose' ? 'lose' : 'draw'); // หน้าจบเกม: ชนะ = พลุ+กระดาษสี · แพ้ = จอมืด+เถ้าถ่านร่วง · เสมอ = ประกายเงินเบาๆ
    if (!on) return;
    if (kind === 'win') {
      const cols = ['#ffe27a', '#ff7a8a', '#7dd3ff', '#9dff9a', '#d9a0ff'];
      tw(0, 3000, (p, dt) => { for (let i = nrate(dt, 80); i > 0; i--) P({ x: R(0, W), y: -10, vx: R(-70, 70), vy: R(110, 300), g: 60, life: R(2, 3.6), s0: R(4, 8), s1: R(3, 6), c: cols[Math.floor(Math.random() * cols.length)] }); });
      [150, 650, 1150, 1800].forEach(t => at(t, () => { const x = R(W * .2, W * .8), y = R(H * .15, H * .45), pal = [PAL.holy, PAL.fire, PAL.nature, PAL.arcane][Math.floor(Math.random() * 4)]; burst(x, y, pal, 44, { sp: [100, 380], g: 160, life: [.6, 1.3], s: [3, 8] }); ring(x, y, 6, 90, pal.mid, .5, 4); flash(pal.core, .08, .15); }));
    } else if (kind === 'lose') {
      dim(.45, 2.8);
      tw(0, 2800, (p, dt) => { for (let i = nrate(dt, 45); i > 0; i--) P({ x: R(0, W), y: -10, vx: R(-25, 25), vy: R(40, 120), life: R(2.2, 4), s0: R(5, 10), s1: R(2, 5), c: Math.random() < .5 ? '#6b5a5a' : '#c0392b', comp: 'source-over', a: .55 }); });
      shake(10);
    } else {
      tw(0, 1500, (p, dt) => { for (let i = nrate(dt, 30); i > 0; i--) P({ x: R(W * .3, W * .7), y: H * .6, vx: R(-20, 20), vy: R(-90, -30), life: R(.8, 1.6), s0: R(3, 7), s1: 0, c: '#cfd8e6' }); });
    }
  }
  function summon(el, elem) {
    SFX.play('summon'); // ฮีโร่ลงสนาม: วงแหวน + ประกายตามธาตุของฝั่ง
    if (!on) return;
    const Dp = pt(el); if (!Dp) return;
    const pal = PAL[elem] || PAL.arcane;
    ring(Dp.x, Dp.y, 10, 95, pal.mid, .5, 5);
    at(120, () => ring(Dp.x, Dp.y, 10, 70, pal.core, .4, 3));
    burst(Dp.x, Dp.y, pal, 16, { sp: [60, 240], s: [3, 8], g: -120, life: [.4, .9] });
    P({ x: Dp.x, y: Dp.y, life: .5, s0: 60, s1: 8, c: pal.mid, a: .8 });
  }

  /* ----- ลูปวาด ----- */
  let inFrame = false;
  function kick() { if (!raf && !inFrame && on) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(t) {
    raf = 0; inFrame = true;
    try { step(t); } catch (e) { console.error('VFX', e); parts = []; draws = []; queue = []; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); }
    inFrame = false;
    if (on && (parts.length || draws.length || queue.length)) raf = requestAnimationFrame(frame);
  }
  function step(t) {
    const dt = Math.max(0, Math.min(.05, (t - last) / 1000)); last = t; clock += dt * 1000;
    const cur = queue; queue = [];
    for (const q of cur) {
      if (clock < q.t0) { queue.push(q); continue; }
      const p = q.dur ? Math.min(1, (clock - q.t0) / q.dur) : 1;
      try { q.fn(p, dt); } catch (e) { console.error('VFX', e); continue; }
      if (p < 1) queue.push(q);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    draws = draws.filter(d => (d.age += dt) < d.life);
    parts = parts.filter(p => {
      p.age += dt;
      if (p.age >= p.life) return false;
      if (p.drag) { const f = Math.max(0, 1 - p.drag * dt); p.vx *= f; p.vy *= f; }
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      return true;
    });
    const run = d => { ctx.save(); try { ctx.globalCompositeOperation = d.comp || 'lighter'; ctx.globalAlpha = 1; d.draw(ctx, Math.min(1, d.age / d.life), d.age); } catch (e) { d.life = 0; console.error('VFX', e); } ctx.restore(); };
    draws.filter(d => d.z < 1).forEach(run);
    for (const p of parts) {
      const f = p.age / p.life;
      ctx.globalCompositeOperation = p.comp;
      if (p.k === 'dot') {
        const s = Math.max(.5, lerp(p.s0, p.s1, f)); ctx.globalAlpha = Math.max(0, p.a * (1 - f));
        ctx.drawImage(spr(p.c), p.x - s, p.y - s, s * 2, s * 2);
      } else if (p.k === 'streak') {
        const an = Math.atan2(p.vy, p.vx), l = p.l * (1 - f * .5);
        ctx.globalAlpha = Math.max(0, p.a * (1 - f)); ctx.strokeStyle = p.c; ctx.lineWidth = Math.max(.6, p.s0 * (1 - f)); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x - Math.cos(an) * l, p.y - Math.sin(an) * l); ctx.lineTo(p.x, p.y); ctx.stroke();
      } else if (p.k === 'ring') {
        const e = 1 - (1 - f) * (1 - f); ctx.globalAlpha = Math.max(0, p.a * (1 - f)); ctx.strokeStyle = p.c; ctx.lineWidth = Math.max(.5, p.l * (1 - f));
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, lerp(p.s0, p.s1, e)), 0, PI2); ctx.stroke();
      } else if (p.k === 'glyph') {
        ctx.globalAlpha = Math.max(0, f < .75 ? 1 : (1 - f) / .25); const s = lerp(p.s0, p.s1 > 10 ? p.s1 : p.s0 * .7, f);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.font = `${s}px "Segoe UI Emoji","Apple Color Emoji",serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = p.c === '#fff' ? '#ffe27a' : p.c; ctx.fillText(p.t, 0, 0); ctx.restore();
      }
    }
    draws.filter(d => d.z >= 1).forEach(run);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  return {
    attack, skill, summon, finish,
    enable(b) { on = !!b && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); if (!on) { parts = []; draws = []; queue = []; ctx.clearRect(0, 0, W, H); } },
    impactIn: () => (on ? Math.max(0, impactAt - performance.now()) : 0), // ms ก่อนเอฟเฟคล่าสุดชนเป้า
    untilImpact() { const w = this.impactIn(); return w > 0 ? new Promise(r => setTimeout(r, w)) : Promise.resolve(); },
    locked() { return this.impactIn() > 30; }
  };
})();
