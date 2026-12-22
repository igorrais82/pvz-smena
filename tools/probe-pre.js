/* Проверка предрендеренного аудиорежима Android-lite в реальном браузере:
   грузит игру с ?audio=lite, ждёт декодирования OGG-буфера, переключает
   темы/тишину и проверяет fallback на live-синтез.
   Запуск: node tools/probe-pre.js */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
];
function findChrome() {
  for (const p of CHROME_CANDIDATES) if (fs.existsSync(p)) return p;
  throw new Error('Chrome/Edge не найден');
}

const EXPR = `(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const M = PVZ.music;
  const errors = [];
  const snap = () => ({
    pre: M.pre, lite: M.lite, themeId: M.themeId, wanted: M.preWanted,
    voices: M.preVoices.map((v) => ({ id: v.id, level: +v.level.toFixed(3), target: v.target })),
    loaded: Object.keys(M.preBufs || {}),
    durations: Object.keys(M.preBufs || {}).reduce((o, k) => { o[k] = +M.preBufs[k].duration.toFixed(2); return o; }, {})
  });
  for (let i = 0; i < 80; i++) {
    if (M.pre && M.preBufs && M.preBufs.menu && M.preVoices.length && M.themeId === 'menu') break;
    await wait(100);
  }
  const initial = snap();
  if (!M.pre) errors.push('pre-режим не включился');
  if (M.themeId !== 'menu') errors.push('в меню не заиграл буфер menu: ' + M.themeId);
  if (!M.preBufs || !M.preBufs.menu) errors.push('буфер menu не декодирован');
  if (M.preVoices.length !== 1) errors.push('ожидался 1 голос в меню, сейчас ' + M.preVoices.length);
  if (M.bar !== 0 && M.themeId === 'menu') { /* bar сбрасывается в 0 при старте голоса */ }

  // переключение станции на «Ночной эфир»
  M.setTrack(2);
  await wait(1000);
  const night = snap();
  if (M.themeId !== 'night') errors.push('не переключился на night: ' + M.themeId);
  if (!M.preBufs || !M.preBufs.night) errors.push('буфер night не декодирован');

  // «Тишина» должна погасить голоса и дать themeId === ''
  M.setSilent(true);
  await wait(1500);
  const silent = snap();
  if (M.themeId !== '') errors.push('«Тишина» не выключила тему: ' + M.themeId);
  if (M.preVoices.length !== 0) errors.push('после «Тишины» остались голоса: ' + M.preVoices.length);

  // возврат к обычному радио
  M.setSilent(false);
  M.setTrack(1);
  await wait(1500);
  const back = snap();
  if (M.themeId !== 'menu') errors.push('после тишины не вернулась тема меню: ' + M.themeId);
  if (M.preVoices.length !== 1) errors.push('после возврата ожидался 1 голос: ' + M.preVoices.length);

  // fallback: если буферы сломались/не загрузились — live-синтез подхватывает тему
  M.preFail();
  await wait(800);
  const fallback = { pre: M.pre, themeId: M.themeId, hadScheduled: !!M.nextBarTime, ctxTime: M.ctx ? +M.ctx.currentTime.toFixed(2) : 0 };
  if (M.pre) errors.push('fallback не выключил pre-режим');
  if (M.themeId !== 'menu') errors.push('fallback live-синтеза не запустил тему: ' + M.themeId);

  return { errors, initial, night, silent, back, fallback };
})()`;

async function main() {
  const chrome = findChrome();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pvz-pre-'));
  const entry = 'file:///' + path.join(__dirname, '..', 'game', 'index.html').replace(/\\/g, '/') + '?audio=lite';
  const args = [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--mute-audio',
    '--autoplay-policy=no-user-gesture-required', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--disable-crash-reporter',
    '--window-size=1280,720', '--remote-debugging-port=0',
    `--user-data-dir=${profile}`, entry
  ];
  const proc = spawn(chrome, args, { stdio: 'ignore' });
  let port = 0;
  for (let i = 0; i < 120 && !port; i++) {
    await new Promise((r) => setTimeout(r, 120));
    try {
      port = parseInt(fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split(/\r?\n/)[0], 10);
    } catch (e) { /* ещё поднимается */ }
  }
  if (!port) { proc.kill(); throw new Error('DevTools port not found'); }
  let target = null;
  for (let i = 0; i < 80 && !target; i++) {
    await new Promise((r) => setTimeout(r, 120));
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    } catch (e) { /* ещё поднимается */ }
  }
  if (!target) { proc.kill(); throw new Error('CDP target not found'); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let seq = 0;
  const pending = new Map();
  const logs = [];
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const msgId = ++seq;
    pending.set(msgId, { resolve, reject });
    ws.send(JSON.stringify({ id: msgId, method, params }));
  });
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      logs.push('[EXCEPTION] ' + (d.exception && (d.exception.description || d.exception.value) || d.text));
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      logs.push('[console.error] ' + msg.params.args.map((a) => a.value || a.description).join(' '));
    }
  });
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  await send('Runtime.enable');
  await new Promise((r) => setTimeout(r, 1200));
  const res = await send('Runtime.evaluate', { expression: EXPR, awaitPromise: true, returnByValue: true });
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.exception && res.exceptionDetails.exception.description || res.exceptionDetails.text);
  }
  const out = res.result.value;
  ws.close();
  proc.kill();
  console.log(JSON.stringify(out, null, 2));
  if (logs.length) console.log(logs.join('\n'));
  if ((out.errors && out.errors.length) || logs.length) {
    console.error('ПРОБЛЕМЫ:\n' + ((out.errors || []).concat(logs).join('\n')));
    setTimeout(() => process.exit(1), 200);
  } else {
    console.log('ПРЕДРЕНДЕР ОК: буферы декодируются, темы переключаются, тишина и fallback работают');
    setTimeout(() => process.exit(0), 200);
  }
}
main().catch((e) => { console.error('FAIL ' + (e && e.stack || e)); process.exit(1); });
