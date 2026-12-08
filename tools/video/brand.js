/* Брендинг канала: аватар и баннер */
const fs = require('fs');
const path = require('path');
const { launch, sleep } = require('./driver');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'store', 'video');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const page = await launch('http://127.0.0.1:8080/game/index.html?dev=day&clean=1');
  try {
    await page.waitFor('!!(window.PVZ && PVZ.game && PVZ.game.scene && PVZ.game.scene.isShift)');
    await page.evaluate('window.requestAnimationFrame = function(){ return 0; }; true');
    await sleep(300);
    await page.evaluate('PVZ.art.drawHUD = function(){}; true');
    await page.evaluate(fs.readFileSync(path.join(__dirname, 'stage.js'), 'utf8'));

    const banner = await page.evaluate(`__V.poster(${JSON.stringify({
      w: 2048, h: 1152, setup: 'counter', params: { clock: 12 * 60 }, camx: 640, camy: 360, camh: 720,
      dim: 0.58, big: 'ПВЗ: Смена', bigSize: 156, textY: 0.4,
      small: 'ПРАВИЛА СМЕНЫ · СКОРО В RUSTORE', top: ''
    })})`);
    fs.writeFileSync(path.join(OUT, 'brand-banner.jpg'), Buffer.from(banner.split(',')[1], 'base64'));
    console.log('brand-banner.jpg ok');

    fs.copyFileSync(path.join(ROOT, 'game', 'icon-512.png'), path.join(OUT, 'brand-avatar.png'));
    console.log('brand-avatar.png ok');
  } finally {
    page.close();
  }
})();
