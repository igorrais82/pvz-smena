/* Предрендер музыки для Android-lite: 8 тактов каждой темы в 48 кГц моно.
   Синтез идёт заранее в OfflineAudioContext, затем OGG кодируется в base64-JS
   (game/audio/<тема>.js), который на телефоне играет один AudioBufferSource.
   Запуск: node tools/render-audio.js
   Нужны Chrome/Edge и ffmpeg (libvorbis). */
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.join(__dirname, '..');
const BUILD = path.join(ROOT, 'build', 'audio');
const OUT = path.join(ROOT, 'game', 'audio');
const IDS = ['menu', 'morning', 'day', 'evening', 'mafia', 'lofi', 'night', 'jazz', 'chip', 'classic'];
const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
];

function findChrome() {
  for (const p of CHROME_CANDIDATES) if (fs.existsSync(p)) return p;
  throw new Error('Chrome/Edge не найден');
}

function renderExpr(id) {
  return `(async () => {
    const id = ${JSON.stringify(id)};
    const M = PVZ.music;
    const th = M.THEMES[id];
    const tension = 0.16;
    const bars = 8;
    const sr = 48000;
    const bpm = th.bpm + tension * (th.tempoLift || 0);
    const sd = 60 / Math.max(40, bpm) / 4;
    const barDur = sd * 16;
    const frames = Math.round(barDur * bars * sr);
    const off = new OfflineAudioContext(1, frames, sr);
    const bus = off.createGain();
    bus.gain.value = 1;
    bus.connect(off.destination);
    const slot = off.createGain();
    slot.gain.value = 1;
    slot.connect(bus);
    const nb = off.createBuffer(1, sr * 4, sr);
    const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const old = {
      ctx: M.ctx, bus: M.bus, slots: M.slots, active: M.active,
      themeId: M.themeId, bar: M.bar, tension: M.tension, noiseBuf: M.noiseBuf,
      lite: M.lite, level: M.level
    };
    M.ctx = off; M.bus = bus; M.slots = [{ gain: slot, send: null, theme: id }]; M.active = 0;
    M.themeId = id; M.bar = 0; M.tension = tension; M.noiseBuf = nb; M.lite = true; M.level = 1.3;
    for (let b = 0; b < bars; b++) M.playBar(th, b, b * barDur);
    const rendered = await off.startRendering();
    M.ctx = old.ctx; M.bus = old.bus; M.slots = old.slots; M.active = old.active;
    M.themeId = old.themeId; M.bar = old.bar; M.tension = old.tension; M.noiseBuf = old.noiseBuf;
    M.lite = old.lite; M.level = old.level;

    const d = rendered.getChannelData(0);
    let peak = 0, sum = 0;
    for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; sum += d[i] * d[i]; }
    const bytes = 44 + d.length * 2;
    const ab = new ArrayBuffer(bytes);
    const dv = new DataView(ab);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); dv.setUint32(4, bytes - 8, true); str(8, 'WAVE'); str(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    str(36, 'data'); dv.setUint32(40, d.length * 2, true);
    let o = 44;
    for (let i = 0; i < d.length; i++) {
      const v = Math.max(-1, Math.min(1, d[i]));
      dv.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      o += 2;
    }
    const u8 = new Uint8Array(ab);
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return { wav: btoa(s), seconds: barDur * bars, peak, rms: Math.sqrt(sum / d.length) };
  })()`;
}

async function main() {
  fs.mkdirSync(BUILD, { recursive: true });
  fs.mkdirSync(OUT, { recursive: true });
  const html = path.join(ROOT, 'build', 'audio-render.html');
  fs.writeFileSync(html,
    '<!doctype html><meta charset="utf-8">' +
    '<script src="../game/src/core.js"></script>' +
    '<script src="../game/src/music.js"></script>\n', 'utf8');

  const chrome = findChrome();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pvz-render-'));
  const args = [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--mute-audio',
    '--autoplay-policy=no-user-gesture-required', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--disable-crash-reporter',
    '--window-size=1280,720', '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    'file:///' + html.replace(/\\/g, '/')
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
    }
  });
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  await send('Runtime.enable');
  await new Promise((r) => setTimeout(r, 1400));

  let totalJs = 0, totalAudio = 0;
  for (const id of IDS) {
    const res = await send('Runtime.evaluate', { expression: renderExpr(id), awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) {
      throw new Error(id + ': ' + (res.exceptionDetails.exception?.description || res.exceptionDetails.text));
    }
    const { wav, seconds, peak, rms } = res.result.value;
    const wavPath = path.join(BUILD, id + '.wav');
    const oggPath = path.join(BUILD, id + '.ogg');
    fs.writeFileSync(wavPath, Buffer.from(wav, 'base64'));
    const r = spawnSync('ffmpeg', [
      '-y', '-loglevel', 'error', '-i', wavPath,
      '-ac', '1', '-ar', '48000', '-c:a', 'libvorbis', '-q:a', '4', oggPath
    ], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error('ffmpeg ' + id + ': ' + (r.stderr || r.status));
    const ogg = fs.readFileSync(oggPath);
    const js = '(window.PVZ_AUDIO=window.PVZ_AUDIO||{})[' + JSON.stringify(id) + ']=' +
      JSON.stringify(ogg.toString('base64')) + ';\n';
    fs.writeFileSync(path.join(OUT, id + '.js'), js, 'utf8');
    totalJs += js.length;
    totalAudio += ogg.length;
    console.log(id.padEnd(8) + ' ' + seconds.toFixed(1) + ' с  peak ' + peak.toFixed(3) +
      '  rms ' + rms.toFixed(4) + '  ogg ' + Math.round(ogg.length / 1024) + ' КБ');
  }
  ws.close();
  proc.kill();
  console.log('Готово: ' + IDS.length + ' тем; OGG ' + Math.round(totalAudio / 1024) +
    ' КБ, JS-base64 ' + Math.round(totalJs / 1024) + ' КБ → game/audio/');
}

main().catch((e) => { console.error('FAIL ' + (e && e.stack || e)); process.exit(1); });
