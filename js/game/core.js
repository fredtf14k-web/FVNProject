'use strict';
/* ===== ข้อมูลพื้นฐาน ===== */
const $ = id => document.getElementById(id);
const PH = ['Start', 'Energy', 'Pick Up Hero', 'Battle', 'End'];
const rnd = a => a[Math.floor(Math.random() * a.length)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
// จังหวะ 'คิด' ของบอท: สุ่มระหว่าง min–max มิลลิวินาที + มีโอกาส p ที่จะหยุดคิดนานขึ้นอีกหน่อย (ให้ผู้เล่นตามทันและดูเหมือนคนเล่น)
const think = (min, max, p = 0) => sleep((min + Math.random() * (max - min) + (Math.random() < p ? 700 + Math.random() * 1200 : 0)) * CFG.botSpeed);
// ตั้งค่าจากหน้า Setting (index.html) เก็บใน localStorage: anim = อนิเมชัน · botSpeed = คูณเวลาคิดของบอท (ยิ่งมากยิ่งช้า) · timer = ตัวนับเวลาต่อเฟส
const CFG = (() => {
  const d = { anim: true, botSpeed: 1, timer: true, sound: true, volume: 0.7, music: true, musicVol: 0.5 };
  try { return Object.assign(d, JSON.parse(localStorage.getItem('fvnSettings')) || {}); } catch (e) { return d; }
})();
if (!CFG.anim) document.body.classList.remove('fx');
SFX.enable(CFG.sound); SFX.setVolume(CFG.volume); MUSIC.enable(CFG.music); MUSIC.setVolume(CFG.musicVol); // เสียงเอฟเฟค (sfx.js) ตั้งค่าที่หน้า Setting
VFX.enable(CFG.anim); // เอฟเฟคตามธาตุ/ฮีโร่ (vfx.js) เปิด-ปิดพร้อมสวิตช์อนิเมชัน
// ตัวช่วยหา element ของยูนิตบนสนามไว้ส่งให้ VFX (จับตำแหน่งก่อน render ใหม่)
const uel = u => (u ? document.querySelector(`#arena .unit[data-id="${u.id}"]`) : null);
const barEl = s => document.getElementById(s === 'p' ? 'bar-player' : 'bar-enemy');
const energyEl = s => barEl(s).querySelector('.sb-energy') || barEl(s); // จุดแสดง Energy ของแต่ละฝ่าย (แถบใต้โซนของฝั่งนั้นๆ)
const ELEM = { creation: 'holy', life: 'nature', destruction: 'fire', death: 'shadow' }; // เทพ → ธาตุเอฟเฟค
const opp = s => (s === 'p' ? 'b' : 'p');
const who = s => (s === 'p' ? 'ผู้เล่น' : 'บอท');

let S, uid = 0;
const pk = s => S[s].gods[0] && S[s].gods[0].key;
const side = () => ({ hand: [], e: 0, gods: [], heroes: [], altar: [], summons: 0, pushed: 0, drawn: 0, dissolved: false, atkInf: 0, awakened: false, deck: [] });
const HAND_SIZE = 5, TURN_MULL_TIME = 10; // ไพ่บนมือต่อเทิร์น · เวลาสุ่มการ์ดใหม่ต้นเทิร์น (วินาที)
const DECK_SIZE = 8, DECK_TIME = 60; // เด็คฮีโร่ 8 ใบ (ไม่รวมเทพ) · เวลาเลือกเป็นวินาที
const ATK_INF_CAP = 3; // Influence จากการชาร์จ Energy ใส่ศัตรู: ครั้งละ +1 รวมสูงสุดกี่แต้มต่อเทิร์น
const mkGod = key => ({ id: ++uid, type: 'god', key, energy: 5, cd: 0 });
const CENTER_RATE = 0.08; // อัตราดรอปการ์ดแกนกลาง (✦) ต่อใบ — เดิม 20% (สุ่มเท่ากันทั้ง 5 ตำแหน่ง) ปรับตัวเลขนี้เพื่อจูนความหายาก
const randCard = () => ({ color: rnd(FACTS), pos: Math.random() < CENTER_RATE ? 'c' : rnd(POS.filter(p => p !== 'c')) });

function log(msg, cls = 'sys') {
  const p = document.createElement('p');
  p.className = cls; p.textContent = msg;
  $('log').appendChild(p); $('log').scrollTop = 1e9;
}
const tag = s => (s === 'p' ? 'me' : 'bot');

/* ===== ตัวนับเวลาต่อเฟส (เฉพาะช่วงที่ผู้เล่นต้องตัดสินใจ) =====
   หมดเวลา → ข้ามไปเฟสถัดไปให้อัตโนมัติ (Battle หมดเวลา = จบเทิร์น) · หยุดนับระหว่างเปิดหน้าต่างเลือกเทพ/กฎการเล่น */
const PHASE_TIME = { 1: 30, 2: 25, 3: 45 }; // วินาที: Energy / Pick Up Hero / Battle — ปรับตัวเลขที่นี่
// กำลังเปิดหน้าต่างกฎ/ยืนยันออก → ตัวนับเวลาทุกแบบหยุดนับชั่วคราว
const paused = () => ['rules-modal', 'quit-modal', 'set-modal'].some(id => !$(id).classList.contains('hidden'));
const pt = { key: null, left: 0, total: 0, iv: null };
const modalOpen = () => ['god-modal', 'rules-modal', 'mull-modal', 'deck-modal', 'quit-modal', 'set-modal'].some(id => !$(id).classList.contains('hidden'));
function drawTimer() {
  $('pt-num').textContent = Math.max(0, Math.ceil(pt.left));
  $('phase-timer').style.setProperty('--p', Math.max(0, pt.left / pt.total) * 100 + '%');
  $('phase-timer').classList.toggle('low', pt.left <= 5);
  const sec = Math.ceil(pt.left); if (sec <= 5 && sec > 0 && sec !== pt.lastTick) { pt.lastTick = sec; SFX.play('tick'); } // นับถอยหลัง 5 วิสุดท้าย
}
function syncTimer() {
  const act = CFG.timer && !S.over && !S.busy && S.side === 'p' && PHASE_TIME[S.phase];
  const key = act ? `${S.turn}-${S.phase}` : null;
  if (key === pt.key) return;
  pt.key = key; clearInterval(pt.iv);
  if (!key) return $('phase-timer').classList.add('hidden');
  pt.total = pt.left = PHASE_TIME[S.phase];
  $('phase-timer').classList.remove('hidden'); drawTimer();
  const st = S;
  pt.iv = setInterval(() => {
    if (S !== st || S.over) return clearInterval(pt.iv);
    if (modalOpen()) return;
    pt.left -= 0.25; drawTimer();
    if (pt.left > 0 || S.botEn) return; // Energy Phase: รอบอททิ้งการ์ดเสร็จก่อนค่อยข้าม
    clearInterval(pt.iv);
    $('hero-modal').classList.add('hidden');
    log(`⏱ หมดเวลาเฟส ${PH[S.phase]} — ข้ามไปเฟสถัดไป`, 'sys');
    nextPhase();
  }, 250);
}

