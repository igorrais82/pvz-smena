/* Обложки для публикации */
const fs = require('fs');
const path = require('path');
const { launch, sleep } = require('./driver');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'store', 'video');

const COVERS = [
  {
    file: 'cover-vertical-cat.jpg', w: 1080, h: 1920,
    setup: 'counter', params: { clock: 18 * 60, cat: true }, camx: 1140, camy: 620, camh: 380,
    top: 'ПРАВИЛО 11', big: 'ОН НЕ ГОЛОДЕН.\nОН ЖДЁТ.', small: 'ПВЗ: СМЕНА · СКОРО В RUSTORE', bigSize: 96, textY: 0.78
  },
  {
    file: 'cover-vertical-grom.jpg', w: 1080, h: 1920,
    setup: 'counter', params: { clock: 15 * 60, grom: true }, camx: 640, camy: 330,
    top: 'ПРАВИЛО 05', big: 'ВИТЯ —\nНЕ ПОКУПАТЕЛЬ.', small: 'ПВЗ: СМЕНА · СКОРО В RUSTORE'
  },
  {
    file: 'cover-vertical-hall.jpg', w: 1080, h: 1920,
    setup: 'hall', params: { lightsOn: false, clock: 19 * 60 + 20 }, camx: 640, camy: 360,
    top: 'ПРАВИЛО 01', big: 'ЕСЛИ СВЕТ\nУЖЕ ГОРИТ —\nНЕ ВХОДИ.', small: 'ПВЗ: СМЕНА · СКОРО В RUSTORE', bigSize: 104
  },
  {
    file: 'cover-wide.jpg', w: 1280, h: 720,
    setup: 'counter', params: { clock: 15 * 60, grom: true }, camx: 640, camy: 330,
    top: 'ПРАВИЛО 05', big: 'ВИТЯ — НЕ ПОКУПАТЕЛЬ', small: 'ПВЗ: СМЕНА · СКОРО В RUSTORE', bigSize: 92
  }
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const page = await launch('http://127.0.0.1:8080/game/index.html?dev=day&clean=1');
  try {
    await page.waitFor('!!(window.PVZ && PVZ.game && PVZ.game.scene && PVZ.game.scene.isShift)');
    await page.evaluate('window.requestAnimationFrame = function(){ return 0; }; true');
    await sleep(300);
    await page.evaluate('PVZ.art.drawHUD = function(){}; true');
    await page.evaluate(fs.readFileSync(path.join(__dirname, 'stage.js'), 'utf8'));
    for (const c of COVERS) {
      const url = await page.evaluate(`__V.poster(${JSON.stringify(c)})`);
      fs.writeFileSync(path.join(OUT, c.file), Buffer.from(url.split(',')[1], 'base64'));
      console.log(c.file, 'ok');
    }
  } finally {
    page.close();
  }
})();
