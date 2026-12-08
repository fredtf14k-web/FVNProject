'use strict';
/* ===== เครื่องเล่นโหมดเนื้อเรื่อง (Visual Novel · ไม่ผูกกับเกมการ์ด) =====
   อ่านเรื่องจาก window.STORY (ดู story/story.js · prologue.js · chapter1.js และ README.md)
   หน้าแรกคือหน้าเลือกตอน (hub) → กดเล่นตอนไหนก็ได้ → จบตอน (end) = บันทึกว่าผ่านแล้ว แล้วกลับหน้าเลือกตอน */
const $ = id => document.getElementById(id);
const SAVE_KEY = 'fvnVNSave';

const V = { chapter: null, label: null, idx: 0, flags: {}, bg: '', chars: {}, waiting: null, typing: null, tok: 0, log: [], logOpen: false };

/* ---------- ข้อมูลเซฟ: ความคืบหน้าของแต่ละตอน + เซฟมือ 1 ช่อง (localStorage) ---------- */
function loadStore() {
  let d = null; try { d = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) {}
  if (!d || typeof d !== 'object') d = {};
  if (!d.v) d = { v: 2, progress: null, save: null }; // เซฟรุ่นเก่าของตัวอย่างเดิมใช้ต่อไม่ได้ → เริ่มใหม่
  d.progress = d.progress || {};
  d.progress.cleared = d.progress.cleared || {}; d.progress.played = d.progress.played || {};
  return d;
}
const DB = loadStore();
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(DB)); return true; } catch (e) { return false; } }
const chapterOf = id => STORY.chapters.find(c => c.id === id);
const validSave = () => !!(DB.save && chapterOf(DB.save.chapter) && STORY.scenes[DB.save.label]);
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), 1800); }
function snapshot() { return { chapter: V.chapter, label: V.label, idx: V.idx, flags: V.flags, bg: V.bg, bgBlur: V.bgBlur || 0, chars: V.chars, log: V.log.slice(-300) }; }
// แทนที่ {ชื่อตัวแปร} ในบทด้วยค่าใน STORY.vars (เช่น ชื่ออาณาจักร)
const fill = s => String(s == null ? '' : s).replace(/\{(\w+)\}/g, (m, k) => (STORY.vars && STORY.vars[k] != null ? STORY.vars[k] : m));

/* ---------- ละอองลอยจากแถบดำล่าง ข้ามขึ้นมาในฉาก (effect ตกแต่งอย่างเดียว) ---------- */
const Dust = (() => {
  const cv = $('dust'), ctx = cv.getContext('2d'), reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, barH = 0, top = 0, dpr = 1, P = [], raf = 0, last = 0;
  // เกิดที่แถบดำล่าง (หรือกระจายในครึ่งล่างตอนเริ่ม) แล้วลอยขึ้นข้ามแถบเข้าไปในฉาก ค่อยๆ จางก่อนถึงระดับ top
  const spawn = init => {
    const y = init ? top + Math.random() * (H - top) : H - Math.random() * barH + 4;
    return { x: Math.random() * W, y, r: 0.5 + Math.random() * 1.8, vx: (Math.random() - 0.5) * 16, vy: -(5 + Math.random() * 16), ph: Math.random() * 6.28, sp: 0.4 + Math.random() * 1.2, a: 0.25 + Math.random() * 0.55 };
  };
  function size() {
    dpr = Math.min(2, window.devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight;
    barH = Math.max(0, $('chars').getBoundingClientRect().top - cv.getBoundingClientRect().top); // ความสูงแถบดำ
    top = H * 0.68; // ระดับสูงสุดที่ละอองลอยถึง (ลอยต่ำๆ จางหายก่อนถึงตรงนี้)
    cv.width = Math.max(1, W * dpr); cv.height = Math.max(1, H * dpr);
    const n = Math.max(24, Math.round(W / 16)); while (P.length < n) P.push(spawn(true)); P.length = n;
  }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; p.ph += p.sp * dt; p.x += (p.vx + Math.sin(p.ph) * 7) * dt; p.y += p.vy * dt;
      if (p.y < top || p.x < -4 || p.x > W + 4) { P[i] = spawn(false); continue; }
      const a = p.a * (0.55 + 0.45 * Math.sin(p.ph * 1.7)) * Math.min(1, (p.y - top) / (H * 0.14));
      if (p.r > 1.1) { ctx.fillStyle = `rgba(255,246,232,${a * 0.16})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 3, 0, 6.2832); ctx.fill(); }
      ctx.fillStyle = `rgba(255,250,242,${a})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fill();
    }
  }
  window.addEventListener('resize', () => { if (raf) size(); });
  return { start() { if (reduce || raf) return; size(); last = performance.now(); raf = requestAnimationFrame(frame); }, stop() { cancelAnimationFrame(raf); raf = 0; } };
})();
/* ---------- ภาพ ---------- */
function setBg(file, fx, blur) { // blur = ความเบลอเป็นพิกเซล (เช่น 7) ให้ภาพคมๆ ดูเบลอนุ่มเหมือนฉากอื่น
  V.bg = file; V.bgBlur = blur || 0;
  const el = $('bg'); el.classList.add('fade');
  setTimeout(() => {
    el.style.backgroundImage = file ? `url("assets/bg/${file}")` : 'none';
    el.style.filter = blur ? `blur(${blur}px) brightness(1.04)` : ''; el.style.transform = blur ? 'scale(1.05)' : ''; // ขยายนิดหน่อยกันขอบภาพโปร่งตอนเบลอ
    el.classList.remove('fade');
    if (fx === 'wake') { el.classList.remove('wake'); void el.offsetWidth; el.classList.add('wake'); el.onanimationend = () => el.classList.remove('wake'); } // เอฟเฟคลืมตาตื่นนอน
  }, 200);
}
/* จัดตำแหน่งตัวละคร
   - 1–2 ตัว: อยู่ตามตำแหน่งที่ขอ (left / center / right) เหมือนเดิม · ถ้าขอซ้ำกัน ตัวหลังถูกขยับไปตำแหน่งว่างถัดไป (ขวา → กลาง → ซ้าย)
   - 3 ตัวขึ้นไป: ตัวที่เข้ามาใหม่ยืนเรียงข้างกัน ทุกตัวคงอยู่ในฉาก (ไม่มีใครถูกเอาออก) กระจายเท่าๆ กันตั้งแต่ซ้ายไปขวา เรียงตามตำแหน่งที่ขอ */
const POS_RANK = { left: 0, center: 1, right: 2 };
const POS_FALLBACK = { left: ['left', 'center', 'right'], center: ['center', 'left', 'right'], right: ['right', 'center', 'left'] };
function drawChars() {
  const list = Object.entries(V.chars), n = list.length, used = new Set();
  const html = (id, c, pos, left) => `<div class="char ${c.img ? '' : 'ph'}" data-pos="${pos}" data-name="${c.name || ''}" style="${left != null ? `left:${left}%;` : ''}${c.img ? `background-image:url('assets/chars/${c.img}')` : ''}">${c.img ? '' : (c.name || id)}</div>`;
  if (n >= 3) {
    const sorted = list.map((x, i) => ({ x, i })).sort((p, q) => (POS_RANK[p.x[1].pos || 'center'] - POS_RANK[q.x[1].pos || 'center']) || (p.i - q.i)).map(o => o.x);
    const step = n === 3 ? 30 : 24, start = 50 - step * (n - 1) / 2; // 3 ตัว: 20 / 50 / 80% · 4 ตัว: 14 / 38 / 62 / 86%
    $('chars').innerHTML = sorted.map(([id, c], i) => html(id, c, 'center', start + step * i)).join('');
    return;
  }
  $('chars').innerHTML = list.map(([id, c]) => {
    const want = c.pos || 'center', pos = (POS_FALLBACK[want] || [want]).find(p => !used.has(p)) || want; used.add(pos);
    return html(id, c, pos, null);
  }).join('');
}
/* ---------- ข้อความ (พิมพ์ทีละตัว คลิกเพื่อข้าม/ไปต่อ) ---------- */
function say(name, text) {
  name = fill(name); text = fill(text);
  V.log.push({ n: name, t: text }); // เก็บไว้ให้ปุ่ม Log ย้อนอ่าน
  return new Promise(res => {
    $('name').textContent = name || '';
    const t = $('text'); t.classList.toggle('narr', !name); t.textContent = '';
    $('next').style.visibility = 'hidden';
    // ไฮไลต์ตัวที่กำลังพูด (ตัวอื่นหม่นลง) — เฉพาะเมื่อชื่อผู้พูดตรงกับตัวละครบนจอ
    const els = Array.from(document.querySelectorAll('#chars .char')), match = name && els.some(e => e.dataset.name === name);
    els.forEach(e => e.classList.toggle('dim', !!match && e.dataset.name !== name));
    const chars = [...text]; let i = 0;
    const done = () => { clearInterval(V.typing); V.typing = null; t.textContent = text; $('next').style.visibility = 'visible'; V.waiting = res; };
    V.typing = setInterval(() => { t.textContent += chars[i++]; if (i >= chars.length) done(); }, 28);
    V.skipTyping = done;
  });
}
function advance() {
  if (V.logOpen) return; // เปิด Log อยู่ ไม่เดินเรื่อง
  if (!$('card').classList.contains('hidden')) return $('card').click(); // การ์ดหัวข้อ: คลิก/Space = ข้าม
  if (V.typing) return V.skipTyping();      // กำลังพิมพ์ → แสดงข้อความเต็มทันที
  if (V.waiting) { const r = V.waiting; V.waiting = null; r(); }
}

/* ---------- การ์ดหัวข้อ (เช่น "ปีแห่งพันธะที่ 2158") ---------- */
function card(lines, ms) {
  return new Promise(res => {
    const el = $('card'); let finished = false;
    el.innerHTML = lines.map((l, i) => `<div class="${i ? 'c-sub' : 'c-main'}">${fill(l)}</div>`).join('');
    V.log.push({ n: '', t: lines.map(fill).join(' · '), k: 'card' });
    el.classList.remove('hidden'); void el.offsetWidth; el.classList.add('show');
    const done = () => {
      if (finished) return; finished = true; clearTimeout(timer); el.onclick = null;
      el.classList.remove('show'); setTimeout(() => { el.classList.add('hidden'); res(); }, 500);
    };
    const timer = setTimeout(done, ms || 3200);
    el.onclick = done;
  });
}

/* ---------- ตัวเลือก ---------- */
function choose(options) {
  return new Promise(res => {
    const box = $('choices'); box.innerHTML = '';
    options.forEach(o => {
      if (o.if && !V.flags[o.if]) return;      // ซ่อนตัวเลือกที่เงื่อนไข flag ยังไม่ผ่าน
      const b = document.createElement('button'); b.className = 'vbtn'; b.textContent = fill(o.text);
      b.onclick = () => { box.classList.add('hidden'); V.log.push({ n: '', t: '▶ ' + fill(o.text), k: 'choice' }); res(o); };
      box.appendChild(b);
    });
    box.classList.remove('hidden');
  });
}

/* ---------- ดวลการ์ด (จุดเชื่อมกับเกมการ์ด) ----------
   ถ้ามี window.FVN_startBattle(config) → เรียกใช้และรอผล 'win' | 'lose' | 'draw'
   ถ้ายังไม่มี → ให้เลือกผลเองไปก่อน (ตัวจำลอง) */
async function battle(cfg) {
  if (typeof window.FVN_startBattle === 'function') return await window.FVN_startBattle(cfg);
  const o = await choose([{ text: `⚔️ [ตัวจำลองดวล] ชนะ — ${cfg.opponent || 'คู่ต่อสู้'}`, r: 'win' }, { text: '💀 [ตัวจำลองดวล] แพ้', r: 'lose' }]);
  return o.r;
}

/* ---------- ประมวลผล step ---------- */
async function run(tok) {
  while (tok === V.tok) {
    const scene = STORY.scenes[V.label];
    if (!scene) { toast(`ไม่พบฉาก "${V.label}"`); return; }
    if (V.idx >= scene.length) { toast('จบฉาก (ไม่มี goto/end)'); return; }
    const s = scene[V.idx++];
    if (s.card) { await card(s.card, s.ms); if (tok !== V.tok) return; }
    if (s.set) Object.assign(V.flags, s.set);
    if (s.bg !== undefined) setBg(s.bg, s.fx, s.blur);
    if (s.show) { V.chars[s.show.id] = { img: s.show.img, pos: s.show.pos, name: s.show.name }; drawChars(); }
    if (s.hide) { delete V.chars[s.hide]; drawChars(); }
    if (s.clear) { V.chars = {}; drawChars(); }
    if (s.text !== undefined) { await say(s.say, s.text); if (tok !== V.tok) return; }
    if (s.choice) { const o = await choose(s.choice); if (tok !== V.tok) return; if (o.set) Object.assign(V.flags, o.set); if (o.goto) { V.label = o.goto; V.idx = 0; } }
    if (s.if) { if (V.flags[s.if.flag]) { V.label = s.if.goto; V.idx = 0; } }
    if (s.battle) { const r = await battle(s.battle); if (tok !== V.tok) return; V.label = s.battle[r] || s.battle.win; V.idx = 0; }
    if (s.goto) { V.label = s.goto; V.idx = 0; }
    if (s.end) { await say('', s.end === true ? '— จบ —' : s.end); if (tok !== V.tok) return; finishChapter(); return; }
  }
}

/* ---------- เริ่ม / จบตอน / กลับหน้าเลือกตอน ---------- */
function startChapter(id, from) {
  const ch = chapterOf(id); if (!ch) return;
  const d = from || { chapter: id, label: ch.start, idx: 0, flags: {}, bg: '', chars: {} };
  $('chtitle').textContent = ch.tag + ' · ' + ch.title; // ชื่อตอนบนแถบดำซ้าย
  DB.progress.played[id] = true; persist();
  const tok = ++V.tok;
  Object.assign(V, { chapter: id, label: d.label, idx: d.idx, flags: d.flags || {}, bg: '', chars: d.chars || {}, waiting: null, log: (d.log || []).slice(), logOpen: false });
  $('logpanel').classList.add('hidden');
  clearInterval(V.typing); V.typing = null;
  $('hub').classList.add('hidden'); $('stage').classList.remove('hidden'); $('choices').classList.add('hidden'); $('card').classList.add('hidden');
  const st = $('stage'); st.classList.remove('cine'); void st.offsetWidth; st.classList.add('cine'); // แถบดำสไลด์เข้าทุกครั้งที่เริ่มตอน
  Dust.start();
  $('text').textContent = ''; $('name').textContent = '';
  setBg(d.bg || '', null, d.bgBlur); drawChars(); run(tok);
}
function finishChapter() {
  const ch = chapterOf(V.chapter);
  DB.progress.cleared[V.chapter] = true; persist();
  showHub(); if (ch) toast(`ผ่าน ${ch.tag} แล้ว`);
}
function showHub() {
  Dust.stop();
  V.logOpen = false; $('logpanel').classList.add('hidden');
  V.tok++; clearInterval(V.typing); V.typing = null; V.waiting = null; // ยกเลิกตอนที่กำลังเล่นอยู่
  $('stage').classList.add('hidden'); $('stage').classList.remove('cine'); $('hub').classList.remove('hidden'); $('card').classList.add('hidden');
  renderHub();
}

/* ---------- หน้าเลือกตอน (hub) ---------- */
const nextChapter = () => STORY.chapters.find(c => !DB.progress.cleared[c.id]);
function renderHub() {
  const chs = STORY.chapters, cl = DB.progress.cleared, pl = DB.progress.played;
  const done = chs.filter(c => cl[c.id]).length, next = nextChapter();
  $('era').textContent = STORY.era || '';
  $('book-title').textContent = STORY.book.title; $('panel-title').textContent = STORY.book.title;
  $('panel-note').textContent = `ทั้งหมด ${chs.length} ตอน (รวม Prologue) · เลือกเล่นตอนไหนก็ได้`;
  $('book-new').classList.toggle('hidden', Object.keys(pl).length > 0);
  $('chapters').innerHTML = chs.map(c => {
    const st = cl[c.id] ? '<span class="st clear">ผ่านแล้ว</span>' : pl[c.id] ? '<span class="st">ยังไม่จบ</span>' : '<span class="st new">NEW!</span>';
    return `<button class="tile ${cl[c.id] ? 'cleared' : ''}" data-id="${c.id}" type="button">
      <span class="no">.${c.no}</span>${st}<span class="tag">${c.tag}</span><span class="ttl">${c.title}</span></button>`;
  }).join('');
  $('bar').style.width = (chs.length ? done / chs.length * 100 : 0) + '%';
  $('prog-text').textContent = `ผ่านแล้ว ${done}/${chs.length} ตอน`;
  $('next-info').textContent = next ? `ตอนถัดไป: ${next.tag} · ${next.title}` : 'อ่านจบทุกตอนแล้ว';
  $('btn-continue').textContent = next ? '▶ เล่นต่อ' : '↺ เล่นตอนล่าสุดอีกครั้ง';
  $('btn-loadsave').disabled = !validSave();
}

/* ---------- Log: ย้อนอ่านสิ่งที่ตัวละครพูดไปแล้ว ---------- */
function openLog() {
  const box = $('logbody');
  box.innerHTML = V.log.length ? V.log.map(e => `<div class="lg ${e.k || ''}">${e.n ? `<b>${e.n}</b>` : ''}<span class="${e.n ? '' : 'narr'}">${e.t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</span></div>`).join('') : '<p class="lg-empty">ยังไม่มีบทสนทนา</p>';
  V.logOpen = true; $('logpanel').classList.remove('hidden'); box.scrollTop = box.scrollHeight;
}
function closeLog() { V.logOpen = false; $('logpanel').classList.add('hidden'); }
const toggleLog = () => (V.logOpen ? closeLog() : openLog());

/* ---------- ปุ่มต่างๆ ---------- */
$('chapters').onclick = e => { const t = e.target.closest('.tile'); if (t) startChapter(t.dataset.id); };
$('btn-continue').onclick = () => { const c = nextChapter() || STORY.chapters[STORY.chapters.length - 1]; if (c) startChapter(c.id); };
$('btn-loadsave').onclick = () => { if (validSave()) startChapter(DB.save.chapter, DB.save); };
$('btn-save').onclick = e => { e.stopPropagation(); DB.save = snapshot(); toast(persist() ? 'เซฟแล้ว' : 'เซฟไม่ได้ (เบราว์เซอร์บล็อกที่เก็บข้อมูล)'); };
$('btn-load').onclick = e => { e.stopPropagation(); if (validSave()) startChapter(DB.save.chapter, DB.save); else toast('ยังไม่มีเซฟ'); };
$('btn-menu').onclick = e => { e.stopPropagation(); showHub(); };
$('btn-log').onclick = e => { e.stopPropagation(); toggleLog(); };
$('log-close').onclick = closeLog;
$('logpanel').onclick = e => { if (e.target === $('logpanel')) closeLog(); };
$('dialog').onclick = advance;
document.addEventListener('keydown', e => {
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!$('stage').classList.contains('hidden')) advance(); }
  if (!$('stage').classList.contains('hidden') && (e.key === 'l' || e.key === 'L')) toggleLog();
  if (e.key === 'Escape' && !$('stage').classList.contains('hidden')) { if (V.logOpen) closeLog(); else showHub(); }
});
showHub();
