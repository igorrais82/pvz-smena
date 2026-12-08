/* Горизонтальная обложка под правило 1 */
const fs = require('fs');
const path = require('path');
const { launch, sleep } = require('./driver');
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'store', 'video');

(async () => {
  const page = await launch('http://127.0.0.1:8080/game/index.html?dev=day&clean=1');
  try {
    await page.waitFor('!!(window.PVZ && PVZ.game && PVZ.game.scene && PVZ.game.scene.isShift)');
    await page.evaluate('window.requestAnimationFrame = function(){ return 0; }; true');
    await sleep(300);
    await page.evaluate('PVZ.art.drawHUD = function(){}; true');
    await page.evaluate(fs.readFileSync(path.join(__dirname, 'stage.js'), 'utf8'));
    const url = await page.evaluate(`__V.poster(${JSON.stringify({
      w: 1280, h: 720, setup: 'hall', params: { lightsOn: false, clock: 19 * 60 + 20 },
      camx: 640, camy: 360, camh: 720, dim: 0.18,
      top: 'ПРАВИЛО №1', big: 'НЕ ВХОДИ', bigSize: 330, textY: 0.5, small: ''
    })})`);
    fs.writeFileSync(path.join(OUT, 'cover-wide-hall.jpg'), Buffer.from(url.split(',')[1], 'base64'));
    console.log('cover-wide-hall.jpg ok');
  } finally {
    page.close();
  }
})();
