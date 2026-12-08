/* Рендер кадров серии из timeline.json в build/video/frames */
const fs = require('fs');
const path = require('path');
const { launch, sleep } = require('./driver');

const ROOT = path.join(__dirname, '..', '..');
const TL = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'video', 'timeline.json'), 'utf8'));
const OUT = (process.argv.find((a) => a.startsWith('--out=')) || '').split('=')[1] || path.join(ROOT, 'build', 'video', 'frames');
const FORCE = process.argv.includes('--force');
const ONLY = (process.argv.find((a) => a.startsWith('--shots=')) || '').split('=')[1];
const START = Number((process.argv.find((a) => a.startsWith('--start-frame=')) || '').split('=')[1] || 0);

function pickShots() {
  if (!ONLY) return TL.shots;
  const idx = new Set();
  ONLY.split(',').forEach((part) => {
    if (part.includes('-')) {
      const [a, b] = part.split('-').map(Number);
      for (let i = a; i <= b; i++) idx.add(i - 1);
    } else idx.add(Number(part) - 1);
  });
  return TL.shots.filter((_, i) => idx.has(i));
}

function specFor(shot, frameIndex, frameCount) {
  return {
    frames: frameCount,
    cam: shot.cam,
    lights: shot.lights,
    door: shot.door,
    blank: shot.blank,
    glitch: shot.glitch && frameIndex < 3,
    shake: shot.shake,
    jolt: shot.jolt,
    flash: shot.flash,
    card: shot.card,
    rule: shot.rule,
    cap: shot.cap,
    cap2: shot.cap2,
    foot: shot.foot,
    stamp: shot.stamp,
    camLabel: shot.camLabel,
    ruleIdx: shot.ruleIdx,
    cta: shot.cta,
    noBubble: shot.noBubble,
    dim: shot.dim,
    noLateBubble: shot.noLateBubble,
    rec: 'ЗАПИСЬ 01 / 10'
  };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const page = await launch('http://127.0.0.1:8080/game/index.html?dev=day&clean=1');
  const t0 = Date.now();
  let done = 0;
  try {
    await page.waitFor('!!(window.PVZ && PVZ.game && PVZ.game.scene && PVZ.game.scene.isShift)');
    await page.evaluate('window.requestAnimationFrame = function(){ return 0; }; true');
    await sleep(300);
    await page.evaluate('PVZ.art.drawHUD = function(){}; true');
    await page.evaluate(fs.readFileSync(path.join(__dirname, 'stage.js'), 'utf8'));

    const shots = pickShots();
    let globalFrame = START;
    let timelineFrame = Math.round(shots[0].t0 * TL.fps);
    for (const shot of shots) {
      const n = Math.max(1, Math.round(shot.dur * TL.fps));
      const res = shot.cont ? { ok: true } : await page.evaluate(`__V.setup(${JSON.stringify(shot.setup)}, ${JSON.stringify(shot.params)})`);
      if (shot.cont) await page.evaluate('__V.frameNo = 0; true');
      if (!res || !res.ok) throw new Error('setup failed: ' + shot.id);
      const first = globalFrame;
      const todo = [];
      for (let i = 0; i < n; i++) {
        const file = path.join(OUT, String(first + i).padStart(5, '0') + '.jpg');
        if (FORCE || !fs.existsSync(file)) todo.push([i, file]);
      }
      for (const [i, file] of todo) {
        const spec = specFor(shot, i, n);
        const url = await page.evaluate(`__V.frame(${JSON.stringify(spec)})`);
        fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
        done++;
      }
      // если часть кадров была готова, всё равно прокрутить сцену до конца шота
      if (todo.length !== n) {
        const skip = n - todo.length;
        if (skip > 0) await page.evaluate(`__V.frameNo = ${n}; true`);
      }
      globalFrame += n;
      timelineFrame += n;
      const el = (Date.now() - t0) / 1000;
      const fpsNow = done / Math.max(1, el);
      process.stdout.write(`\r${shot.id} ${n}f  all:${globalFrame}/${Math.round(TL.duration * TL.fps)}  ${fpsNow.toFixed(1)} fps   `);
    }
    console.log('\nDONE', done, 'frames in', ((Date.now() - t0) / 1000).toFixed(1), 's');
    if (page.errors.length) console.log('page errors:', page.errors.slice(0, 5));
  } finally {
    page.close();
  }
}

main().catch((e) => { console.error('\nFAIL', e.message); process.exit(1); });
