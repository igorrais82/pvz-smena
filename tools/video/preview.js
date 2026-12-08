/* Быстрый предпросмотр выбранных кадров таймлайна: node tools/video/preview.js 18 19 20 */
const fs = require('fs');
const path = require('path');
const { launch, sleep } = require('./driver');

const ROOT = path.join(__dirname, '..', '..');
const TL = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'video', 'timeline.json'), 'utf8'));
const OUT = path.join(ROOT, 'build', 'video', 'preview');
const idxs = process.argv.slice(2).map(Number).filter((n) => n > 0);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const page = await launch('http://127.0.0.1:8080/game/index.html?dev=day&clean=1');
  try {
    await page.waitFor('!!(window.PVZ && PVZ.game && PVZ.game.scene && PVZ.game.scene.isShift)');
    await page.evaluate('window.requestAnimationFrame = function(){ return 0; }; true');
    await sleep(300);
    await page.evaluate('PVZ.art.drawHUD = function(){}; true');
    await page.evaluate(fs.readFileSync(path.join(__dirname, 'stage.js'), 'utf8'));

    for (const n of idxs) {
      const shot = TL.shots[n - 1];
      if (!shot) continue;
      await page.evaluate(`__V.setup(${JSON.stringify(shot.setup)}, ${JSON.stringify(shot.params)})`);
      const frames = Math.max(1, Math.round(shot.dur * TL.fps));
      for (const [tag, i] of [['a', 0], ['b', Math.floor(frames / 2)]]) {
        const spec = {
          frames, cam: shot.cam, rule: shot.rule, cap: shot.cap, cap2: shot.cap2,
          blank: shot.blank, glitch: false, shake: shot.shake, jolt: shot.jolt,
          card: shot.card, lights: shot.lights, door: shot.door, stamp: shot.stamp,
          camLabel: shot.camLabel, foot: shot.foot
        };
        await page.evaluate(`__V.frameNo = ${i}; true`);
        const url = await page.evaluate(`__V.frame(${JSON.stringify(spec)})`);
        fs.writeFileSync(path.join(OUT, String(n).padStart(2, '0') + tag + '.jpg'), Buffer.from(url.split(',')[1], 'base64'));
      }
      console.log(n, shot.id, 'ok');
    }
  } finally {
    page.close();
  }
})();
