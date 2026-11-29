/* Предполётная проверка перед публикацией в RuStore.
   node tools/check-rustore.js        — проверки, которые можно сделать без сети;
   node tools/check-rustore.js --sdk  — дополнительно требовать заполненные
                                        идентификаторы из консоли (для сборки rustore).

   Скрипт не заменяет модерацию, но ловит самые частые причины отказа:
   плейсхолдеры в конфиге, иконка с альфой или чужого размера, мало скриншотов,
   незаполненный контакт в политике, релизный флаг в собранной игре. */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const wantSdk = process.argv.includes('--sdk');
const errors = [];
const warnings = [];
const ok = [];

function fail(msg) { errors.push(msg); }
function warn(msg) { warnings.push(msg); }
function pass(msg) { ok.push(msg); }

/* ---------- PNG: размер и альфа-канал без сторонних библиотек ---------- */
function pngInfo(file) {
  const buf = fs.readFileSync(file);
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf[24];
  const colorType = buf[25]; // 0 gray, 2 rgb, 3 palette, 4 gray+alpha, 6 rgba
  return { width, height, bitDepth, colorType, hasAlpha: colorType === 4 || colorType === 6 };
}

/* ---------- Иконка 512×512 для карточки ---------- */
const icon = path.join(ROOT, 'store', 'icon-512.png');
if (!fs.existsSync(icon)) {
  fail('нет store/icon-512.png — иконка карточки RuStore');
} else {
  const info = pngInfo(icon);
  if (!info) fail('store/icon-512.png не PNG');
  else {
    if (info.width !== 512 || info.height !== 512) fail('иконка карточки ' + info.width + '×' + info.height + ', нужна 512×512');
    else pass('иконка карточки 512×512');
    if (info.hasAlpha) warn('в иконке есть альфа-канал: RuStore просит фон без прозрачности');
    else pass('иконка без альфа-канала');
  }
}

/* ---------- Скриншоты: ≥3, горизонтальные, без сильного разброса ---------- */
const storeDir = path.join(ROOT, 'store');
const shots = fs.existsSync(storeDir)
  ? fs.readdirSync(storeDir).filter(f => /^\d.*\.png$/i.test(f))
  : [];
if (shots.length < 3) fail('скриншотов ' + shots.length + ', RuStore требует не меньше 3');
else pass('скриншотов: ' + shots.length);
let badShot = null;
for (const s of shots) {
  const info = pngInfo(path.join(storeDir, s));
  if (!info) { badShot = s + ' (не PNG)'; break; }
  if (info.width <= info.height) { badShot = s + ' (' + info.width + '×' + info.height + ', нужен горизонтальный)'; break; }
  if (info.width < 1280) { badShot = s + ' (' + info.width + ' px по ширине, лучше ≥1280)'; break; }
}
if (badShot) fail('скриншот не подходит: ' + badShot);
else if (shots.length >= 3) pass('скриншоты горизонтальные, ≥1280 px');

/* ---------- Идентификаторы для сборки rustore ---------- */
const rc = path.join(ROOT, 'android', 'app', 'src', 'rustore', 'res', 'values', 'rustore.xml');
if (!fs.existsSync(rc)) {
  fail('нет android/app/src/rustore/res/values/rustore.xml');
} else {
  const xml = fs.readFileSync(rc, 'utf8');
  const appId = (/name="CONSOLE_APPLICATION_ID"[^>]*>([^<]*)</.exec(xml) || [])[1] || '';
  const scheme = (/name="APP_SCHEME"[^>]*>([^<]*)</.exec(xml) || [])[1] || '';
  const slot = (/name="VK_REWARDED_SLOT_ID"[^>]*>([^<]*)</.exec(xml) || [])[1] || '';
  if (!/^\d+$/.test(appId.trim()) || appId.trim() === '000000') {
    (wantSdk ? fail : warn)('CONSOLE_APPLICATION_ID не заполнен — платежи не заработают');
  } else pass('CONSOLE_APPLICATION_ID заполнен: ' + appId.trim());
  if (!/^[a-z][a-z0-9.]*$/.test(scheme.trim())) {
    (wantSdk ? fail : warn)('APP_SCHEME не похож на схему RFC-3986: ' + scheme);
  } else pass('APP_SCHEME: ' + scheme.trim());
  if (!/^\d+$/.test(slot.trim()) || slot.trim() === '000000') {
    (wantSdk ? fail : warn)('VK_REWARDED_SLOT_ID не заполнен — реклама не заработает');
  } else pass('VK_REWARDED_SLOT_ID заполнен: ' + slot.trim());
}

/* ---------- Контакт в политике конфиденциальности ---------- */
const priv = path.join(ROOT, 'privacy.html');
if (!fs.existsSync(priv)) {
  fail('нет privacy.html — ссылку на политику требует RuStore');
} else {
  const html = fs.readFileSync(priv, 'utf8');
  const mails = [...html.matchAll(/[\w.+-]+@[\w-]+\.[\w.-]+/g)].map(m => m[0]);
  const real = mails.filter(m => !/example\.(com|org|ru)|@mail\.test|change\.me/i.test(m));
  if (!real.length) (wantSdk ? fail : warn)('в политике нет рабочей почты (сейчас только плейсхолдеры)');
  else pass('контакт в политике: ' + real[0]);
  if (!/реклам/i.test(html)) warn('в политике не описан раздел про рекламу');
  if (!/RuStore/.test(html)) warn('в политике не упомянут RuStore как платёжный агент');
  if (!/редакц/i.test(html)) warn('в политике не указана дата редакции');
}

/* ---------- Собранная игра: релизный флаг и версия ---------- */
const built = path.join(ROOT, 'dist', 'game', 'index.html');
if (!fs.existsSync(built)) {
  warn('dist/game не собран — запустите node tools/build.js');
} else {
  const html = fs.readFileSync(built, 'utf8');
  if (!/PVZ_RELEASE\s*=\s*true/.test(html)) fail('в dist/game/index.html нет PVZ_RELEASE — в магазин уйдёт сборка с читами');
  else pass('релизный флаг в dist/game');
  const devBtn = /handleDevTap|drawDev/.test(html);
  if (devBtn) warn('в собранной игре упоминаются DEV-функции (проверьте, что выключены флагом)');
}

/* ---------- APK ---------- */
const apk = path.join(ROOT, 'dist', 'PVZ-Smena.apk');
if (!fs.existsSync(apk)) {
  warn('dist/PVZ-Smena.apk не найден — APK ещё не собран');
} else {
  pass('APK: ' + Math.round(fs.statSync(apk).size / 1024) + ' КБ');
}

/* ---------- Карточка: тексты и маркировка ---------- */
const card = path.join(ROOT, 'store', 'CARD.md');
if (!fs.existsSync(card)) {
  fail('нет store/CARD.md — тексты карточки с маркировкой 16+ и покупок');
} else {
  const md = fs.readFileSync(card, 'utf8');
  if (!/16\+/.test(md)) fail('в карточке нет возрастного рейтинга 16+');
  if (!/внутриигров/i.test(md)) fail('в карточке нет пометки о внутриигровых покупках');
  if (!/политик/i.test(md)) fail('в карточке нет ссылки на политику конфиденциальности');
  // проверяем только копируемые блоки (``` … ```), а не пояснения вокруг
  const copyable = md.split('```').filter((_, i) => i % 2 === 1).join('\n').toLowerCase();
  const banned = ['лучший', 'лучшая', 'лучшие', 'секретный', 'секретная', 'официальный', 'официальное', '№1', '#1'];
  const hit = banned.filter(w => copyable.includes(w.toLowerCase()));
  if (hit.length) fail('в текстах карточки запрещённые RuStore слова: ' + hit.join(', '));
  if (!hit.length) pass('в текстах карточки нет запрещённых формулировок');
}

/* ---------- Отчёт ---------- */
console.log('\nПроверка RuStore' + (wantSdk ? ' (режим сборки с SDK)' : '') + '\n');
ok.forEach(s => console.log('  ok   ' + s));
warnings.forEach(s => console.log('  wait ' + s));
errors.forEach(s => console.log('  FAIL ' + s));
console.log('');
if (errors.length) {
  console.log('Не готово к публикации: ' + errors.length + ' ошибок, ' + warnings.length + ' предупреждений.');
  process.exit(1);
}
console.log('Ошибок нет. Предупреждений: ' + warnings.length + '.');
