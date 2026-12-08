/* Сборка финального mp4: кадры + микс + субтитры */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const BUILD = path.join(ROOT, 'build', 'video');
const OUTDIR = path.join(ROOT, 'store', 'video');
const TL = JSON.parse(fs.readFileSync(path.join(BUILD, 'timeline.json'), 'utf8'));

function ts(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.round((sec - Math.floor(sec)) * 1000);
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' +
    String(s).padStart(2, '0') + ',' + String(ms).padStart(3, '0');
}

function writeSrt() {
  const rows = [];
  let n = 1;
  TL.shots.forEach((sh) => {
    const text = (sh.cap || []).map((t) => t.s).join('').replace(/\s+/g, ' ').trim();
    if (!text) return;
    const last = rows[rows.length - 1];
    if (sh.cont && last && last.text === text) { last.end = sh.t1; return; }
    rows.push({ start: sh.t0, end: sh.t1, text });
  });
  const body = rows.map((r) => n++ + '\n' + ts(r.start + 0.05) + ' --> ' + ts(r.end - 0.05) + '\n' + r.text + '\n').join('\n');
  const dst = path.join(OUTDIR, 'pvz-smena-episode-01.srt');
  fs.writeFileSync(dst, body, 'utf8');
  console.log('srt:', dst, rows.length, 'cues');
}

function ffmpeg(args) {
  const r = spawnSync('ffmpeg', args, { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ffmpeg failed');
}

function main() {
  fs.mkdirSync(OUTDIR, { recursive: true });
  writeSrt();

  const out = path.join(OUTDIR, 'pvz-smena-episode-01.mp4');
  ffmpeg([
    '-y', '-v', 'error', '-stats',
    '-framerate', String(TL.fps),
    '-i', path.join(BUILD, 'frames', '%05d.jpg'),
    '-i', path.join(BUILD, 'mix.wav'),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '19',
    '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.2',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '44100',
    '-movflags', '+faststart',
    '-shortest',
    out
  ]);
  const st = fs.statSync(out);
  console.log('video:', out, (st.size / 1048576).toFixed(1) + ' MB');
}

main();
