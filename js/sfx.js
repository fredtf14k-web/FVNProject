'use strict';
/* ===== SFX — เสียงเอฟเฟคทั้งหมดสังเคราะห์ด้วย Web Audio (ไม่ต้องมีไฟล์เสียง · ไม่มีปัญหาลิขสิทธิ์) =====
   ใช้: SFX.play('hit') · SFX.at(ms, 'boom_fire') · SFX.enable(true/false) · SFX.setVolume(0..1)
   อยากใช้ไฟล์เสียงจริงแทนเสียงสังเคราะห์ตัวไหน ใส่ที่ FILES ด้านล่าง (ชื่อเสียง → ที่อยู่ไฟล์) เช่น hit: 'asset/audio/hit.ogg'
   ชื่อเสียงที่มีให้ใช้ ดูในตาราง SOUNDS (click deal place gain gain2 burn charge orb shoot hit boom_fire boom_holy boom_nature
   boom_shadow boom_arcane bigboom summon dissolve slash stab arrow lightning breath heal song drain quake pillar illusion
   inf_up inf_down awaken phase tick win lose draw) */
const SFX = (() => {
  const FILES = {}; // ← ใส่ไฟล์เสียงจริงที่นี่ (ถ้ามี) เช่น { hit: 'asset/audio/hit.ogg' }
  let ctx = null, master = null, noiseBuf = null, on = true, vol = 0.7;

  function ac() {
    if (!ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
        ctx = new AC(); master = ctx.createGain(); master.gain.value = vol; master.connect(ctx.destination);
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      } catch (e) { ctx = null; return null; }
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  /* โทนเสียงหนึ่งตัว: freq (เลื่อนไป slide ได้) · ซองเสียง attack→decay */
  function tone(freq, dur, o = {}) {
    const t0 = ctx.currentTime + (o.delay || 0), osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(freq, t0);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t0 + dur);
    const v = o.vol == null ? 0.2 : o.vol, a = o.attack || 0.006;
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master); osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
  /* เสียงซ่า (noise) ผ่านฟิลเตอร์ lp/hp/bp · sweep = [ความถี่เริ่ม, ความถี่จบ] */
  function noise(dur, o = {}) {
    const t0 = ctx.currentTime + (o.delay || 0), src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = o.type || 'lowpass'; f.Q.value = o.q || 0.8;
    const f0 = o.sweep ? o.sweep[0] : (o.f || 2000); f.frequency.setValueAtTime(f0, t0);
    if (o.sweep) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.sweep[1]), t0 + dur);
    const v = o.vol == null ? 0.2 : o.vol, a = o.attack || 0.004;
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master); src.start(t0, Math.random()); src.stop(t0 + dur + 0.05);
  }
  const arp = (notes, step, o = {}) => notes.forEach((n, i) => tone(n, o.dur || 0.3, { type: o.type || 'triangle', vol: o.vol == null ? 0.14 : o.vol, delay: i * step }));
  const swell = (notes, dur, vol, type) => notes.forEach(n => tone(n, dur, { type: type || 'sine', vol, attack: dur * 0.35 }));

  const SOUNDS = {
    click: () => tone(900, 0.045, { type: 'square', vol: 0.06 }),
    tick: () => tone(1300, 0.03, { type: 'square', vol: 0.07 }),
    deal: () => noise(0.06, { type: 'bandpass', f: 3200, q: 1.5, vol: 0.1 }),
    place: () => { noise(0.08, { f: 1200, vol: 0.22 }); tone(150, 0.09, { slide: 70, vol: 0.3 }); },
    gain: () => { tone(660, 0.2, { vol: 0.16 }); tone(990, 0.25, { vol: 0.14, delay: 0.08 }); },
    gain2: () => arp([660, 880, 1320, 1760], 0.06, { type: 'sine', dur: 0.3, vol: 0.14 }),
    burn: () => { noise(0.55, { type: 'bandpass', sweep: [3000, 500], q: 1.2, vol: 0.2 }); tone(180, 0.4, { type: 'sawtooth', slide: 70, vol: 0.06 }); },
    charge: () => { tone(380, 0.28, { type: 'triangle', slide: 820, vol: 0.16 }); tone(1500, 0.12, { vol: 0.08, delay: 0.2 }); },
    orb: () => tone(480, 0.36, { type: 'triangle', slide: 900, vol: 0.11 }),
    shoot: () => noise(0.36, { type: 'bandpass', sweep: [400, 2600], q: 2, vol: 0.18 }),
    hit: () => { noise(0.15, { f: 2200, vol: 0.32 }); tone(115, 0.22, { slide: 45, vol: 0.5 }); },
    boom_fire: () => { noise(0.75, { sweep: [2000, 180], vol: 0.4 }); tone(85, 0.55, { slide: 35, vol: 0.5 }); },
    boom_holy: () => { [880, 1320, 1760].forEach((f, i) => tone(f, 0.9, { vol: 0.13 - i * 0.025 })); noise(0.25, { type: 'highpass', f: 5000, vol: 0.08 }); },
    boom_nature: () => { noise(0.45, { type: 'highpass', sweep: [2500, 5000], vol: 0.14 }); tone(520, 0.22, { type: 'triangle', slide: 330, vol: 0.14 }); },
    boom_shadow: () => { tone(92, 0.9, { type: 'sawtooth', slide: 58, vol: 0.2 }); tone(97, 0.9, { type: 'sawtooth', slide: 60, vol: 0.14 }); noise(0.5, { sweep: [900, 120], vol: 0.2 }); },
    boom_arcane: () => { tone(720, 0.32, { slide: 280, vol: 0.2 }); noise(0.18, { type: 'bandpass', f: 2500, vol: 0.14 }); },
    bigboom: () => { SOUNDS.boom_fire(); noise(0.4, { f: 3000, vol: 0.3 }); [2000, 2600, 3300].forEach((f, i) => tone(f, 0.25, { vol: 0.07, delay: 0.05 + i * 0.03 })); },
    summon: () => { tone(300, 0.45, { type: 'triangle', slide: 950, vol: 0.16 }); arp([1200, 1600, 2000], 0.07, { type: 'sine', dur: 0.2, vol: 0.06 }); },
    dissolve: () => { noise(0.6, { sweep: [1400, 200], vol: 0.18 }); tone(420, 0.5, { type: 'triangle', slide: 110, vol: 0.13 }); },
    slash: () => noise(0.13, { type: 'highpass', sweep: [2500, 7000], vol: 0.3 }),
    stab: () => { noise(0.08, { type: 'bandpass', f: 4200, q: 2, vol: 0.25 }); tone(700, 0.06, { type: 'square', slide: 300, vol: 0.06 }); },
    arrow: () => { tone(230, 0.16, { type: 'triangle', slide: 120, vol: 0.22 }); noise(0.18, { type: 'bandpass', sweep: [1200, 3500], vol: 0.12, delay: 0.05 }); },
    lightning: () => { noise(0.06, { type: 'highpass', f: 1500, vol: 0.55 }); noise(0.9, { sweep: [600, 80], vol: 0.35, delay: 0.04 }); tone(60, 0.7, { slide: 38, vol: 0.4 }); },
    breath: () => noise(0.85, { sweep: [450, 1500], q: 0.6, vol: 0.3 }),
    heal: () => arp([523, 659, 784, 1047], 0.08, { type: 'triangle', dur: 0.35, vol: 0.12 }),
    song: () => arp([523, 659, 784, 659, 880], 0.12, { type: 'sine', dur: 0.4, vol: 0.12 }),
    drain: () => { tone(620, 0.55, { type: 'sawtooth', slide: 200, vol: 0.07 }); noise(0.5, { type: 'bandpass', sweep: [2000, 400], vol: 0.1 }); },
    quake: () => { noise(1.2, { f: 220, vol: 0.5 }); tone(46, 1, { vol: 0.5 }); noise(0.3, { f: 1500, vol: 0.2, delay: 0.3 }); },
    pillar: () => { swell([440, 554, 659], 0.95, 0.1); noise(0.5, { type: 'highpass', f: 6000, vol: 0.05 }); },
    illusion: () => { tone(320, 0.6, { type: 'triangle', slide: 640, vol: 0.12 }); tone(330, 0.6, { type: 'triangle', slide: 660, vol: 0.1, delay: 0.05 }); },
    inf_up: () => { tone(880, 0.16, { vol: 0.15 }); tone(1320, 0.22, { vol: 0.13, delay: 0.09 }); },
    inf_down: () => tone(230, 0.24, { type: 'sawtooth', slide: 140, vol: 0.12 }),
    awaken: () => { swell([262, 330, 392, 523, 784], 1.5, 0.1, 'triangle'); noise(1.3, { type: 'highpass', sweep: [1000, 7000], vol: 0.07 }); arp([1047, 1319, 1568, 2093], 0.12, { type: 'sine', dur: 0.5, vol: 0.08 }); },
    phase: () => noise(0.3, { type: 'bandpass', sweep: [600, 1300], q: 1, vol: 0.09 }),
    win: () => { arp([523, 659, 784, 1047], 0.14, { type: 'triangle', dur: 0.5, vol: 0.17 }); swell([523, 659, 784, 1047], 1.2, 0.07); },
    lose: () => arp([392, 349, 311, 262], 0.24, { type: 'sawtooth', dur: 0.5, vol: 0.09 }),
    draw: () => arp([440, 440], 0.2, { type: 'triangle', dur: 0.4, vol: 0.12 })
  };

  function play(name) {
    if (!on) return;
    try {
      if (FILES[name]) { const a = new Audio(FILES[name]); a.volume = Math.min(1, vol); a.play().catch(() => {}); return; }
      if (!ac() || !SOUNDS[name]) return;
      SOUNDS[name]();
    } catch (e) { /* เสียงพังต้องไม่ทำให้เกมพัง */ }
  }
  // เล่นหลังผ่านไป ms มิลลิวินาที (ให้ตรงจังหวะเอฟเฟคภาพ)
  const at = (ms, name) => { if (ms <= 0) play(name); else setTimeout(() => play(name), ms); };

  // ปลดล็อกเสียงเมื่อผู้ใช้แตะครั้งแรก (ข้อกำหนดของเบราว์เซอร์) + เสียงคลิกปุ่ม
  document.addEventListener('pointerdown', () => { if (on) ac(); }, { once: true, capture: true });
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('button, .btn, .mode-btn, .tab, .mbtn')) play('click'); }, true);

  return {
    play, at, FILES,
    enable(b) { on = !!b; },
    setVolume(v) { vol = Math.max(0, Math.min(1, +v || 0)); if (master) master.gain.value = vol; }
  };
})();
