const fs = require('fs');
const path = require('path');
const { launch, sleep } = require('./driver');

(async () => {
  const page = await launch('http://127.0.0.1:8080/game/index.html?dev=day&clean=1');
  try {
    await page.waitFor('!!(window.PVZ && PVZ.game && PVZ.game.scene && PVZ.game.scene.isShift)');
    await page.evaluate('window.requestAnimationFrame = function(){ return 0; }; true');
    await sleep(300);
    const out = {};
    for (const view of ['hall', 'counter', 'warehouse', 'rack']) {
      await page.evaluate(`(() => { const s=PVZ.game.scene, st=s.debug.st; st.view='${view}'; st.clock=11*60; st.shiftOpen=true; st.doorOpen=true; st.lightsOn=true; st.customer=null; st.queue.length=0; st.msg=null; s.update(0.01); return 1; })()`);
      const hots = await page.evaluate(`JSON.stringify((PVZ.game.scene.debug.st.hots||[]).map(h=>({id:h.id,label:h.label,rect:h.rect})))`);
      out[view] = JSON.parse(hots);
    }
    console.log(JSON.stringify(out, null, 1));
  } finally {
    page.close();
  }
})();
