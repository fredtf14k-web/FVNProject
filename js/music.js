'use strict';
/* ===== MUSIC — เพลงประกอบ (ไฟล์อยู่ในโฟลเดอร์ themesong/) · เปลี่ยนเพลงได้ในตาราง TRACKS ด้านล่างที่เดียว =====
   MUSIC.play('home' | 'setup' | 'battle' | 'late' | 'win' | 'lose' | 'draw') — เปลี่ยนเพลงแบบ fade ข้ามกัน (เรียกซ้ำเพลงเดิมไม่เริ่มใหม่)
   MUSIC.enable(true/false) · MUSIC.setVolume(0..1) · เบราว์เซอร์ไม่ให้เล่นจนผู้ใช้คลิกครั้งแรก ระบบจะรอแล้วเริ่มให้เองอัตโนมัติ */
const MUSIC = (() => {
  const DIR = 'themesong/';
  const TRACKS = {
    home:   { files: ['home_forest_tales.mp3', 'home_beyond.mp3'], loop: true },   // หน้า Home (เล่นต่อเรื่อยๆ ทีละเพลง)
    setup:  { files: ['setup_elves_ceremony.mp3'], loop: true },                   // เลือกเทพ / เด็ค / มือเริ่มต้น
    battle: { files: ['battle_facing_the_colossal.mp3'], loop: true },             // ต่อสู้
    late:   { files: ['late_ahead_of_time.mp3'], loop: true },                     // ท้ายเกม (เทิร์น 9 ขึ้นไป)
    win:    { files: ['win_victory_theme.mp3'], loop: false },                     // ชนะ
    lose:   { files: ['lose_blurred_picture.mp3'], loop: false },                  // แพ้
    draw:   { files: ['lose_blurred_picture.mp3'], loop: false }                   // เสมอ (ไฟล์ unused_american_hope.mp3 ยังไม่ได้ใช้)
  };
  const FADE_MS = 1100;
  let on = true, vol = 0.5, cur = null, audio = null, idx = 0, started = false, unlocked = false, curFile = null;

  /* จำตำแหน่งที่เล่นค้างไว้ของเพลงวนซ้ำ (ปิดแล้วเปิดใหม่ / ออกจากหน้าแล้วกลับมา → เล่นต่อจากเดิม ไม่เริ่มใหม่)
     เก็บใน localStorage (ชื่อ fvnMusicPos) และใช้ได้ถ้าเก็บไว้ไม่เกิน 30 นาที */
  const POS_KEY = 'fvnMusicPos';
  let pos = {};
  try { const s = JSON.parse(localStorage.getItem(POS_KEY)); if (s && Date.now() - s.t < 30 * 60 * 1000) pos = s.p || {}; } catch (e) {}
  const savePos = () => { try { localStorage.setItem(POS_KEY, JSON.stringify({ t: Date.now(), p: pos })); } catch (e) {} };
  function remember() {
    if (!audio || !curFile || !started || !cur || !TRACKS[cur] || !TRACKS[cur].loop) return;
    pos[curFile] = audio.currentTime; pos['#' + cur] = idx; savePos();
  }
  setInterval(remember, 1000);
  window.addEventListener('pagehide', remember);
  window.addEventListener('beforeunload', remember);

  const src = f => DIR + encodeURIComponent(f);
  function fade(a, to, ms, done) {
    const from = a.volume, steps = Math.max(1, Math.round(ms / 50)); let i = 0;
    const iv = setInterval(() => {
      i++; const tgt = typeof to === 'function' ? to() : to; // fade เข้าใช้ระดับเสียงล่าสุดเสมอ
      try { a.volume = Math.max(0, Math.min(1, from + (tgt - from) * (i / steps))); } catch (e) {}
      if (i >= steps) { clearInterval(iv); if (done) done(); }
    }, 50);
  }
  function stopAudio(a) { if (!a) return; fade(a, 0, FADE_MS, () => { try { a.pause(); a.src = ''; } catch (e) {} }); }

  function start() { // เริ่มเล่นเพลง cur ด้วยไฟล์ลำดับ idx
    if (!on || !cur) return;
    const t = TRACKS[cur]; if (!t) return;
    const file = t.files[idx % t.files.length];
    const a = new Audio(src(file)); curFile = file;
    a.volume = 0; a.loop = t.loop && t.files.length === 1;
    a.addEventListener('loadedmetadata', () => { // เล่นต่อจากตำแหน่งที่ค้างไว้ (เฉพาะเพลงวนซ้ำ)
      const p = pos[file];
      if (t.loop && p > 1 && isFinite(a.duration) && p < a.duration - 3) { try { a.currentTime = p; } catch (e) {} }
    });
    a.onended = () => { delete pos[file]; if (audio === a && t.loop && t.files.length > 1) { idx++; pos['#' + cur] = idx; start(); } else savePos(); }; // หลายไฟล์: เล่นต่อเพลงถัดไป
    a.onerror = () => {};
    audio = a; started = false;
    const p = a.play();
    if (p && p.then) p.then(() => { started = true; fade(a, () => vol, FADE_MS); }).catch(() => { started = false; }); // ยังไม่ผ่านด่านผู้ใช้คลิก → รอปลดล็อก
  }
  function play(key) {
    if (key === cur) return;
    remember(); // จำตำแหน่งของเพลงเดิมก่อนเปลี่ยน
    cur = key; idx = pos['#' + key] || 0;
    const old = audio; audio = null; stopAudio(old);
    if (on && TRACKS[key]) start();
  }
  function unlock() { // ผู้ใช้คลิกครั้งแรก → ลองเริ่มเพลงที่รออยู่
    unlocked = true;
    if (on && cur && audio && !started) { const a = audio, p = a.play(); if (p && p.then) p.then(() => { started = true; fade(a, () => vol, FADE_MS); }).catch(() => {}); }
  }
  ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, { capture: true }));

  return {
    play,
    enable(b) {
      b = !!b; if (b === on) return; on = b;
      if (!on) { remember(); stopAudio(audio); audio = null; started = false; } else if (cur) start(); // ปิดแล้วเปิดใหม่ → เล่นต่อจากเดิม
    },
    setVolume(v) { vol = Math.max(0, Math.min(1, +v || 0)); if (audio && started) audio.volume = vol; },
    get current() { return cur; }
  };
})();
