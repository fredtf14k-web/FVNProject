'use strict';
/* หน้า Home: ปุ่มเมนู + หน้าต่างตั้งค่า (ตัวหน้าต่างอยู่ใน js/settings.js ใช้ร่วมกับหน้า Battle)
   ค่าตั้งค่าเก็บใน localStorage ชื่อ fvnSettings แล้วเกมการ์ด (js/game/core.js) อ่านไปใช้ */
SETTINGS.mount({ clearSave: true });
document.getElementById('btn-setting').onclick = SETTINGS.open;
MUSIC.play('home'); // เพลงหน้า Home
