const fs = require('fs');
const path = require('path');
const { launch, sleep } = require('./driver');
const ROOT = path.join(__dirname, '..', '..');
const TL = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'video', 'timeline.json'), 'utf8'));

(async () => {
  const page = await launch('http://127.0.0.1:8080/game/index.html?dev=day&clean=1');
  try {
    await page.waitFor('!!(window.PVZ && PVZ.game && PVZ.game.scene && PVZ.game.scene.isShift)');
    await page.evaluate('window.requestAnimationFrame = function(){ return 0; }; true');
    await sleep(300);
    await page.evaluate('PVZ.art.drawHUD = function(){}; true');
    await page.evaluate(fs.readFileSync(path.join(__dirname, 'stage.js'), 'utf8'));

    for (const shot of TL.shots.slice(0, 4)) {
      const t0 = Date.now();
      await page.evaluate(`__V.setup(${JSON.stringify(shot.setup)}, ${JSON.stringify(shot.params)})`);
      const tSetup = Date.now() - t0;
      let sum = { update: 0, frame: 0, overlay: 0, encode: 0 }, len = 0, rt = 0;
      const n = Math.min(12, Math.round(shot.dur * 24));
      for (let i = 0; i < n; i++) {
        const t = Date.now();
        const url = await page.evaluate(`__V.frame(${JSON.stringify({ frames: n, cam: shot.cam, rule: shot.rule, cap: shot.cap, cap2: shot.cap2, blank: shot.blank, glitch: shot.glitch, shake: shot.shake, jolt: shot.jolt, card: shot.card, lights: shot.lights })})`);
        rt += Date.now() - t;
        len += url.length;
        const p = await page.evaluate('__V.prof');
        for (const k in sum) sum[k] += p[k];
      }
      console.log(shot.id, 'setup', tSetup + 'ms', 'rt', (rt / n).toFixed(0), 'ms',
        'prof', Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, (v / n).toFixed(1)])),
        'url', (len / n / 1024).toFixed(0) + 'KB');
    }
  } finally {
    page.close();
  }
})();
