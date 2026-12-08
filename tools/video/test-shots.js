/* Проба кадров: рендерит несколько сцен в build/video/test/*.jpg */
const fs = require('fs');
const path = require('path');
const { launch, sleep } = require('./driver');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'build', 'video', 'test');

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const page = await launch('http://127.0.0.1:8080/game/index.html?dev=day&clean=1');
  try {
    await page.waitFor('!!(window.PVZ && PVZ.game && PVZ.game.scene && PVZ.game.scene.isShift)');
    await page.evaluate('window.requestAnimationFrame = function(){ return 0; }; true');
    await sleep(300);
    await page.evaluate('PVZ.art.drawHUD = function(){}; true');
    await page.evaluate(fs.readFileSync(path.join(__dirname, 'stage.js'), 'utf8'));

    const tests = [
      ['01-counter', { setup: 'counter', params: {}, cam: [640, 360, 1, 640, 360, 1] }],
      ['02-hall-dark', { setup: 'hall', params: { boxes: ['ticking', 'meow', 'music'], lightsOn: false, clock: 19 * 60 + 20 }, cam: [640, 380, 1.15, 640, 380, 1.0], lights: false }],
      ['03-warehouse', { setup: 'warehouse', params: {}, cam: [640, 360, 1, 640, 360, 1] }],
      ['04-grom', { setup: 'counter', params: { grom: true }, cam: [760, 380, 1.35, 760, 380, 1.2] }],
      ['05-cat', { setup: 'counter', params: {}, cam: [1090, 600, 2.6, 1090, 600, 2.6] }],
      ['06-terminal', { setup: 'terminal', params: {}, cam: [640, 360, 1, 640, 360, 1] }],
      ['07-menu', { setup: 'menu', params: {}, cam: [640, 360, 1, 640, 360, 1] }],
      ['08-night', { setup: 'night', params: {}, cam: [640, 360, 1.1, 640, 360, 1.0] }],
      ['09-hall-lit', { setup: 'hall', params: {}, cam: [640, 360, 1, 640, 360, 1] }],
      ['10-rack', { setup: 'rack', params: { rack: 'A' }, cam: [640, 360, 1, 640, 360, 1] }]
    ];

    for (const [name, spec] of tests) {
      const st = await page.evaluate(`__V.setup(${JSON.stringify(spec.setup)}, ${JSON.stringify(spec.params)})`);
      const info = await page.evaluate(`JSON.stringify({lights: __V.cur.st && __V.cur.st.lightsOn, door: __V.cur.st && __V.cur.st.doorOpen, view: __V.cur.st && __V.cur.st.view, boxes: __V.cur.st && __V.cur.st.view})`);
      console.log(name, st, info);
      const url = await page.evaluate(`__V.snap(${JSON.stringify({ cam: spec.cam, frames: 1, lights: spec.lights, door: spec.door, rule: { n: '01', title: 'СВЕТ' }, cap: 'Проверка кадра. Если свет в зале уже горит — не входи.' })})`);
      fs.writeFileSync(path.join(OUT, name + '.jpg'), Buffer.from(url.split(',')[1], 'base64'));
    }
  } finally {
    page.close();
  }
}

main().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
