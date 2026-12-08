'use strict';
/* ปฏิสัมพันธ์ผู้เล่น · Render · FX class · Tooltip */
/* ===== ปฏิสัมพันธ์ของผู้เล่น ===== */
function targets() {
  const t = new Set();
  if (S.side !== 'p' || S.phase !== 3 || S.busy || S.over) return t;
  const me = S.p, o = S.b, mine = [...me.gods, ...me.heroes];
  if (S.pending) {
    (S.pending.god ? godTargets('p', S.pending.src) : skillTargets('p', S.pending.src)).forEach(u => t.add(u.id));
  } else if (S.mode === 'attack' && me.e >= 1 && S.turn > 1) [...o.gods, ...o.heroes].forEach(u => { if (u.type === 'god' || u.energy > 0 || me.heroes.length < 3) t.add(u.id); });
  else if (S.mode === 'charge' && me.e >= 1) mine.filter(u => u.energy < 5).forEach(u => t.add(u.id));
  else if (S.mode === 'hero-skill') me.heroes.filter(h => skillUsable('p', h)).forEach(h => t.add(h.id));
  else if (S.mode === 'god-skill') me.gods.filter(g => godUsable('p', g)).forEach(g => t.add(g.id));
  return t;
}
function onUnit(id) {
  if (VFX.locked() || !targets().has(id)) return; // รอเอฟเฟคก่อนหน้าชนเป้าก่อนค่อยสั่งต่อ
  const me = S.p, o = S.b, all = [...me.gods, ...me.heroes, ...o.gods, ...o.heroes], u = all.find(x => x.id === id);
  if (S.pending) { (S.pending.god ? godSkill : heroSkill)('p', S.pending.src, u); S.pending = null; }
  else if (S.mode === 'attack') attack('p', u);
  else if (S.mode === 'charge') charge('p', u);
  else if (S.mode === 'god-skill') {
    if (GOD[u.key].t === 'eu') { S.pending = { kind: u.key, src: u, god: true }; log(`เลือกเป้าหมายสำหรับสกิล ${GOD[u.key].n}`); }
    else godSkill('p', u);
  }
  else if (S.mode === 'hero-skill') {
    if (HERO[u.key].t === 'self') heroSkill('p', u);
    else { S.pending = { kind: u.key, src: u }; log(`เลือกเป้าหมายสำหรับสกิล ${HERO[u.key].n}`); }
  }
  const w = VFX.impactIn(); // มีเอฟเฟคกำลังเล่น → ให้ตัวเลข/พลังบนการ์ดอัปเดตตอนเอฟเฟคชนเป้า
  if (w > 30) setTimeout(render, w); else render();
}
function onCard(i) {
  if (S.busy || S.over || S.side !== 'p' || S.phase !== 1) return;
  const c = S.p.hand[i];
  if (S.burn) {
    if (c.pos === 'c' || c.color === S.ch.color) return log('การ์ดใบนี้ตรงโจทย์อยู่แล้ว ใช้แปลง Energy ปกติได้');
    S.sel = S.sel.includes(i) ? S.sel.filter(x => x !== i) : [...S.sel, i];
    if (S.sel.length === 2) { burn('p', S.sel); S.sel = []; S.burn = false; }
  } else if (!gain('p', i)) log('การ์ดไม่ตรงสีโจทย์ (ถ้ามือเน่า กด "เผาการ์ด" เลือก 2 ใบ)');
  render();
}
function openHeroes() {
  const ok = S.side === 'p' && S.phase === 2 && !S.busy && !S.over;
  $('hero-modal-note').textContent = (ok ? 'อัญเชิญได้สูงสุด 2 ตัว/เทิร์น · ลงสนามพร้อมกันได้ 3 ตัว' : 'อัญเชิญได้เฉพาะ Pick Up Hero Phase')
    + ' · อัญเชิญตัวซ้ำไม่ได้ (ต้องสลายตัวเดิมก่อน) · สกิลฮีโร่ใช้ได้ 1 ครั้ง/เทิร์น ·กดค้างที่การ์ดเพื่ออ่านสกิล · เลื่อนซ้าย-ขวาเพื่อดูฮีโร่ทั้งหมด';
  $('hero-list').innerHTML = S.p.deck.map(k => {
    const h = HERO[k], e0 = HERO_E0, onField = S.p.heroes.some(x => x.key === k);
    const dis = !ok || onField || S.p.e < h.cost || S.p.summons >= 2 || S.p.heroes.length >= 3;
    return `<div class="unit ${dis ? 'disabled' : ''}" data-k="${k}"><span class="cost">⚡${h.cost}</span>
      <div class="icon">${h.i}</div><div class="name">${h.n}</div>
      <div class="pips">${'●'.repeat(e0)}${'○'.repeat(5 - e0)}</div><div class="tag">${onField ? 'อยู่ในสนามแล้ว' : 'ค่าอัญเชิญ ' + h.cost + 'E'}</div></div>`;
  }).join('');
  $('hero-list').scrollLeft = 0;
  $('hero-modal').classList.remove('hidden');
}

/* ===== Render ===== */
const unitHTML = (u, tg, canD, fk) => { // fk = สายเทพของฝ่ายที่ฮีโร่อยู่ (ใช้กำหนดสีกรอบรอบนอกของฮีโร่)
  const god = u.type === 'god', d = god ? GOD[u.key] : HERO[u.key];
  const st = god ? (u.cd > 0 ? `CD ${u.cd}` : 'พร้อมใช้') : (u.sick ? 'เพิ่งลงสนาม' : u.used ? 'ใช้สกิลแล้ว' : 'พร้อมใช้');
  const armed = S.arm === u.id;
  const dis = canD ? `<button class="dissolve-btn ${armed ? 'armed' : ''}" data-dissolve="${u.id}" title="สลายฮีโร่ (Dissolve): ฮีโร่กลับคลัง +1 Energy แต่ Influence -1 (1 ครั้ง/เทิร์น)">${armed ? 'ยืนยัน?' : '♻ สลาย'}</button>` : '';
  return `<div class="unit ${god ? 'god ' + u.key : fk ? 'fr fr-' + fk : ''} ${u.sick ? 'sick' : ''} ${tg.has(u.id) ? 'targetable' : ''}" data-id="${u.id}">${dis}${god ? ORN : ''}
    <div class="icon">${d.i}</div><div class="name">${d.n}</div>
    <div class="pips">${'●'.repeat(u.energy)}${'○'.repeat(5 - u.energy)}</div>
    <div class="skill">${d.d}</div><div class="tag">${st}</div></div>`;
};
const cardHTML = c => `<span class="cp" title="ตำแหน่งบนแท่นวงเวทย์">${SYM[c.pos]}</span><span class="icon">${GOD[c.color].i}</span><span class="cn">${GOD[c.color].c}</span>`;
/* ===== อนิเมชันเสริม (FX) — แค่แปะ class ให้ของที่ "เพิ่งเปลี่ยน" เท่านั้น ไม่กระทบกติกา =====
   (CSS อยู่ใต้ body.fx ใน style.css) */
const fx = { seen: new Map(), hand: 0, phase: '', inf: { p: null, b: null } };
const fxBannerEl = document.createElement('div'); fxBannerEl.id = 'phase-banner'; document.body.appendChild(fxBannerEl);
const awakenEl = document.createElement('div'); awakenEl.id = 'awaken-banner'; document.body.appendChild(awakenEl);
const fxOn = () => document.body.classList.contains('fx');
// ตัวเลขลอยขึ้นเหนือ element (cls: down แดง · up เขียว · inf ทอง)
function floatNum(el, text, cls) {
  if (!el || !fxOn()) return;
  const r = el.getBoundingClientRect(); if (!r.width) return;
  const d = document.createElement('div'); d.className = 'fx-float ' + cls; d.textContent = text;
  d.style.left = r.left + r.width / 2 + 'px'; d.style.top = r.top + r.height * 0.4 + 'px';
  document.body.appendChild(d); setTimeout(() => d.remove(), 1100);
}
function showAwaken(s) { // ป้าย Awakening กลางจอ
  if (!fxOn()) return;
  awakenEl.innerHTML = `✨ AWAKENING ✨<small>${who(s)}วงเวทย์สมบูรณ์ · Influence +2</small>`;
  awakenEl.classList.remove('show'); void awakenEl.offsetWidth; awakenEl.classList.add('show');
}
function fxReset() { fx.seen.clear(); fx.hand = 0; fx.phase = ''; fx.inf = { p: null, b: null }; }
// เลือกเพลงตามสถานะเกม: เตรียมเกม → setup · ต่อสู้ → battle · เทิร์น 9+ → late (จบเกมแล้ว end() เป็นคนเปลี่ยนเอง)
function syncMusic() {
  if (S.over) return;
  MUSIC.play(S.turn >= 9 ? 'late' : (S.turn > 1 || S.phase >= 1) ? 'battle' : 'setup');
}
function fxRender() {
  syncMusic();
  // ยูนิต: ลงสนาม / Energy ลด (โดนชาร์จใส่) / Energy เพิ่ม
  const cur = new Set();
  document.querySelectorAll('#arena .unit[data-id]').forEach(el => {
    const z = el.closest('[id$="-god"], [id$="-heroes"]'), key = el.dataset.id + '@' + (z ? z.id : '');
    const en = ((el.querySelector('.pips') || {}).textContent || '').split('●').length - 1, prev = fx.seen.get(key);
    if (prev === undefined) {
      el.classList.add('fx-in');
      const fk = (el.className.match(/\bfr-(\w+)/) || [])[1]; // ฮีโร่ลงสนาม/ถูกพลิกมา → วงแหวนตามธาตุของฝ่ายที่ครอง
      if (fk) VFX.summon(el, ELEM[fk]);
    } else if (en < prev) { el.classList.add('fx-hit'); floatNum(el, '-' + (prev - en), 'down'); }
    else if (en > prev) { el.classList.add('fx-up'); floatNum(el, '+' + (en - prev), 'up'); }
    fx.seen.set(key, en); cur.add(key);
  });
  fx.seen.forEach((_, k) => { if (!cur.has(k)) fx.seen.delete(k); }); // ยูนิตที่หายไป/เปลี่ยนฝั่ง → นับเป็นมาใหม่ถ้ากลับมา
  // มือ: ไพ่ที่เพิ่มใหม่ไหลเข้าทีละใบ
  const hc = document.querySelectorAll('#hand .magic-card');
  if (hc.length > fx.hand) SFX.play('deal');
  if (hc.length > fx.hand) hc.forEach((el, i) => { if (i >= fx.hand) { el.classList.add('fx-deal'); el.style.animationDelay = (i - fx.hand) * 70 + 'ms'; } });
  fx.hand = hc.length;
  // แต้ม Influence เด้งเมื่อเปลี่ยน
  [['p', 'inf-player'], ['b', 'inf-enemy']].forEach(([s, id]) => {
    if (fx.inf[s] !== null && fx.inf[s] !== S.inf[s]) {
      const el = $(id), diff = S.inf[s] - fx.inf[s]; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
      floatNum(el, (diff > 0 ? '+' : '') + diff, diff > 0 ? 'inf' : 'down');
    }
    fx.inf[s] = S.inf[s];
  });
  // ป้ายเปลี่ยนเฟส (เทิร์นใหม่ · เฟสของผู้เล่น · ตาศัตรู)
  const t = S.over ? '' : S.phase === 0 ? `เทิร์น ${S.turn}` : S.side === 'p' && !S.busy && S.phase <= 3 ? `${PH[S.phase]} Phase` : S.side === 'b' && S.phase === 2 ? 'ตาศัตรู' : '';
  const key = t && `${S.turn}-${S.phase}-${S.side}`;
  if (key && key !== fx.phase) {
    fx.phase = key; fxBannerEl.textContent = t; SFX.play('phase');
    fxBannerEl.classList.remove('show'); void fxBannerEl.offsetWidth; fxBannerEl.classList.add('show');
  }
}
// การ์ดที่เล่นไปแล้ว: วางเป็นการ์ดจริงบนโต๊ะกลาง (เพิ่มเฉพาะใบใหม่ + อนิเมชันพุ่งจากมือ/แถบศัตรู ไม่วาดซ้ำทั้งหมด)
function syncPlayed() {
  ['p', 'b'].forEach(s => {
    const box = $('played-' + s), list = S.played[s];
    if (list.length < box.children.length) box.innerHTML = '';
    for (let i = box.children.length; i < list.length; i++) {
      const c = list[i], el = document.createElement('div');
      el.className = `magic-card ${c.color} ${c.g === 2 ? 'perfect' : ''} ${c.burn ? 'burnt' : ''}`;
      el.innerHTML = cardHTML(c) + (c.burn ? '<span class="pl-burn">🔥</span>' : c.g ? `<span class="pl-g">+${c.g}</span>` : '');
      box.appendChild(el);
      const to = el.getBoundingClientRect();
      el.style.transform = `rotate(${c.rot}deg)`;
      if (c.from && to.width && el.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const dx = c.from.left + c.from.width / 2 - (to.left + to.width / 2), dy = c.from.top + c.from.height / 2 - (to.top + to.height / 2);
        const sc = Math.max(0.3, Math.min(1.2, c.from.width / to.width));
        el.animate([
          { transform: `translate(${dx}px, ${dy}px) scale(${sc}) rotate(${-c.rot * 4}deg)`, opacity: .85 },
          { transform: `rotate(${c.rot}deg)`, opacity: 1 }
        ], { duration: 520, easing: 'cubic-bezier(.2,.8,.25,1)' });
      }
    }
  });
}
function render() {
  document.body.dataset.pgod = pk('p') || ''; // สีกรอบปุ่ม Action ตามเทพที่ผู้เล่นใช้อยู่ (css: body[data-pgod])
  const tg = targets();
  const canD = S.side === 'p' && !S.busy && canDissolve('p'); // แสดงปุ่มสลายบนฮีโร่ผู้เล่น
  if (!canD) S.arm = null;
  $('turn-num').textContent = S.turn;
  $('phase-name').textContent = (S.side === 'b' ? 'บอท · ' : '') + PH[S.phase] + (S.phase <= 1 ? ' · ทั้งสองฝ่าย' : '');
  $('first-name').textContent = S.first === 'p' ? 'ผู้เล่น' : 'บอท';
  const atk = document.querySelector('.mode-btn[data-mode="attack"]'); // เทิร์น 1 ชาร์จ Energy ใส่ศัตรูไม่ได้
  atk.disabled = S.turn === 1; atk.textContent = S.turn === 1 ? '⚔️ ชาร์จ Energy ใส่ศัตรู (เทิร์น 1 ใช้ไม่ได้)' : '⚔️ ชาร์จ Energy ใส่ศัตรู';
  $('gauge-player').style.width = (S.inf.p / 30) * 100 + '%';
  $('gauge-enemy').style.width = (S.inf.b / 30) * 100 + '%';
  $('phase-timer').style.left = (S.inf.p / 30) * 100 + '%'; // ตัวนับเวลาคาบรอยต่อฟ้า/แดง
  $('inf-player').textContent = S.inf.p; $('inf-enemy').textContent = S.inf.b;
  $('challenge').className = 'magic-card ' + S.ch.color; $('challenge').innerHTML = cardHTML(S.ch);
  $('challenge-wrap').classList.toggle('hidden', S.phase !== 1 || S.over); // โชว์เฉพาะ Energy Phase
  // หน้าต่างการ์ดที่แต่ละฝ่ายเล่นไป (ใต้โจทย์วงเวทย์)
  syncPlayed();
  syncTimer();
  // แถบผู้เล่นใต้โซน: รูป · Energy · ไพ่คว่ำ (ไม่เปิดเผยไพ่บนมือ เห็นแค่จำนวน)
  [['b', 'enemy', '🤖', 'ศัตรู (บอท)'], ['p', 'player', '🧑', 'ผู้เล่น']].forEach(([s, n, av, nm]) => {
    const h = S[s].hand.length;
    $('bar-' + n).innerHTML = `<span class="avatar">${av}</span><span class="sb-name">${nm}</span>
      <span class="sb-energy">⚡ Energy <b>${S[s].e}</b></span>
      <span class="sb-cards" title="ไพ่บนมือ ${h} ใบ"><span class="backs">${'<i class="back"></i>'.repeat(Math.min(h, 10))}</span><span class="cnt">×${h}</span></span>`;
  });
  [['b', 'enemy'], ['p', 'player']].forEach(([s, n]) => {
    $(n + '-god').innerHTML = S[s].gods.map(g => unitHTML(g, tg)).join('') || '<div class="tag">ไม่มีเทพ</div>';
    $(n + '-heroes').innerHTML = S[s].heroes.map(h => unitHTML(h, tg, s === 'p' && canD, pk(s))).join('');
  });
  document.querySelectorAll('.altar-slot').forEach(el => el.classList.toggle('lit', S.p.altar.includes(el.dataset.pos)));
  $('hand').innerHTML = S.p.hand.map((c, i) => {
    const m = S.phase === 1 && S.side === 'p' && (c.pos === 'c' || c.color === S.ch.color);
    return `<div class="magic-card ${c.color} ${m ? 'match' : ''} ${S.sel.includes(i) ? 'selected' : ''}" data-i="${i}">${cardHTML(c)}</div>`;
  }).join('');
  fxRender();
  $('energy-num').textContent = S.p.e;
  const mine = S.side === 'p' && !S.busy && !S.over;
  $('btn-phase').disabled = !mine || !!S.botEn; // รอบอททิ้งการ์ด Energy Phase ให้เสร็จก่อน
  $('btn-phase').textContent = S.botEn ? 'ศัตรูกำลังทิ้งการ์ด...' : S.phase === 3 ? 'จบเทิร์น ▶' : 'Next Phase ▶';
  $('btn-burn').disabled = !(mine && S.phase === 1); $('btn-burn').textContent = S.burn ? '🔥 เลือกการ์ดที่ 2 ใบ...' : '🔥 เผาการ์ด (เลือก 2)';
  $('mode-bar').classList.toggle('hidden', !(mine && S.phase === 3));
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === S.mode));
}

/* ===== กดค้างที่การ์ดยูนิตเพื่อดูรายละเอียด ===== */
let tipTimer = null, holdShown = false; // holdShown: กดค้างจนกล่องขึ้นแล้ว → ปล่อยเมาส์ต้องไม่นับเป็นคลิก
function hideTip() { clearTimeout(tipTimer); $('unit-tip').classList.add('hidden'); }
function showTip(el) {
  const tip = $('unit-tip');
  if (el.dataset.id) { // การ์ดบนสนาม
    const id = +el.dataset.id;
    const u = [...S.p.gods, ...S.p.heroes, ...S.b.gods, ...S.b.heroes].find(x => x.id === id);
    if (!u) return;
    const god = u.type === 'god', d = god ? GOD[u.key] : HERO[u.key];
    const st = god ? (u.cd > 0 ? `คูลดาวน์ ${u.cd} เทิร์น` : 'พร้อมใช้สกิล') : (u.sick ? 'เพิ่งลงสนาม (ยังใช้สกิลไม่ได้)' : u.used ? 'ใช้สกิลไปแล้วในเทิร์นนี้' : 'พร้อมใช้สกิล (1 ครั้ง/เทิร์น)');
    tip.innerHTML = `<div class="tip-head"><span class="tip-icon">${d.i}</span><b>${d.n}</b></div>
      <div class="tip-meta">${god ? 'เทพ' : 'ฮีโร่'} · Energy ${u.energy}/5${god ? '' : ' · ค่าอัญเชิญ ' + d.cost + 'E'}</div>
      <div class="tip-desc">${d.d}</div><div class="tip-meta">${st}</div>`;
  } else if (el.dataset.god) { // การ์ดในหน้าต่างเลือกเทพ
    const d = GOD[el.dataset.k]; if (!d) return;
    tip.innerHTML = `<div class="tip-head"><span class="tip-icon">${d.i}</span><b>${d.n}</b></div>
      <div class="tip-meta">เทพ · สาย${d.c} · เริ่มด้วย Energy 5/5</div>
      <div class="tip-desc">${d.d}</div>`;
  } else { // การ์ดในคลังฮีโร่
    const d = HERO[el.dataset.k]; if (!d) return;
    tip.innerHTML = `<div class="tip-head"><span class="tip-icon">${d.i}</span><b>${d.n}</b></div>
      <div class="tip-meta">ฮีโร่ · ค่าอัญเชิญ ${d.cost}E · ลงสนามด้วย Energy ${HERO_E0}</div>
      <div class="tip-desc">${d.d}</div>`;
  }
  holdShown = true;
  tip.classList.remove('hidden');
  const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
  let x = r.left + r.width / 2 - t.width / 2, y = r.top - t.height - 8;
  if (y < 4) y = r.bottom + 8; // ไม่พอที่ด้านบน → ไปแสดงด้านล่างการ์ด
  tip.style.left = Math.max(4, Math.min(x, innerWidth - t.width - 4)) + 'px';
  tip.style.top = Math.max(4, Math.min(y, innerHeight - t.height - 4)) + 'px';
}
[$('arena'), $('hero-list'), $('god-list'), $('deck-list')].forEach(box => {
  box.addEventListener('pointerdown', e => {
    holdShown = false;
    const el = e.target.closest('.unit'); if (!el || e.target.closest('.dissolve-btn')) return;
    clearTimeout(tipTimer); tipTimer = setTimeout(() => showTip(el), 200); // หน่วงเล็กน้อย กันคลิกปกติแล้วป๊อปแว้บ
  });
  ['pointerup', 'pointercancel', 'pointerleave', 'dragstart', 'scroll'].forEach(ev => box.addEventListener(ev, hideTip));
  box.addEventListener('contextmenu', e => { if (e.target.closest('.unit')) e.preventDefault(); });
});
// เลื่อนล้อเมาส์บนคลังฮีโร่ = เลื่อนซ้าย-ขวา
$('hero-list').addEventListener('wheel', e => {
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); $('hero-list').scrollLeft += e.deltaY; }
}, { passive: false });

