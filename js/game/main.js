'use strict';
/* ผูก Event + เริ่มเกม (ต้องโหลดไฟล์ท้ายสุด) */
/* ===== ผูก Event ===== */
$('arena').addEventListener('click', e => {
  const db = e.target.closest('.dissolve-btn');
  if (db) { // กด 2 ครั้งเพื่อยืนยัน (กันกดพลาด)
    const id = +db.dataset.dissolve;
    if (S.arm === id) { S.arm = null; dissolve('p', S.p.heroes.find(h => h.id === id)); } else S.arm = id;
    return render();
  }
  if (S.arm) { S.arm = null; render(); }
  if (holdShown) { holdShown = false; return; } // กดค้างอ่านสกิล ไม่นับเป็นการสั่งงาน
  const el = e.target.closest('.unit'); if (el) onUnit(+el.dataset.id);
});
$('hand').addEventListener('click', e => { const el = e.target.closest('.magic-card'); if (el) onCard(+el.dataset.i); });
$('btn-phase').onclick = nextPhase;
$('btn-burn').onclick = () => { S.burn = !S.burn; S.sel = []; render(); };
$('btn-heroes').onclick = openHeroes;
$('hero-close').onclick = () => $('hero-modal').classList.add('hidden');
$('hero-list').onclick = e => {
  if (holdShown) { holdShown = false; return; } // กดค้างอ่านสกิล ไม่นับเป็นการอัญเชิญ
  const el = e.target.closest('.unit'); if (!el || el.classList.contains('disabled')) return;
  summon('p', el.dataset.k); $('hero-modal').classList.add('hidden'); render();
};
document.querySelectorAll('.mode-btn').forEach(b => b.onclick = () => {
  S.mode = S.mode === b.dataset.mode ? null : b.dataset.mode; S.pending = null; render();
});
$('btn-restart').onclick = init;
// ตั้งค่าระหว่างเล่น: เสียง/เพลงปรับทันทีใน settings.js · อนิเมชัน/ความเร็วบอท/ตัวนับเวลา ปรับค่า CFG ของเกมให้ทันที
SETTINGS.mount({ onChange: c => {
  Object.assign(CFG, c);
  document.body.classList.toggle('fx', !!CFG.anim); VFX.enable(CFG.anim);
} });
$('btn-setting').onclick = SETTINGS.open;
// ยอมแพ้: เปิดหน้าต่างยืนยัน → ยืนยันแล้วกลับหน้า Home (เวลานับเฟสหยุดระหว่างเปิดหน้าต่างนี้)
$('btn-quit').onclick = () => $('quit-modal').classList.remove('hidden');
$('quit-no').onclick = () => $('quit-modal').classList.add('hidden');
$('quit-yes').onclick = () => { S.over = true; location.href = 'index.html'; };
init();
