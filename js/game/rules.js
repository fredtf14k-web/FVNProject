'use strict';
/* กติกาเกม: Influence · Energy · อัญเชิญ · ต่อสู้ · สกิล · จบเทิร์น */
/* ===== Start Phase ===== */
function startTurn(s) {
  const me = S[s];
  [...me.gods, ...me.heroes].forEach(u => { u.sick = false; u.used = false; if (u.cd > 0) u.cd--; });
  me.summons = 0; me.pushed = 0; me.dissolved = false; me.atkInf = 0;
  const before = me.hand.length;
  while (me.hand.length < HAND_SIZE) me.hand.push(randCard());
  me.drawn = me.hand.length - before; // จำนวนใบที่เพิ่งจั่ว (อยู่ท้ายมือ) ใช้กับการสุ่มใหม่ต้นเทิร์น
  log(`${who(s)}จั่วการ์ดครบ ${HAND_SIZE} ใบ`, tag(s));
}

/* ===== Influence ===== */
function pushInf(s, n) {
  if (S.over) return;
  const a = Math.min(n, S.inf[opp(s)]);
  S.inf[s] += a; S.inf[opp(s)] -= a; S[s].pushed += a;
  if (a > 0) { // ประกายที่รอยต่อแถบ Influence (ตำแหน่งใหม่ของรอยต่อ)
    const gb = $('gauge').getBoundingClientRect();
    VFX.skill('inf', null, { x: gb.left + gb.width * S.inf.p / 30, y: gb.top + gb.height / 2 }, { side: s, n: a });
  }
  if (S.inf.b <= 0) end('win', 'คุณดันแถบ Influenceจนศัตรูเหลือ 0 แต้ม!');
  else if (S.inf.p <= 0) end('lose', 'บอทดันแถบ Influenceจนคุณเหลือ 0 แต้ม');
}
function end(r, desc) {
  S.over = true;
  $('end-title').className = r; VFX.finish(r); MUSIC.play(r === 'win' ? 'win' : r === 'lose' ? 'lose' : 'draw'); // ปรับสไตล์/เอฟเฟคตามผล (win / lose / draw)
  $('end-title').textContent = r === 'win' ? '🏆 คุณชนะ!' : r === 'lose' ? '💀 คุณแพ้' : '🤝 เสมอ';
  $('end-desc').textContent = desc; $('end-modal').classList.remove('hidden');
  log('จบเกม: ' + desc); render();
}

/* ===== Energy Phase ===== */
function gain(s, i) {
  const me = S[s], c = me.hand[i], ch = S.ch;
  if (!(c.pos === 'c' || c.color === ch.color)) return false;
  const g = c.color === ch.color && c.pos === ch.pos ? 2 : 1;
  discard(s, [i], g, `ทิ้งการ์ด ${GOD[c.color].c} ${SYM[c.pos]} รับ +${g} Energy`);
  return true;
}
function burn(s, idx) {
  discard(s, idx, 1, 'เผาการ์ดฉุกเฉิน 2 ใบ รับ +1 Energy');
}
function discard(s, idx, g, msg) {
  const me = S[s];
  idx.slice().sort((a, b) => b - a).forEach(i => {
    const src = s === 'p' ? document.querySelector(`#hand .magic-card[data-i="${i}"]`) : document.querySelector('#bar-enemy .sb-cards'); // จุดที่การ์ดพุ่งออกมา
    const from = src ? src.getBoundingClientRect() : null;
    VFX.skill(idx.length > 1 ? 'burn' : g === 2 ? 'gain2' : 'gain', src, energyEl(s));
    const c = me.hand.splice(i, 1)[0];
    S.played[s].push({ color: c.color, pos: c.pos, g: idx.length > 1 ? 0 : g, burn: idx.length > 1, from, rot: (Math.random() - 0.5) * 14 }); // วางบนโต๊ะกลาง
    if (!me.awakened && !me.altar.includes(c.pos)) me.altar.push(c.pos);
  });
  me.e += g; log(`${who(s)}${msg} (Energy ${me.e})`, tag(s));
  if (!me.awakened && me.altar.length === 5) awaken(s);
}
function awaken(s) { // Awakening ได้ครั้งเดียวต่อเกม: Influence +2 + เปลี่ยนฝ่ายเทพ (ไม่ได้ Energy)
  const me = S[s]; me.awakened = true; me.altar = POS.slice(); // แท่นค้างสว่างครบเป็นเครื่องหมายว่าใช้แล้ว
  VFX.skill('awaken', null, uel(me.gods[0]) || barEl(s)); showAwaken(s);
  log(`✨ ${who(s)}วงเวทย์สมบูรณ์ (Awakening)! Influence +2 · เปลี่ยนฝ่ายเทพ (ใช้ได้ครั้งเดียวต่อเกม)`, 'sys');
  pushInf(s, 2);
  const setGod = key => {
    if (me.gods[0]) { me.gods[0].key = key; me.gods[0].cd = 0; } else me.gods.push(mkGod(key));
    log(`${who(s)}เปลี่ยนเป็น ${GOD[key].n}`, tag(s)); render();
  };
  if (s === 'p') pickGod('Awakening: เปลี่ยนฝ่ายเทพ 1 ครั้ง', setGod);
  else setGod(rnd(FACTS));
}

/* ===== Hero Phase ===== */
function summon(s, key) {
  const me = S[s], h = HERO[key];
  if (me.e < h.cost || me.summons >= 2 || me.heroes.length >= 3) return false;
  if (!me.deck.includes(key)) return false; // ต้องอยู่ในเด็คฮีโร่ 8 ใบที่เลือกไว้
  if (me.heroes.some(x => x.key === key)) return false; // อัญเชิญฮีโร่ซ้ำตัวเดิมในฝั่งเดียวกันไม่ได้ (ต้องสลายตัวเดิมก่อน)
  me.e -= h.cost; me.summons++;
  me.heroes.push({ id: ++uid, type: 'hero', key, energy: HERO_E0, sick: true });
  log(`${who(s)}อัญเชิญ ${h.i} ${h.n} (จ่าย ${h.cost}E)`, tag(s));
  if (key === 'knight') { log(`⚔️ ${HERO.knight.n}ลงสนาม Influence +1`, tag(s)); pushInf(s, 1); }
  if (key === 'paladin' && me.gods[0]) VFX.skill('paladin-play', null, uel(me.gods[0]));
  if (key === 'trickster' && S[opp(s)].gods[0]) VFX.skill('trickster-play', null, uel(S[opp(s)].gods[0]));
  if (key === 'paladin' && me.gods[0]) {
    me.gods[0].energy = Math.min(5, me.gods[0].energy + 2);
    log(`✝️ เทพของ${who(s)}ได้รับ Energy +2 (เป็น ${me.gods[0].energy}/5)`, tag(s));
  }
  if (key === 'trickster' && S[opp(s)].gods[0]) {
    const eg = S[opp(s)].gods[0]; eg.energy = Math.max(0, eg.energy - 2);
    log(`🎭 เทพของ${who(opp(s))}ถูกลด Energy -2 (เหลือ ${eg.energy}/5) · Influence +1`, tag(s)); pushInf(s, 1);
  }
  return true;
}

/* ===== สลายฮีโร่ (Dissolve) =====
   ใช้ได้ใน Pick Up Hero / Battle Phase · 1 ครั้งต่อเทิร์น · ฮีโร่กลับคลัง · ได้ +1 Energy · Influence -1 (ให้ฝั่งตรงข้าม) */
function canDissolve(s) {
  const me = S[s]; // ห้ามสลายตัวสุดท้ายถ้าไม่มีเทพ (จะไม่เหลือยูนิตบนสนาม = แพ้ทันที)
  return !S.over && !me.dissolved && (S.phase === 2 || S.phase === 3) && me.heroes.length > 0 && (me.gods.length > 0 || me.heroes.length > 1);
}
// กฎกวาดล้าง: ฝ่ายไหนไม่เหลือทั้งเทพและฮีโร่บนสนาม ฝ่ายนั้นแพ้ทันที
function checkWipe() {
  if (S.over) return;
  for (const s of ['p', 'b']) {
    if (!S[s].gods.length && !S[s].heroes.length) {
      return end(s === 'p' ? 'lose' : 'win', s === 'p' ? 'ฝั่งคุณไม่เหลือเทพหรือฮีโร่บนสนาม' : 'ศัตรูไม่เหลือเทพหรือฮีโร่บนสนาม!');
    }
  }
}
function dissolve(s, h) {
  const me = S[s];
  if (!canDissolve(s) || !me.heroes.includes(h)) return false;
  VFX.skill('dissolve', null, uel(h));
  me.heroes.splice(me.heroes.indexOf(h), 1);
  me.dissolved = true; me.e++;
  if (S.pending && S.pending.src === h) S.pending = null;
  log(`♻️ ${who(s)}สลาย ${HERO[h.key].i} ${HERO[h.key].n} กลับคลัง +1 Energy (Energy ${me.e}) แต่ Influence -1`, tag(s));
  pushInf(opp(s), 1); // ฝั่งตรงข้าม +1 / ฝั่งเรา -1
  return true;
}

/* ===== Battle Phase ===== */
// เอฟเฟคโจมตี: ชาร์จ Energy ใส่ศัตรูธรรมดา = ลูกแสง Energy สีเดียวกับเทพ ลอยจากช่อง Energy ไปที่การ์ดศัตรู
//            พลิกฝั่ง = เทพฝั่งเราปล่อยเอฟเฟคธาตุขนาดใหญ่ (ไม่มีเทพ → ฮีโร่ → แถบผู้เล่น)
function vfxAttack(s, t, flip) {
  const me = S[s], to = uel(t) || barEl(opp(s));
  if (flip) VFX.attack(ELEM[pk(s)] || 'arcane', uel(me.gods[0]) || uel(rnd(me.heroes)) || barEl(s), to, true);
  else VFX.attack('orb:' + (ELEM[pk(s)] || 'arcane'), energyEl(s), to, false);
}
function attack(s, t) {
  const me = S[s], o = S[opp(s)], isGod = t.type === 'god';
  const name = isGod ? GOD[t.key].n : HERO[t.key].n;
  if (S.turn === 1) { if (s === 'p') log('เทิร์นที่ 1 ชาร์จ Energy ใส่ศัตรู / พลิกฝั่งไม่ได้ — ใช้ตั้งหลักก่อน', 'sys'); return false; }
  if (me.e < 1) return false;
  if (t.energy <= 0) { // พลิกฝั่ง
    if (!isGod && me.heroes.length >= 3) { log('ฝั่งเราฮีโร่เต็ม 3 ตัว พลิกไม่ได้', 'sys'); return false; }
    vfxAttack(s, t, true);
    me.e--; (isGod ? o.gods : o.heroes).splice((isGod ? o.gods : o.heroes).indexOf(t), 1);
    t.energy = 1; t.sick = !isGod; t.cd = 0; (isGod ? me.gods : me.heroes).push(t);
    const g = isGod ? 4 : 2; // พลิกเทพ +4 / ฮีโร่ +2
    log(`💥 ${who(s)}พลิกฝั่ง ${name}! Influence +${g}`, tag(s)); pushInf(s, g); checkWipe(); return true;
  }
  vfxAttack(s, t, false);
  me.e--;
  t.energy = Math.max(0, t.energy - 1);
  const got = me.atkInf < ATK_INF_CAP; // ได้ Influence +1/ครั้ง สูงสุด 3 แต้มต่อเทิร์น (ชาร์จ Energy ให้ฝั่งเราไม่ได้แต้ม)
  if (got) me.atkInf++;
  log(`${who(s)}ชาร์จ Energy ใส่ ${name}ศัตรู เหลือ ${t.energy}/5 (${got ? `Influence +1 [${me.atkInf}/${ATK_INF_CAP}]` : `ครบโควตา Influence ${ATK_INF_CAP} แต้ม/เทิร์นแล้ว ไม่ได้แต้ม`})`, tag(s));
  if (got) pushInf(s, 1);
  return true;
}
function charge(s, u) {
  const me = S[s]; if (me.e < 1 || u.energy >= 5) return false;
  VFX.skill('charge', energyEl(s), uel(u));
  me.e--; u.energy++;
  log(`${who(s)}ชาร์จ Energy ให้ ${u.type === 'god' ? GOD[u.key].n : HERO[u.key].n} เป็น ${u.energy}/5`, tag(s)); return true;
}
const uname = u => (u.type === 'god' ? GOD[u.key].n : HERO[u.key].n);
// เป้าหมายที่เลือกได้ของสกิลฮีโร่ (เฉพาะชนิดที่ต้องเลือกเป้า)
function skillTargets(s, h) {
  const H = HERO[h.key], me = S[s], o = S[opp(s)];
  if (H.t === 'ally') return [...me.gods, ...me.heroes].filter(u => u !== h && u.energy < 5);
  if (H.t === 'eh') return o.heroes.filter(u => u.energy > 0);
  if (H.t === 'eu') return [...o.gods, ...o.heroes].filter(u => u.energy > 0);
  if (H.t === 'usedh') return me.heroes.filter(u => u !== h && u.used && HERO[u.key].t && u.energy >= HERO[u.key].sc); // ใช้สกิลซ้ำได้เฉพาะตัวที่ยังเหลือ Energy พอ
  return [];
}
// ฮีโร่ตัวนี้ใช้สกิลได้ตอนนี้ไหม (ไม่ให้เสียสกิลเปล่า)
function skillUsable(s, h) {
  const H = HERO[h.key], me = S[s], o = S[opp(s)];
  if (!H.t || h.sick || h.used || h.energy < H.sc) return false; // สกิลฮีโร่ใช้ได้ 1 ครั้ง/เทิร์น
  if (H.t === 'ally' || H.t === 'eh' || H.t === 'eu' || H.t === 'usedh') return skillTargets(s, h).length > 0;
  const g = me.gods[0], foes = [...o.gods, ...o.heroes].filter(x => x.energy > 0);
  switch (h.key) {
    case 'apprentice': case 'ranger': return me.hand.length < 8;
    case 'bard': return me.heroes.some(x => x !== h && x.energy < 5);
    case 'mage': return o.heroes.some(x => x.energy > 0);
    case 'torchbearer': return S.inf[s] < S.inf[opp(s)];
    case 'cutpurse': return o.e >= 1;
    case 'priest': return !!g && g.energy < 5;
    case 'duelist': case 'quake': return foes.length > 0;
    case 'moon': return me.heroes.some(x => x !== h && x.energy < 5) || (!!g && g.energy < 5);
    case 'king': return me.heroes.some(x => x !== h && x.used && HERO[x.key].t && x.energy >= HERO[x.key].sc);
    case 'alchemist': return !!g && g.energy >= 2;
    default: return true;
  }
}
function heroSkill(s, h, t) {
  if (!skillUsable(s, h)) return false;
  const H = HERO[h.key], me = S[s], o = S[opp(s)];
  if (H.t !== 'self' && !skillTargets(s, h).includes(t)) return false;
  h.energy -= H.sc; h.used = true;
  const enemies = [...o.gods, ...o.heroes].filter(x => x.energy > 0); // เป้าหมายอัตโนมัติ (นักดาบคู่ = 2 ตัวต่ำสุด · แผ่นดินไหว = ทุกตัว)
  const duel = enemies.slice().sort((a, b) => a.energy - b.energy).slice(0, 2);
  VFX.skill(h.key, uel(h), t ? uel(t) : null, {
    allies: me.heroes.filter(x => x !== h).map(uel), foes: o.heroes.map(uel), foeGod: uel(o.gods[0]), hand: s === 'p' ? $('hand') : barEl('b'),
    ownGod: uel(me.gods[0]), foeEnergy: energyEl(opp(s)), myEnergy: energyEl(s), hits: (h.key === 'duelist' ? duel : h.key === 'quake' ? enemies : []).map(uel)
  });
  const say = m => log(`${who(s)}ใช้สกิล ${H.i} ${H.n}: ${m}`, tag(s));
  switch (h.key) {
    case 'knight': case 'paladin': say('Influence +1'); pushInf(s, 1); break;
    case 'apprentice': for (let i = 0; i < 2 && me.hand.length < 8; i++) me.hand.push(randCard()); me.e++; say('จั่วการ์ด 2 ใบ · ได้ +1 Energy'); break;
    case 'medic': t.energy = Math.min(5, t.energy + 1); say(`ชาร์จ Energy ให้ ${uname(t)} เป็น ${t.energy}/5`); break;
    case 'guardian': t.energy = Math.min(5, t.energy + 2); say(`ชาร์จ Energy ให้ ${uname(t)} เป็น ${t.energy}/5`); break;
    case 'stalker': t.energy = Math.max(0, t.energy - 2); say(`ลด Energy ${uname(t)}ศัตรูเหลือ ${t.energy}/5`); break;
    case 'archer': t.energy--; say(`ยิง ${uname(t)}ศัตรู เหลือ ${t.energy}/5 (Influence +1)`); pushInf(s, 1); break;
    case 'bard': me.heroes.forEach(x => { if (x !== h) x.energy = Math.min(5, x.energy + 1); }); say('ฮีโร่ฝั่งเราตัวอื่นทุกตัว +1 Energy'); break;
    case 'thief': t.energy--; me.e++; say(`ดูด Energy จาก ${uname(t)}ศัตรู (เหลือ ${t.energy}/5) เราได้ +1 Energy`); break;
    case 'mage': o.heroes.forEach(x => { x.energy = Math.max(0, x.energy - 1); }); say('ฮีโร่ศัตรูทุกตัวถูกลด Energy -1'); break;
    case 'dragon': t.energy = Math.max(0, t.energy - 2); say(`พ่นไฟใส่ ${uname(t)}ศัตรู เหลือ ${t.energy}/5 (Influence +1)`); pushInf(s, 1); break;
    case 'messenger': t.used = false; t.energy = Math.min(5, t.energy + 1); say(`${uname(t)} ใช้สกิลได้อีกครั้ง · +1 Energy`); break;
    case 'torchbearer': say('ตามหลังอยู่ จุดคบเพลิง Influence +2'); pushInf(s, 2); break;
    case 'ranger': me.hand.push({ color: rnd(FACTS), pos: 'c' }); say('เสกการ์ดแกนกลาง 1 ใบ · Influence +1'); pushInf(s, 1); break;
    case 'cutpurse': o.e--; me.e++; say('ล้วงกระเป๋าดูด Energy ของ' + who(opp(s)) + ' 1 แต้ม'); break;
    case 'priest': me.gods[0].energy = Math.min(5, me.gods[0].energy + 2); say(`เทพได้รับ Energy +2 (เป็น ${me.gods[0].energy}/5)`); break;
    case 'duelist': duel.forEach(x => { x.energy = Math.max(0, x.energy - 1); }); say(`ฟันคู่ ลด Energy ${duel.map(uname).join(' และ ')}ศัตรูตัวละ -1`); break;
    case 'quake': enemies.forEach(x => { x.energy = Math.max(0, x.energy - 1); }); say('แผ่นดินไหว ยูนิตศัตรูทุกตัวถูกลด Energy -1'); break;
    case 'moon': me.heroes.forEach(x => { if (x !== h) x.energy = Math.min(5, x.energy + 1); }); if (me.gods[0]) me.gods[0].energy = Math.min(5, me.gods[0].energy + 1); say('ฮีโร่ตัวอื่นและเทพฝั่งเรา +1 Energy'); break;
    case 'griffin': t.energy = Math.max(0, t.energy - 3); say(`โฉบใส่ ${uname(t)}ศัตรู -3 เหลือ ${t.energy}/5`); break;
    case 'commander': say(`Influence +${me.heroes.length} (ตามจำนวนฮีโร่ในสนาม)`); pushInf(s, me.heroes.length); break;
    case 'king': me.heroes.forEach(x => { if (x !== h) x.used = false; }); say('ฮีโร่ตัวอื่นทุกตัวใช้สกิลได้อีกครั้ง'); break;
    case 'alchemist': me.gods[0].energy--; me.e += 2; say(`แปลงพลังเทพเป็น Energy +2 (เทพเหลือ ${me.gods[0].energy}/5)`); break;
    default: h.energy += H.sc; h.used = false; return false;
  }
  return true;
}
/* สกิลเทพ: ใช้ได้ 1 ครั้ง/คูลดาวน์ 3 เทิร์น หัก Energy เทพ 1 แต้ม (พลังของแต่ละองค์จูนให้สมดุลด้วยตัวจำลอง) */
const godTargets = (s, g) => (GOD[g.key].t === 'eu' ? [...S[opp(s)].gods, ...S[opp(s)].heroes].filter(u => u.energy > 0) : []);
function godUsable(s, g) {
  const me = S[s];
  if (g.cd > 0 || g.energy < 1) return false;
  if (g.key === 'creation') return me.hand.length < 8;
  if (g.key === 'life') return me.heroes.some(h => h.energy < 5);
  return godTargets(s, g).length > 0;
}
function godSkill(s, g, t) {
  const me = S[s];
  if (!godUsable(s, g)) return false;
  if (GOD[g.key].t === 'eu' && !godTargets(s, g).includes(t)) return false;
  VFX.skill('god:' + g.key, uel(g), t ? uel(t) : null, { allies: me.heroes.map(uel), hand: s === 'p' ? $('hand') : barEl('b') });
  const say = m => log(`${who(s)}ใช้สกิล ${GOD[g.key].n}: ${m}`, tag(s));
  let inf = 0;
  if (g.key === 'creation') { for (let i = 0; i < 2 && me.hand.length < 8; i++) me.hand.push({ color: rnd(FACTS), pos: 'c' }); inf = 2; say('เสกการ์ดแกนกลาง 2 ใบ · Influence +2'); }
  else if (g.key === 'life') { me.heroes.forEach(h => (h.energy = Math.min(5, h.energy + 1))); inf = 1; say('ฮีโร่ทุกตัว +1 Energy · Influence +1'); }
  else if (g.key === 'destruction') { t.energy = Math.max(0, t.energy - 2); say(`ลด Energy ${uname(t)}ศัตรูเหลือ ${t.energy}/5`); }
  else { t.energy = Math.max(0, t.energy - 1); me.e++; say(`ดูด Energy จาก ${uname(t)}ศัตรู (เหลือ ${t.energy}/5) เราได้ +1 Energy`); }
  g.energy--; g.cd = 3;
  if (inf) pushInf(s, inf);
  return true;
}

/* ===== End Phase ===== */
function endTurn(s) {
  const me = S[s];
  const keep = Math.min(me.e, 1);
  log(`${who(s)}จบเทิร์น เก็บ Energy ทบไป ${keep}`, tag(s)); me.e = keep;
}
async function nextPhase() {
  if (S.busy || S.over || S.side !== 'p' || S.botEn || VFX.locked()) return;
  S.mode = null; S.pending = null; S.burn = false; S.sel = []; S.arm = null;
  if (S.phase === 1) { // ออกจาก Energy Phase → ฝ่ายที่ได้เล่นก่อนทำ Pick Up Hero / Battle / End ก่อน
    if (S.first === 'b') { await botMain(); if (S.over) return; S.side = 'p'; S.busy = false; }
    S.phase = 2; return render();
  }
  if (S.phase < 3) { S.phase++; return render(); }
  S.phase = 4; endTurn('p'); render(); if (S.over) return;
  if (S.first === 'p') { await botMain(); if (S.over) return; }
  await finishTurn();
}
// จบเทิร์น: เช็กจบเกมที่เทิร์น 12 หรือขึ้นเทิร์นใหม่ (สลับผู้เล่นคนแรก)
async function finishTurn() {
  if (S.over) return;
  if (S.turn >= 12) {
    const d = S.inf.p - S.inf.b;
    return end(d > 0 ? 'win' : d < 0 ? 'lose' : 'draw', `จบเทิร์น 12 | ผู้เล่น ${S.inf.p} : ${S.inf.b} บอท`);
  }
  S.turn++; await beginTurn();
}

