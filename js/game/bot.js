'use strict';
/* AI บอท */
/* ===== AI บอท =====
   หมายเหตุ: เมื่อเพิ่ม/แก้ระบบเกมใหม่ (ฮีโร่ สกิล กติกา) ต้องอัปเดตบอทให้ใช้ระบบนั้นได้ด้วยเสมอ */
// สนามเต็ม 3 ช่อง + มีฮีโร่ใกล้โดนพลิกฝั่ง (Energy ≤ 1, ไม่ใช่ตัวที่เพิ่งลงสนาม) → สลายเพื่อเปิดช่อง/เก็บ Energy
function botDissolve() {
  const me = S.b;
  if (!canDissolve('b') || me.heroes.length < 3) return false;
  const w = me.heroes.filter(h => !h.sick && h.energy <= 1).sort((a, b) => a.energy - b.energy)[0];
  return w ? dissolve('b', w) : false;
}
/* --- ตัวช่วยของบอท ---
   บอทตัดสินใจแบบ "ให้คะแนนทุกตัวเลือก + สุ่มรบกวน + นิสัยประจำเกม (S.botStyle)" แทนกฎตายตัว
   จึงเดาทางยาก และเล่นต่างกันในแต่ละเกม (ดุ/ระวัง/ชอบเก็บของ) */
const jit = (v, amp = 0.3) => v * (1 + (Math.random() - 0.5) * 2 * amp) + Math.random() * 2;
// Energy ที่ต้องใช้เพื่อ "ชาร์จใส่จนเหลือ 0 แล้วพลิก" ยูนิต t = จำนวนครั้งที่ชาร์จใส่ (เท่ากับ Energy ของมัน) + 1
const planCost = t => t.energy + 1;
// สุ่มการ์ดใหม่ต้นเทิร์นของบอท (มองไม่เห็นโจทย์): เปลี่ยนใบที่เพิ่งจั่วถ้าสีซ้ำกับใบอื่นในมือ เพื่อให้มือมีหลายสี ตรงโจทย์ง่ายขึ้น
function botTurnMull() {
  const me = S.b, n = me.drawn || 0; if (!n) return;
  const cnt = {}; me.hand.forEach(c => { cnt[c.color] = (cnt[c.color] || 0) + 1; });
  let changed = 0;
  for (let i = me.hand.length - n; i < me.hand.length; i++) {
    const c = me.hand[i];
    if (c.pos !== 'c' && cnt[c.color] > 1) { cnt[c.color]--; me.hand[i] = randCard(); cnt[me.hand[i].color] = (cnt[me.hand[i].color] || 0) + 1; changed++; }
  }
  log(changed ? `บอทสุ่มการ์ดใหม่ ${changed} ใบ` : 'บอทเก็บการ์ดที่จั่วไว้ทั้งหมด', 'bot');
}
// Energy Phase ของบอท: ทิ้งการ์ดรับ Energy "พร้อมกับผู้เล่น" (เริ่มทันทีที่เข้า Energy Phase)
async function botEnergy() {
  const st = S, me = S.b, skip = new Set();
  S.botEn = true; render();
  await think(500, 1200);
  for (let g = 0; g < 10 && S === st && !S.over; g++) {
    // ให้คะแนนการ์ดที่เล่นได้ (ตรงสีโจทย์ หรือแกนกลาง): ตรงตำแหน่งด้วยได้ +2 / เติมช่องแท่นที่ยังขาดมีค่า / แกนกลางเก็บไว้เป็นไวลด์การ์ดได้
    let best = -1, bs = -1e9;
    me.hand.forEach((c, i) => {
      if (skip.has(c) || !(c.pos === 'c' || c.color === S.ch.color)) return;
      let sc = 1 + (c.color === S.ch.color && c.pos === S.ch.pos ? 6 : 0) + (!me.awakened && !me.altar.includes(c.pos) ? 3 : 0);
      if (c.pos === 'c') sc += me.altar.includes('c') || me.awakened ? -2 : 2;
      sc = jit(sc, .5);
      if (sc > bs) { bs = sc; best = i; }
    });
    if (best < 0) break;
    const c = me.hand[best];
    if (c.pos === 'c' && !(c.color === S.ch.color && c.pos === S.ch.pos) && (me.awakened || me.altar.includes('c')) && Math.random() < 0.4) { skip.add(c); continue; } // เก็บไวลด์การ์ดไว้ก่อนบ้าง
    gain('b', best); render(); await think(800, 1700, .12);
  }
  if (S !== st) return;
  const dead = me.hand.map((c, i) => (c.color !== S.ch.color && c.pos !== 'c' ? i : -1)).filter(i => i >= 0);
  if (!S.over && me.e < 3 && dead.length >= 2 && Math.random() < 0.85) {
    dead.sort((a, b) => (me.awakened || me.altar.includes(me.hand[a].pos) ? 1 : 0) - (me.awakened || me.altar.includes(me.hand[b].pos) ? 1 : 0) + (Math.random() - 0.5)); // เผาใบที่เติมช่องแท่นก่อน
    burn('b', dead.slice(0, 2)); render(); await think(900, 1700, .1);
  }
  if (S !== st) return;
  S.botEn = false; render();
}
// เลือกฮีโร่ที่จะอัญเชิญ: ให้คะแนนตามสถานการณ์ + สุ่ม · บางครั้งเก็บ Energy ไว้พลิกแทน · คืน null = ไม่อัญเชิญ
function botPickHero() {
  const me = S.b, o = S.p, st = S.botStyle;
  if (me.heroes.length >= 3) return null;
  const reserve = Math.random() < 0.4 * st.cau ? 2 : 1;
  const opts = Object.keys(HERO).filter(k => me.deck.includes(k) && HERO[k].cost <= me.e - reserve && !me.heroes.some(x => x.key === k));
  if (!opts.length) return null;
  const theirs = [...o.gods, ...o.heroes];
  const canFlipNow = S.turn > 1 && me.heroes.length > 0 && theirs.some(t => planCost(t) <= me.e);
  if (canFlipNow && Math.random() < 0.65) return null; // มีจังหวะพลิกอยู่ → เก็บ Energy ไว้ก่อน
  const mine = [...me.gods, ...me.heroes], low = mine.filter(u => u.energy <= 2).length, eh = o.heroes.length;
  const g0 = me.gods[0], lowGod = !!g0 && g0.energy <= 3, foeUnits = [...o.gods, ...o.heroes].filter(x => x.energy > 0).length;
  const w = {
    messenger: me.heroes.length >= 2 ? 10 : 3, torchbearer: 10, cutpurse: 5, priest: lowGod ? 11 : 4,
    duelist: 11, ranger: 9, quake: foeUnits >= 1 ? 14 : 5, moon: 10, griffin: 13, commander: me.heroes.length >= 1 ? 13 : 7,
    king: me.heroes.length >= 2 ? 11 : 3, alchemist: 8,
    knight: 10, apprentice: me.hand.length <= 3 ? 11 : 5, medic: 4 + 3 * low, guardian: 7 + 3 * low,
    stalker: eh ? 8 + 3 * eh : 0, archer: 11, bard: me.heroes.length >= 2 ? 10 : 2, thief: 9,
    trickster: o.gods[0] && o.gods[0].energy > 0 ? 12 : 0,
    mage: eh >= 2 ? 15 : 3, paladin: me.gods[0] && me.gods[0].energy <= 3 ? 13 : 6, dragon: 13
  };
  const sc = opts.map(k => ({ k, s: jit((w[k] ?? 5) * (1 + 0.05 * HERO[k].cost), 0.4) * (0.8 + st.greed * 0.4) })).filter(x => x.s > 2).sort((a, b) => b.s - a.s);
  if (!sc.length) return null;
  return (sc.length > 1 && Math.random() < 0.25 ? sc[1] : sc[0]).k; // บางทีเลือกอันดับสอง
}
// ช่วงหลัก Energy Phase ของเทิร์นบอท (Pick Up Hero → Battle → End) — ทำก่อนหรือหลังผู้เล่นตามผลสุ่ม S.first
async function botMain() {
  S.busy = true; S.side = 'b'; S.phase = 2; render(); await think(900, 1800, .1);
  // Pick Up Hero Phase
  if (botDissolve()) { render(); await think(1100, 2200, .2); }
  for (let g = 0; g < 2 && !S.over; g++) {
    const k = botPickHero(); // ไม่อัญเชิญซ้ำตัวที่มีอยู่ (กรองในฟังก์ชัน)
    if (!k) break;
    summon('b', k); render(); await think(1200, 2600, .25);
  }
  // Battle Phase
  S.phase = 3; render();
  for (let n = 0; n < 14 && !S.over; n++) {
    if (!botAct()) break; await VFX.untilImpact(); render(); await think(1100, 2600, .2);
  }
  if (S.over) return;
  // End Phase
  S.phase = 4; endTurn('b'); render(); await think(800, 1500, 0);
}
// Battle Phase ของบอท: รวมทุกการกระทำที่ทำได้ → ให้คะแนน (+สุ่มรบกวน × นิสัยประจำเกม) → ทำอันที่คะแนนสูงสุด แล้วคิดใหม่ทุกครั้ง
function botAct() {
  const me = S.b, o = S.p, st = S.botStyle;
  if (botDissolve()) return true; // สนามเต็มและมีฮีโร่เหลือ 1 Energy → สลายก่อนโดนพลิกฝั่ง
  const mine = [...me.gods, ...me.heroes], theirs = [...o.gods, ...o.heroes];
  const cand = [];
  const foeE = o.e + 2; // คาดว่าผู้เล่นมี Energy เท่านี้ตอนมาโจมตีเรา
  const danger = u => foeE >= planCost(u); // ยูนิตเรากำลังเสี่ยงโดนพลิกไหม
  const lastOne = theirs.length === 1; // พลิกตัวสุดท้ายของผู้เล่น = ชนะทันที (กฎกวาดล้าง)

  if (S.turn > 1 && me.e >= 1) {
    for (const t of theirs) {
      const slotOK = t.type === 'god' || me.heroes.length < 3;
      if (t.energy <= 0) { // พลิกฝั่ง
        if (!slotOK) continue;
        cand.push({ sc: jit((t.type === 'god' ? 100 : 55) + (lastOne ? 500 : 0), .15), run: () => attack('b', t) });
      } else {
        const finish = slotOK && me.e >= planCost(t); // จบได้ในเทิร์นนี้ → ทุ่มชาร์จใส่ตัวนี้
        const sc = finish ? (t.type === 'god' ? 80 : 40) + (lastOne ? 300 : 0)
                          : (me.atkInf < ATK_INF_CAP ? 14 : 4) + (t.energy <= 2 ? 6 : 0) + (t.type === 'god' ? 3 : 0); // ชาร์จใส่เก็บแต้ม Influence (สูงสุด 3/เทิร์น)
        cand.push({ sc: jit(sc * st.aggr), run: () => attack('b', t) });
      }
    }
  }
  if (me.e >= 1) { // ชาร์จ: ไม่ได้แต้ม Influence จึงทำเมื่อจำเป็นเท่านั้น
    for (const u of mine) {
      if (u.energy >= 5) continue;
      const sc = danger(u) ? (u.type === 'god' ? 55 : 35) + (mine.length === 1 ? 30 : 0) : u.energy <= 2 ? 12 : 2;
      cand.push({ sc: jit(sc * st.cau), run: () => charge('b', u) });
    }
  }
  for (const g of me.gods) { // สกิลเทพ (เหลือ Energy ให้ตัวเองอย่างน้อย 1)
    if (g.energy < 2 || !godUsable('b', g)) continue;
    let tg = null;
    if (GOD[g.key].t === 'eu') { const c = godTargets('b', g).sort((x, y) => (g.key === 'destruction' ? x.energy - y.energy : y.energy - x.energy)); tg = c[0]; }
    const sc = g.key === 'creation' ? 9 : g.key === 'life' ? 7 + 4 * me.heroes.length : g.key === 'destruction' ? 14 : 11;
    cand.push({ sc: jit(sc), run: () => godSkill('b', g, tg) });
  }
  const base = { knight: 14, paladin: 14, apprentice: 8, medic: 9, guardian: 12, stalker: 15, archer: 16, bard: 11, thief: 15, mage: 20, dragon: 22,
    messenger: 12, torchbearer: 10, cutpurse: 8, priest: 10, duelist: 14, ranger: 9, quake: 18, moon: 12, griffin: 18, commander: 14, king: 14, alchemist: 8 };
  for (const h of me.heroes) { // สกิลฮีโร่ (เหลือ Energy ให้ตัวเองอย่างน้อย 1)
    const H = HERO[h.key];
    if (h.energy <= H.sc || !skillUsable('b', h)) continue;
    let sc = base[h.key] || 8;
    if (H.t === 'self') {
      if (h.key === 'mage' && o.heroes.filter(x => x.energy > 0).length < 2) sc = 10;
      cand.push({ sc: jit(sc), run: () => heroSkill('b', h) }); continue;
    }
    let c = skillTargets('b', h);
    if (H.t === 'ally') c = c.filter(m => m.energy <= 3 || danger(m));
    if (!c.length) continue;
    c.sort((x, y) => (H.t === 'ally' ? (danger(y) - danger(x)) : 0) || (H.pick === 'high' ? y.energy - x.energy : x.energy - y.energy));
    const t = Math.random() < 0.2 ? rnd(c) : c[0]; // บางทีเลือกเป้าหมายอื่นเพื่อให้เดายาก
    if (H.t === 'ally' && danger(t)) sc += 12;
    cand.push({ sc: jit(sc), run: () => heroSkill('b', h, t) });
  }
  cand.sort((a, b) => b.sc - a.sc);
  for (const c of cand) if (c.sc > 3 && c.run()) return true;
  return false;
}

