/* Собирает таймлайн: реальная озвучка -> длительности кадров -> timeline.json */
const fs = require('fs');
const path = require('path');
const { SHOTS } = require('./episode');

const ROOT = path.join(__dirname, '..', '..');
const FPS = 24;
const LEAD = 0.45;
const TAIL = 1.2;

const VO = (() => {
  const p = path.join(ROOT, 'build', 'video', 'vo.json');
  let meta = null;
  if (fs.existsSync(p)) meta = JSON.parse(fs.readFileSync(p, 'utf8'));
  if (meta && Array.isArray(meta.lines) && meta.lines.length) {
    return { lines: meta.lines, total: meta.total, estimated: false };
  }
  const est = (text) => Math.max(2.2, String(text).split(/\s+/).length * 0.55);
  const BASE = {
    hook: 'Правило первое: если свет в зале уже горит — не входи.',
    intro: 'Меня зовут неважно. Я работал здесь одну смену. Это памятка для следующего.',
    r1: 'Правило один. Свет включай сам. Если он включился до тебя — смена началась без тебя. А смены без сотрудника здесь не бывает.',
    r2: 'Правило два. Открой смену в терминале. Если терминал пишет: смена уже открыта — не переоткрывай. Просто работай быстрее.',
    r3: 'Правило три. Каждую коробку — в свою ячейку. Не влезает — не вскрывай. Поставь у стены, к остальным. Они тоже когда-то не влезли.',
    r4: 'Правило четыре. Никогда не называй код получения вслух. Клиент забыл телефон — введи код сам. Цифры не произноси. Их слышно.',
    r5: 'Правило пять. Если человек кричит и сносит коробки — это Витя. Витя не покупатель. Витя — погода. Чай, скидка, переждать.',
    r6: 'Правило шесть. Посылка тикает — не трогай. Мяукает — покорми. Стучит изнутри — постучи в ответ. Ответили — уходи в подсобку до утра.',
    r7: 'Правило семь. Долг забирают не по времени, а когда в кассе достаточно денег. Пришли раньше — значит, ты плохо считал.',
    last: 'И последнее. Если ты дослушал — ты уже принял смену. Ключ повернулся с той стороны. Начни с первого правила.',
    cat: 'И покорми кота. Он видел больше, чем ты.',
    card: 'Пэ-вэ-зэ. Смена. Десять смен. Один долг. И кот, который ждёт.'
  };
  let t = 0;
  const lines = Object.keys(BASE).map((id) => {
    const dur = est(BASE[id]);
    const o = { id, text: BASE[id], dur: +dur.toFixed(3), start: +t.toFixed(3), end: +(t + dur).toFixed(3), pause: 0.45 };
    t += dur + 0.45;
    return o;
  });
  return { lines, total: +t.toFixed(3), estimated: true };
})();

function plain(s) { return String(s).replace(/\*/g, ''); }
function weight(sh) {
  if (sh.w) return sh.w;
  return Math.max(10, plain(sh.cap).replace(/\s+/g, '').length);
}
function parseCap(s) {
  const out = [];
  String(s).split(/(\*[^*]+\*)/).forEach((part) => {
    if (!part) return;
    if (part.startsWith('*') && part.endsWith('*')) out.push({ s: part.slice(1, -1), hi: true });
    else out.push({ s: part, hi: false });
  });
  return out;
}

const CAM = {
  counter: 'КАМЕРА 2', hall: 'КАМЕРА 1', warehouse: 'КАМЕРА 3', rack: 'КАМЕРА 4',
  terminal: 'ЭКРАН', laptop: 'ЭКРАН', night: 'КАМЕРА 1', menu: 'ЗАПИСЬ'
};
const RULE_IDX = { r1: 1, r2: 2, r3: 3, r4: 4, r5: 5, r6: 6, r7: 7, last: 8, cat: 8, card: 8 };
function pad2(n) { return String(n).padStart(2, '0'); }
function stampOf(params, idx) {
  const m = params && params.clock != null ? params.clock : 12 * 60;
  const sec = (idx * 17 + 11) % 60;
  return pad2(Math.floor(m / 60) % 24) + ':' + pad2(Math.floor(m % 60)) + ':' + pad2(sec);
}

const shots = [];
let t = LEAD;

const MAX_SHOT = 2.75;
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function camPart(cam, p, seed) {
  if (p === 0) return cam;
  const prev = camPart(cam, p - 1, seed);
  const dx = (seed % 2 ? 1 : -1) * (16 + p * 4);
  const dy = -10 - p * 3;
  return [
    +prev[3].toFixed(1), +prev[4].toFixed(1), +prev[5].toFixed(2),
    +clamp(prev[3] + dx, 40, 1240).toFixed(1),
    +clamp(prev[4] + dy, 40, 680).toFixed(1),
    +clamp(prev[5] * 1.12, 1, 6).toFixed(2)
  ];
}

for (const line of VO.lines) {
  const list = SHOTS[line.id];
  if (!list) throw new Error('no shots for ' + line.id);
  const total = line.dur;
  const ws = list.map(weight);
  const sum = ws.reduce((a, b) => a + b, 0);
  let acc = 0;
  list.forEach((sh, i) => {
    const d = i === list.length - 1 ? total - acc : Math.max(1.05, (total * ws[i]) / sum);
    const dur = i === list.length - 1 ? total - acc : Math.min(d, total - acc);
    acc += dur;
    // длинные планы режем на несколько ракурсов, чтобы кадр менялся каждые ~2 секунды
    const parts = Math.max(1, Math.ceil(dur / MAX_SHOT - 0.001));
    const partDur = dur / parts;
    for (let p = 0; p < parts; p++) {
      const id = line.id + '-' + (i + 1) + (parts > 1 ? '.' + (p + 1) : '');
      shots.push({
        id,
        line: line.id,
        cont: p > 0,
        t0: +(t).toFixed(3),
        t1: +(t + partDur).toFixed(3),
        dur: +partDur.toFixed(3),
        cap: parseCap(sh.cap),
        cap2: sh.cap2 ? parseCap(sh.cap2) : null,
        rule: p === 0 ? (sh.rule || null) : null,
        setup: sh.setup,
        params: sh.params || {},
        cam: camPart(sh.cam || [640, 360, 1, 640, 360, 1], p, shots.length),
        lights: sh.lights,
        door: sh.door,
        blank: !!sh.blank,
        glitch: p === 0 ? !!sh.glitch : false,
        shake: sh.shake || 0,
        jolt: p === 0 ? (sh.jolt || 0) : 0,
        flash: p === 0 ? (sh.flash || 0) : 0,
        card: sh.card || null,
        foot: sh.foot || null,
        stamp: stampOf(sh.params, shots.length),
        camLabel: CAM[sh.setup] || 'КАМЕРА 2',
        ruleIdx: RULE_IDX[line.id] || 0,
        cta: sh.cta || null,
        dim: sh.dim || 0,
        noBubble: !!sh.noBubble,
        noLateBubble: !!sh.noLateBubble,
        sfx: p === 0 ? (sh.sfx || []) : []
      });
      t += partDur;
    }
  });
  // пауза между репликами: держим последний кадр, чтобы видео не обгоняло звук
  const pause = line.pause || 0;
  if (pause > 0.02 && shots.length) {
    const last = shots[shots.length - 1];
    const c = last.cam;
    shots.push({
      id: line.id + '-hold',
      line: line.id,
      cont: true,
      hold: true,
      t0: +(t).toFixed(3),
      t1: +(t + pause).toFixed(3),
      dur: +pause.toFixed(3),
      cap: last.cap,
      cap2: last.cap2,
      rule: null,
      setup: last.setup,
      params: last.params,
      cam: [c[3], c[4], c[5], c[3], c[4], c[5]],
      lights: last.lights,
      door: last.door,
      blank: false,
      glitch: false,
      shake: 0,
      jolt: 0,
      flash: 0,
      card: null,
      foot: last.foot,
      stamp: stampOf(last.params, shots.length),
      camLabel: last.camLabel,
      ruleIdx: last.ruleIdx,
      cta: last.cta,
      sfx: []
    });
    t += pause;
  }
}

// финальный выдох: держим последний кадр с призывом
if (TAIL > 0.02 && shots.length) {
  const last = shots[shots.length - 1];
  const c = last.cam;
  shots.push({
    id: 'tail-hold',
    line: last.line,
    cont: true,
    hold: true,
    t0: +(t).toFixed(3),
    t1: +(t + TAIL).toFixed(3),
    dur: +TAIL.toFixed(3),
    cap: last.cap,
    cap2: last.cap2,
    rule: null,
    setup: last.setup,
    params: last.params,
    cam: [c[3], c[4], c[5], c[3], c[4], c[5]],
    lights: last.lights,
    door: last.door,
    blank: false,
    glitch: false,
    shake: 0,
    jolt: 0,
    flash: 0,
    card: null,
    foot: last.foot,
    stamp: last.stamp,
    camLabel: last.camLabel,
    ruleIdx: last.ruleIdx,
    cta: last.cta,
    sfx: []
  });
  t += TAIL;
}

const total = +t.toFixed(3);

const lineMap = new Map();
shots.forEach((s) => {
  const cur = lineMap.get(s.line);
  if (!cur) lineMap.set(s.line, { id: s.line, start: s.t0, end: s.t1 });
  else cur.end = s.t1;
});

const timeline = {
  fps: FPS,
  width: 1080,
  height: 1920,
  lead: LEAD,
  tail: TAIL,
  duration: total,
  shots,
  lines: Array.from(lineMap.values()).map((l) => ({ id: l.id, start: +l.start.toFixed(3), end: +l.end.toFixed(3) }))
};

const dst = path.join(ROOT, 'build', 'video', 'timeline.json');
fs.writeFileSync(dst, JSON.stringify(timeline, null, 1), 'utf8');
console.log('shots:', shots.length, 'duration:', total, '->', dst);
console.log('avg shot:', (shots.reduce((a, s) => a + s.dur, 0) / shots.length).toFixed(2), 's');
