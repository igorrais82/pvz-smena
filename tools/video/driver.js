/* Мини-клиент Chrome DevTools Protocol для рендера видео. */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
];

function findChrome() {
  for (const p of CHROME_CANDIDATES) if (fs.existsSync(p)) return p;
  throw new Error('Chrome/Edge not found');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch(url, opts = {}) {
  const chrome = findChrome();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pvz-video-'));
  const proc = spawn(chrome, [
    '--headless=new', '--hide-scrollbars', '--mute-audio',
    '--autoplay-policy=no-user-gesture-required', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions',
    '--force-device-scale-factor=1',
    '--window-size=1280,720',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    url
  ], { stdio: 'ignore' });

  let port = 0;
  for (let i = 0; i < 200 && !port; i++) {
    await sleep(100);
    try {
      const txt = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8');
      port = parseInt(txt.split(/\r?\n/)[0], 10);
    } catch (e) { /* wait */ }
  }
  if (!port) { proc.kill(); throw new Error('DevTools port not found'); }

  let target = null;
  for (let i = 0; i < 100 && !target; i++) {
    await sleep(100);
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      target = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    } catch (e) { /* wait */ }
  }
  if (!target) { proc.kill(); throw new Error('CDP target not found'); }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const errors = [];

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const msgId = ++id;
    pending.set(msgId, { resolve, reject });
    ws.send(JSON.stringify({ id: msgId, method, params }));
  });

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message));
      else p.resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      errors.push((d.exception && (d.exception.description || d.exception.value)) || d.text);
    }
  });

  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  await send('Runtime.enable');
  await send('Page.enable');

  async function evaluate(expression, awaitPromise = true) {
    const r = await send('Runtime.evaluate', {
      expression, awaitPromise, returnByValue: true
    });
    if (r.exceptionDetails) {
      const e = r.exceptionDetails.exception;
      throw new Error('eval: ' + ((e && (e.description || e.value)) || r.exceptionDetails.text));
    }
    return r.result && r.result.value;
  }

  async function waitFor(expr, timeoutMs = 20000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      try {
        if (await evaluate(expr)) return true;
      } catch (e) { /* not ready */ }
      await sleep(150);
    }
    throw new Error('timeout waiting for ' + expr);
  }

  return {
    evaluate, waitFor, errors,
    close() {
      try { ws.close(); } catch (e) { /* ignore */ }
      try { proc.kill(); } catch (e) { /* ignore */ }
    }
  };
}

module.exports = { launch, sleep };
