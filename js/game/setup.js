'use strict';
/* เริ่มเกม · เลือกเด็ค · เริ่มเทิร์น · เลือกเทพ · Mulligan */
/* ===== เริ่มเกม ===== */
function init() {
  clearInterval(pt.iv); pt.key = null; fxReset();
  $('log').innerHTML = '';
  S = { turn: 1, phase: 0, side: 'p', busy: true, over: false, inf: { p: 15, b: 15 },
        p: side(), b: side(), ch: randCard(), mode: null, pending: null, burn: false, sel: [],
        played: { p: [], b: [] }, botEn: false, first: Math.random() < 0.5 ? 'p' : 'b', // สุ่มว่าใครเล่นก่อน (เทิร์นถัดไปสลับกัน)
        botStyle: { aggr: 0.8 + Math.random() * 0.5, cau: 0.8 + Math.random() * 0.5, greed: Math.random() } }; // นิสัยบอทประจำเกม: ดุ / ระวัง / ชอบลงฮีโร่
  $('end-modal').classList.add('hidden');
  render();
  pickGodsSimul((key, bkey) => {
    S.p.gods = [mkGod(key)]; S.b.gods = [mkGod(bkey)];
    log(`ผู้เล่นได้ ${GOD[key].n} | บอทได้ ${GOD[pk('b')].n}`);
    chooseDeck(beginTurn);
  });
}

/* ===== เลือกเด็คฮีโร่ 8 ใบ (มีเวลานับถอยหลังก่อนเริ่มเกม) ===== */
let deckTimer = null;
// บอทเลือกเด็ค: ให้คะแนนฮีโร่ + สุ่มรบกวน + นิสัยประจำเกม (ชอบใบแพงหรือถูก) → ไม่ซ้ำกันทุกเกม
function botDeck() {
  const st = S.botStyle;
  const w = { knight: 10, apprentice: 8, medic: 6, guardian: 9, stalker: 8, archer: 11, bard: 7, thief: 9, trickster: 8, mage: 9, paladin: 10, dragon: 12,
    messenger: 9, torchbearer: 9, cutpurse: 7, priest: 9, duelist: 10, ranger: 9, quake: 10, moon: 9, griffin: 11, commander: 11, king: 9, alchemist: 8 };
  return Object.keys(HERO).map(k => ({ k, s: jit(w[k] * (1 + (HERO[k].cost - 2) * 0.12 * (st.greed - 0.5)), 0.6) }))
    .sort((a, b) => b.s - a.s).slice(0, DECK_SIZE).map(x => x.k);
}
function chooseDeck(cb) {
  const st = S, sel = [], bot = botDeck(); let left = DECK_TIME, botN = 0, done = false;
  const draw = () => {
    const full = sel.length >= DECK_SIZE;
    $('deck-need').textContent = DECK_SIZE; $('deck-timer').textContent = left; $('deck-timer').classList.toggle('low', left <= 10);
    $('deck-count').textContent = `${sel.length}/${DECK_SIZE}`; $('deck-count-b').textContent = `${botN}/${DECK_SIZE}`;
    $('deck-slots-p').innerHTML = Array.from({ length: DECK_SIZE }, (_, i) => sel[i]
      ? `<div class="dslot on" data-k="${sel[i]}" title="คลิกเพื่อเอาออก">${HERO[sel[i]].i}</div>` : '<div class="dslot"></div>').join('');
    $('deck-slots-b').innerHTML = Array.from({ length: DECK_SIZE }, (_, i) => `<div class="dslot foe ${i < botN ? 'on' : ''}">${i < botN ? '?' : ''}</div>`).join('');
    $('deck-list').innerHTML = Object.keys(HERO).map(k => {
      const h = HERO[k], p = sel.includes(k);
      return `<div class="unit ${p ? 'picked' : ''} ${full ? 'full' : ''}" data-k="${k}"><span class="cost">⚡${h.cost}</span>
        <div class="icon">${h.i}</div><div class="name">${h.n}</div>
        <div class="pips">${'●'.repeat(HERO_E0)}${'○'.repeat(5 - HERO_E0)}</div><div class="tag">ค่าอัญเชิญ ${h.cost}E</div></div>`;
    }).join('');
    $('deck-go').disabled = !full;
  };
  const finish = () => {
    if (done) return; done = true; clearInterval(deckTimer);
    const rest = Object.keys(HERO).filter(k => !sel.includes(k));
    while (sel.length < DECK_SIZE) sel.push(rest.splice(Math.floor(Math.random() * rest.length), 1)[0]); // หมดเวลา → สุ่มที่เหลือ
    S.p.deck = sel.slice(); S.b.deck = bot;
    $('deck-modal').classList.add('hidden'); hideTip();
    log(`เด็คฮีโร่ผู้เล่น: ${S.p.deck.map(k => HERO[k].n).join(', ')}`);
    log('บอทเลือกเด็คฮีโร่ครบ 8 ใบแล้ว (ซ่อนไว้)');
    cb();
  };
  $('deck-list').onclick = e => {
    if (holdShown) { holdShown = false; return; }
    const el = e.target.closest('.unit'); if (!el) return;
    const k = el.dataset.k, i = sel.indexOf(k);
    if (i >= 0) sel.splice(i, 1); else if (sel.length < DECK_SIZE) sel.push(k);
    draw();
  };
  $('deck-slots-p').onclick = e => { const el = e.target.closest('.dslot.on'); if (el) { sel.splice(sel.indexOf(el.dataset.k), 1); draw(); } };
  $('deck-rand').onclick = () => {
    sel.length = 0; const a = Object.keys(HERO);
    while (sel.length < DECK_SIZE) sel.push(a.splice(Math.floor(Math.random() * a.length), 1)[0]);
    draw();
  };
  $('deck-go').onclick = finish;
  clearInterval(deckTimer); draw(); $('deck-modal').classList.remove('hidden');
  deckTimer = setInterval(() => {
    if (S !== st) return clearInterval(deckTimer);
    if (paused()) return;
    left--; if (botN < DECK_SIZE && Math.random() < 0.3) botN++; // บอท "กำลังเลือก" (แสดงความคืบหน้าเฉยๆ)
    if (left <= 0) return finish();
    draw();
  }, 1000);
}

/* ===== เริ่มเทิร์น: Start Phase (จั่วทั้ง 2 ฝั่ง) → Energy Phase (ทิ้งการ์ดรับ Energy ทั้ง 2 ฝั่ง) ===== */
async function beginTurn() {
  const st = S;
  S.busy = true; S.side = 'p'; S.phase = 0; S.botEn = false;
  S.ch = randCard(); S.mode = null; S.pending = null; S.burn = false; S.sel = []; S.arm = null;
  S.played = { p: [], b: [] };
  if (S.turn > 1) S.first = opp(S.first); // เทิร์นถัดไปสลับผู้เล่นคนแรก
  log(`══ เทิร์น ${S.turn} · Start Phase · ${who(S.first)}เล่นก่อน ══`);
  if (S.turn === 1) log('เทิร์นที่ 1: ทั้งสองฝ่ายชาร์จ Energy ใส่ศัตรู / พลิกฝั่งไม่ได้ ใช้ตั้งหลักก่อน');
  startTurn('p'); startTurn('b');
  render();
  if (S.turn === 1) { // มือเริ่มต้น: เลือกสุ่มใหม่ได้ 1 ครั้ง (บอทตัดสินใจพร้อมกัน)
    botMulligan();
    await mulligan();
    if (S !== st || S.over) return;
  } else if (S.p.drawn || S.b.drawn) { // ต้นเทิร์นอื่นๆ: สุ่มใหม่เฉพาะใบที่เพิ่งจั่ว ก่อนเห็นโจทย์ (10 วิ)
    botTurnMull();
    if (S.p.drawn) { await turnMulligan(); if (S !== st || S.over) return; }
  }
  log(`โจทย์วงเวทย์เทิร์นนี้: ${GOD[S.ch.color].c} ${SYM[S.ch.pos]}`);
  await sleep(1000);
  if (S !== st || S.over) return;
  S.phase = 1; S.busy = false; render(); // Energy Phase: ผู้เล่นกับบอททิ้งการ์ดพร้อมกัน
  botEnergy();
}

const godCardHTML = k => `<div class="unit god ${k}" data-k="${k}" data-god="1">${ORN}<div class="icon">${GOD[k].i}</div><div class="name">${GOD[k].n}</div>
      <div class="pips">●●●●●</div><div class="tag">สาย${GOD[k].c}</div></div>`;
/* เลือกเทพตอนเริ่มเกม: การ์ดคว่ำ 4 ใบ (สลับตำแหน่งสุ่มทุกเกม) · ผู้เล่นกับบอทเลือกพร้อมกัน
   ใบที่ถูกเลือกแล้วพลิกเปิด + ล็อก อีกฝ่ายเลือกซ้ำไม่ได้ · บอทเลือกช้า-เร็วสุ่มต่างกันทุกเกม · จบเมื่อเลือกครบทั้งสองฝ่าย */
let godPickTimers = [];
function pickGodsSimul(cb) {
  godPickTimers.forEach(t => { clearTimeout(t); clearInterval(t); }); godPickTimers = [];
  const st = S, order = FACTS.slice().sort(() => Math.random() - 0.5); // ตำแหน่ง → เทพ (ผู้เล่นมองไม่เห็น)
  const taken = {}; let pPick = null, bPick = null, left = 30;
  const botDelay = 800 + Math.pow(Math.random(), 2) * 9000; // เร็วสุด ~0.8 วิ ช้าสุด ~10 วิ (ส่วนใหญ่ค่อนมาทางเร็ว-กลาง)
  const title = $('god-modal-title'), hint = document.querySelector('#god-modal .modal-hint');
  const setTitle = () => { title.textContent = 'เลือกเทพประจำตัว' + (pPick === null ? ` · ⏱ ${left}` : ''); };
  hint.textContent = 'การ์ดทุกใบคว่ำอยู่ — เลือกพร้อมกับศัตรู ใบที่ถูกเลือกแล้วจะเลือกซ้ำไม่ได้';
  $('god-list').innerHTML = order.map((_, i) =>
    `<div class="gcard" data-i="${i}"><div class="gc-inner"><div class="gc-back">✦</div><div class="gc-front"></div></div><span class="gc-owner"></span></div>`).join('');
  $('god-modal').classList.remove('hidden'); setTitle();
  const reveal = (i, s) => {
    taken[i] = s;
    const el = $('god-list').children[i];
    el.querySelector('.gc-front').innerHTML = godCardHTML(order[i]); // ใส่หน้าการ์ดตอนเปิดเท่านั้น (ใบที่ยังคว่ำไม่มีข้อมูลเทพใน DOM)
    el.querySelector('.gc-owner').textContent = s === 'p' ? 'ผู้เล่น' : 'ศัตรู';
    el.classList.add('taken', s === 'p' ? 'mine' : 'foe');
    void el.offsetWidth; el.classList.add('flip');
  };
  const free = () => order.map((_, i) => i).filter(i => !(i in taken));
  const check = () => {
    if (pPick !== null) hint.textContent = bPick === null ? 'รอศัตรูเลือกเทพ...' : 'ทั้งสองฝ่ายเลือกเทพแล้ว';
    if (pPick === null || bPick === null) return;
    godPickTimers.push(setTimeout(() => {
      if (S !== st) return;
      $('god-modal').classList.add('hidden'); cb(order[pPick], order[bPick]);
    }, 1700)); // รอให้ดูการ์ดที่พลิกครู่หนึ่งก่อนปิดหน้าต่าง
  };
  const playerPick = i => { if (pPick !== null || i in taken) return; pPick = i; reveal(i, 'p'); setTitle(); check(); };
  $('god-list').onclick = e => {
    if (holdShown) { holdShown = false; return; }
    const el = e.target.closest('.gcard'); if (el) playerPick(+el.dataset.i);
  };
  godPickTimers.push(setTimeout(() => { // บอทเลือก (ไม่รู้ว่าใบไหนคืออะไรเหมือนกัน → สุ่มจากใบที่ยังว่าง)
    if (S !== st || bPick !== null) return;
    const f = free(); if (!f.length) return;
    bPick = rnd(f); reveal(bPick, 'b'); check();
  }, botDelay));
  godPickTimers.push(setInterval(() => { // หมดเวลา → สุ่มให้ผู้เล่น
    if (S !== st || pPick !== null || paused()) return;
    left--; setTitle();
    if (left <= 0) { const f = free(); if (f.length) playerPick(rnd(f)); }
  }, 1000));
}
function pickGod(title, cb) {
  $('god-modal-title').textContent = title;
  document.querySelector('#god-modal .modal-hint').textContent = 'กดค้างที่การ์ดเพื่ออ่านความสามารถ · คลิกเพื่อเลือก';
  $('god-list').innerHTML = FACTS.map(godCardHTML).join('');
  $('god-modal').classList.remove('hidden');
  $('god-list').onclick = e => {
    if (holdShown) { holdShown = false; return; } // กดค้างอ่านสกิล ไม่นับเป็นการเลือก
    const el = e.target.closest('.unit'); if (!el) return;
    $('god-modal').classList.add('hidden'); cb(el.dataset.k);
  };
}

/* ===== มือเริ่มต้น: สุ่มใหม่ (Mulligan) — ครั้งเดียวตอนเริ่มเกม ===== */
function redraw(s, idx) {
  idx.forEach(i => { S[s].hand[i] = randCard(); });
  if (idx.length) log(`${who(s)}สุ่มการ์ดใหม่ ${idx.length} ใบจากมือเริ่มต้น`, tag(s));
  else log(`${who(s)}เก็บมือเริ่มต้นไว้ทั้งหมด`, tag(s));
}
// บอท: เก็บแกนกลางไว้เสมอ · สุ่มใหม่ใบซ้ำ/สีที่มีเกิน 2 ใบ (อยากมีหลายสีให้ตรงโจทย์ง่าย) + บางทีสุ่มเพิ่มแบบไม่มีเหตุผล
function botMulligan() {
  const h = S.b.hand, cnt = {}, idx = [];
  h.forEach((c, i) => {
    if (c.pos === 'c') return;
    cnt[c.color] = (cnt[c.color] || 0) + 1;
    const dup = h.some((d, j) => j < i && d.color === c.color && d.pos === c.pos);
    if (dup || cnt[c.color] > 2 || Math.random() < 0.1) idx.push(i);
  });
  redraw('b', idx.slice(0, 3));
}
// สุ่มการ์ดใหม่ต้นเทิร์น: เห็นมือทั้งหมดแต่คลิกสุ่มใหม่ได้เฉพาะใบที่เพิ่งจั่ว (ติดป้าย "ใหม่") · ยังไม่เห็นโจทย์ · 10 วิ หมดเวลา = เก็บไว้ตามที่เลือก
function turnMulligan() {
  return new Promise(res => {
    const st = S, hand = S.p.hand, n = S.p.drawn, first = hand.length - n, sel = new Set();
    $('mull-title').textContent = 'สุ่มการ์ดใหม่ที่เพิ่งจั่ว (ยังไม่เห็นโจทย์)';
    $('mull-hint').textContent = 'คลิกใบที่ติดป้าย "ใหม่" เพื่อเลือกสุ่มใหม่ (คลิกซ้ำเพื่อยกเลิก) · ใบเดิมที่ถือไว้เปลี่ยนไม่ได้ · สุ่มใหม่ได้ครั้งเดียวต่อใบ';
    $('mull-list').innerHTML = hand.map((c, i) =>
      `<div class="mc flip ${i >= first ? 'fresh' : 'kept'}" data-i="${i}"><div class="gc-inner"><div class="gc-back">✦</div>
        <div class="gc-front"><div class="magic-card ${c.color}">${cardHTML(c)}</div></div></div></div>`).join('');
    const upd = () => { $('mull-go').textContent = sel.size ? `สุ่มใหม่ ${sel.size} ใบ ▶` : 'เก็บไว้ทั้งหมด ▶'; };
    let left = TURN_MULL_TIME, iv = null;
    const done = () => {
      clearInterval(iv); $('mull-list').onclick = null;
      const idx = [...sel]; idx.forEach(i => { hand[i] = randCard(); });
      log(idx.length ? `ผู้เล่นสุ่มการ์ดใหม่ ${idx.length} ใบ (จากที่เพิ่งจั่ว)` : 'ผู้เล่นเก็บการ์ดที่จั่วไว้ทั้งหมด', 'me');
      $('mull-modal').classList.add('hidden'); render(); res();
    };
    $('mull-list').onclick = e => {
      const el = e.target.closest('.mc.fresh'); if (!el) return;
      const i = +el.dataset.i;
      sel.has(i) ? sel.delete(i) : sel.add(i);
      el.querySelector('.magic-card').classList.toggle('redraw', sel.has(i)); upd();
    };
    $('mull-go').onclick = done; $('mull-go').disabled = false;
    upd(); $('mull-timer').textContent = `⏱ ${left}`;
    $('mull-modal').classList.remove('hidden');
    iv = setInterval(() => {
      if (S !== st || S.over) { clearInterval(iv); return; }
      if (paused()) return; left--; $('mull-timer').textContent = `⏱ ${left}`;
      if (left <= 0) done();
    }, 1000);
  });
}
function mulligan() { // การ์ดคว่ำอยู่ก่อน แล้วพลิกเปิดทีละใบ → ค่อยให้เลือกสุ่มใหม่ + เริ่มนับเวลา
  return new Promise(res => {
    $('mull-title').textContent = 'เลือกการ์ดที่ต้องการ "สุ่มใหม่" จากมือเริ่มต้น';
    $('mull-hint').textContent = 'คลิกการ์ดเพื่อเลือกสุ่มใหม่ (คลิกซ้ำเพื่อยกเลิก) · สุ่มใหม่ได้ครั้งเดียวตอนเริ่มเกม';
    const sel = new Set(), shown = new Set(), st = S;
    const hand = S.p.hand;
    $('mull-list').innerHTML = hand.map((c, i) =>
      `<div class="mc" data-i="${i}"><div class="gc-inner"><div class="gc-back">✦</div>
        <div class="gc-front"><div class="magic-card ${c.color}">${cardHTML(c)}</div></div></div></div>`).join('');
    const upd = () => { $('mull-go').textContent = sel.size ? `สุ่มใหม่ ${sel.size} ใบ ▶` : 'เก็บไว้ทั้งหมด ▶'; };
    $('mull-list').onclick = e => {
      const el = e.target.closest('.mc'); if (!el) return;
      const i = +el.dataset.i; if (!shown.has(i)) return; // ใบที่ยังไม่พลิกเลือกไม่ได้
      sel.has(i) ? sel.delete(i) : sel.add(i);
      el.querySelector('.magic-card').classList.toggle('redraw', sel.has(i)); upd();
    };
    let left = 20, iv = null; // หมดเวลา = ยืนยันตามที่เลือกไว้ตอนนั้น (เริ่มนับหลังพลิกครบ)
    $('mull-go').onclick = () => {
      clearInterval(iv); timers.forEach(clearTimeout);
      redraw('p', [...sel]); $('mull-modal').classList.add('hidden'); render(); res();
    };
    const timers = [];
    upd(); $('mull-go').disabled = true; $('mull-timer').textContent = '';
    $('mull-modal').classList.remove('hidden');
    hand.forEach((_, i) => timers.push(setTimeout(() => { // พลิกเปิดทีละใบ
      const el = $('mull-list').children[i]; if (!el) return;
      el.classList.add('flip'); shown.add(i);
    }, 450 + i * 330)));
    timers.push(setTimeout(() => {
      if (S !== st) return;
      $('mull-go').disabled = false; $('mull-timer').textContent = `⏱ ${left}`;
      iv = setInterval(() => { if (paused()) return; left--; $('mull-timer').textContent = `⏱ ${left}`; if (left <= 0) $('mull-go').onclick(); }, 1000);
    }, 450 + hand.length * 330 + 500));
  });
}
