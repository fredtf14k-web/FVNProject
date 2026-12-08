'use strict';
/* ===== SETTINGS — หน้าต่างตั้งค่าใช้ร่วมกันทั้งหน้า Home และหน้า Battle (สร้างหน้าต่างให้เองตอน mount) =====
   ค่าเก็บใน localStorage ชื่อ fvnSettings (เกมใน js/game/core.js อ่านชุดเดียวกัน)
   SETTINGS.mount({ clearSave: true, onChange: (cfg, key) => ... }) แล้วเรียก SETTINGS.open() ตอนกดปุ่ม Setting
   เสียงเอฟเฟค/เพลง (SFX / MUSIC) ถูกปรับให้ทันทีอยู่แล้ว · onChange ไว้ให้หน้านั้นปรับส่วนอื่นเอง (เช่นอนิเมชันในเกม) */
const SETTINGS = (() => {
  const KEY = 'fvnSettings', DEF = { anim: true, botSpeed: 1, timer: true, sound: true, volume: 0.7, music: true, musicVol: 0.5 };
  const load = () => { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY))); } catch (e) { return Object.assign({}, DEF); } };
  const save = c => { try { localStorage.setItem(KEY, JSON.stringify(c)); return true; } catch (e) { return false; } };
  const cfg = load();
  let el = null, opts = {};
  const q = (s, r) => (r || el).querySelector(s), qa = (s, r) => Array.from((r || el).querySelectorAll(s));

  const ONOFF = '<button data-v="true">เปิด</button><button data-v="false">ปิด</button>';
  const row = (label, small, ctl) => `<div class="row"><div class="lbl">${label}<small>${small}</small></div>${ctl}</div>`;
  const seg = (key, btns) => `<div class="seg" data-key="${key}">${btns}</div>`;
  const slider = (key, label) => `<input type="range" class="vol" data-key="${key}" min="0" max="100" step="5" aria-label="${label}"><output class="vol-val" data-for="${key}"></output>`;

  function paint() {
    qa('.seg[data-key]').forEach(s => { const cur = String(cfg[s.dataset.key]); qa('button', s).forEach(b => b.classList.toggle('on', b.dataset.v === cur)); });
    qa('input.vol').forEach(r => { r.value = Math.round(cfg[r.dataset.key] * 100); q(`output[data-for="${r.dataset.key}"]`).textContent = r.value + '%'; });
  }
  function note(ok) { q('#set-note').textContent = ok ? 'บันทึกแล้ว' : 'บันทึกไม่ได้ (เบราว์เซอร์บล็อกที่เก็บข้อมูล)'; }
  function apply(key) { // ปรับเสียง/เพลงทันที แล้วแจ้งหน้าที่เรียกใช้
    if (typeof SFX !== 'undefined') { SFX.enable(cfg.sound); SFX.setVolume(cfg.volume); } // ห้ามใช้ window.SFX: const ระดับบนสุดไม่ผูกกับ window
    if (typeof MUSIC !== 'undefined') { MUSIC.enable(cfg.music); MUSIC.setVolume(cfg.musicVol); }
    if (opts.onChange) opts.onChange(cfg, key);
  }
  const close = () => el.classList.add('hidden');

  function mount(o) {
    if (el) return; opts = o || {};
    el = document.createElement('div'); el.id = 'set-modal'; el.className = 'modal hidden';
    el.innerHTML = `<div class="modal-box"><h2>⚙️ การตั้งค่า</h2>
      ${row('อนิเมชันในเกม', 'เปิด/ปิดเอฟเฟกต์การเคลื่อนไหวเสริม', seg('anim', ONOFF))}
      ${row('ความเร็วบอท', 'จังหวะที่บอทเล่นในโหมด Trial', seg('botSpeed', '<button data-v="0.6">เร็ว</button><button data-v="1">ปกติ</button><button data-v="1.6">ช้า</button>'))}
      ${row('ตัวนับเวลาต่อเฟส', 'ปิดแล้วคิดนานเท่าไรก็ได้ (เลือกเด็ค/เลือกเทพยังมีเวลา)', seg('timer', ONOFF))}
      ${row('เสียงเอฟเฟค', 'เสียงประกอบการต่อสู้ ไพ่ และปุ่ม · เลื่อนเพื่อปรับความดัง', `<div class="ctl">${seg('sound', ONOFF)}${slider('volume', 'ระดับเสียงเอฟเฟค')}</div>`)}
      ${row('เพลงประกอบ', 'เพลงหน้า Home และระหว่างเล่นเกม · เลื่อนเพื่อปรับความดัง', `<div class="ctl">${seg('music', ONOFF)}${slider('musicVol', 'ระดับเพลง')}</div>`)}
      ${opts.clearSave ? row('ข้อมูลเซฟ', 'ล้างเซฟและความคืบหน้าโหมดเนื้อเรื่อง (Story)', '<div class="seg"><button id="btn-clear" type="button">ล้างเซฟ</button></div>') : ''}
      <p id="set-note" class="note">การตั้งค่าบันทึกอัตโนมัติ</p>
      <button id="set-close" class="mbtn small btn" type="button">ปิด</button></div>`;
    document.body.appendChild(el);

    qa('.seg[data-key] button').forEach(b => b.onclick = () => {
      const k = b.parentElement.dataset.key; cfg[k] = JSON.parse(b.dataset.v); // "true"/"false"/"0.6" → ค่าจริง
      paint(); note(save(cfg)); apply(k);
    });
    qa('input.vol').forEach(r => {
      r.oninput = () => { const k = r.dataset.key; cfg[k] = +r.value / 100; q(`output[data-for="${k}"]`).textContent = r.value + '%'; note(save(cfg)); apply(k); };
      r.onchange = () => { if (r.dataset.key === 'volume' && typeof SFX !== 'undefined') SFX.play('gain'); }; // ปล่อยแถบแล้วเล่นเสียงตัวอย่าง
    });
    const clr = q('#btn-clear');
    if (clr) clr.onclick = () => {
      if (!clr.dataset.arm) { clr.dataset.arm = '1'; clr.textContent = 'กดอีกครั้งเพื่อยืนยัน'; setTimeout(() => { delete clr.dataset.arm; clr.textContent = 'ล้างเซฟ'; }, 3000); return; }
      try { localStorage.removeItem('fvnVNSave'); q('#set-note').textContent = 'ล้างเซฟเนื้อเรื่องแล้ว'; } catch (e) { q('#set-note').textContent = 'ล้างไม่ได้'; }
      delete clr.dataset.arm; clr.textContent = 'ล้างเซฟ';
    };
    q('#set-close').onclick = close;
    el.onclick = e => { if (e.target === el) close(); };
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !el.classList.contains('hidden')) close(); });
    paint(); apply('init');
  }
  return { mount, open() { if (!el) return; paint(); el.classList.remove('hidden'); }, close, cfg };
})();
