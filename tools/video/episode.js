/* Монтажный лист эпизода 1: кадры, камеры, титры, звуки.
   Длительности считаются от реальной озвучки (vo.json). */

const RULES = {
  r1: { n: '01', title: 'СВЕТ' },
  r2: { n: '02', title: 'ТЕРМИНАЛ' },
  r3: { n: '03', title: 'ЯЧЕЙКИ' },
  r4: { n: '04', title: 'КОД' },
  r5: { n: '05', title: 'ВИТЯ' },
  r6: { n: '06', title: 'ЗВУКИ' },
  r7: { n: '07', title: 'ДОЛГ' },
  last: { n: '08', title: 'СМЕНА' }
};

/* cap: строка, *звёздочками* — акцент. cam: [x0,y0,z0, x1,y1,z1] */
const SHOTS = {
  hook: [
    { cap: 'Правило первое:', rule: { n: '01', title: 'СВЕТ' }, setup: 'counter', params: { lightsOn: false, clock: 7 * 60 + 40 }, cam: [640, 360, 1.35, 640, 360, 1.2], lights: false, blank: true, glitch: true, sfx: ['boom'], w: 14 },
    { cap: 'если свет в зале *уже горит* —', setup: 'hall', params: { lightsOn: false, clock: 19 * 60 + 20 }, cam: [665, 318, 1.65, 665, 318, 1.4], lights: false, sfx: ['lamp'] },
    { cap: '*не входи.*', setup: 'hall', params: { lightsOn: false, clock: 19 * 60 + 20 }, cam: [495, 333, 4.0, 495, 333, 4.8], lights: false, sfx: ['switch'], glitch: true }
  ],
  intro: [
    { cap: 'Меня зовут *неважно.*', setup: 'counter', params: { clock: 11 * 60, queue: 0 }, cam: [640, 380, 1.02, 640, 360, 1.12], sfx: ['drone'] },
    { cap: 'Я работал здесь *одну смену.*', setup: 'hall', params: { clock: 11 * 60 }, cam: [640, 360, 1.0, 400, 350, 1.12], sfx: ['steps'] },
    { cap: 'Это памятка *для следующего.*', setup: 'hall', params: { clock: 11 * 60 }, cam: [392, 310, 2.35, 392, 310, 2.1], sfx: ['paper'] }
  ],
  r1: [
    { cap: 'Правило один.', rule: RULES.r1, setup: 'hall', params: { lightsOn: false, clock: 19 * 60 + 20 }, cam: [640, 360, 1.0, 640, 360, 1.08], lights: false, sfx: ['boom'], w: 18 },
    { cap: 'Свет включай *сам.*', setup: 'hall', params: { lightsOn: false, clock: 19 * 60 + 20 }, cam: [495, 333, 3.9, 495, 333, 3.2], lights: false, sfx: ['switch'] },
    { cap: 'Если он включился *до тебя* —', setup: 'hall', params: { clock: 12 * 60 }, cam: [640, 340, 1.12, 640, 340, 1.0], sfx: ['lamp'] },
    { cap: 'смена началась *без тебя.*', setup: 'counter', params: { clock: 12 * 60 }, cam: [640, 400, 1.25, 640, 380, 1.1], sfx: ['clock'] },
    { cap: 'А смены без сотрудника здесь *не бывает.*', setup: 'counter', params: { clock: 12 * 60 }, cam: [700, 470, 1.45, 760, 470, 1.6], sfx: ['whisper'] }
  ],
  r2: [
    { cap: 'Правило два.', rule: RULES.r2, setup: 'counter', params: { clock: 9 * 60 + 3 }, cam: [640, 360, 1.0, 640, 360, 1.1], sfx: ['boom'], w: 18 },
    { cap: 'Открой смену *в терминале.*', setup: 'laptop', params: { clock: 9 * 60 + 3, app: 'terminal' }, cam: [831, 440, 1.85, 831, 440, 2.15], sfx: ['ui'] },
    { cap: 'Если терминал пишет:', setup: 'terminal', params: { clock: 9 * 60 + 3 }, cam: [640, 360, 1.35, 640, 360, 1.25], card: { title: 'СМЕНА УЖЕ ОТКРЫТА', sub: 'сотрудник: не определён' }, sfx: ['beep'] },
    { cap: '*не переоткрывай.*', setup: 'terminal', params: { clock: 9 * 60 + 3 }, cam: [640, 340, 1.6, 640, 340, 1.75], card: { title: 'СМЕНА УЖЕ ОТКРЫТА', sub: 'сотрудник: не определён' }, sfx: ['scanFail'], glitch: true },
    { cap: 'Просто *работай быстрее.*', setup: 'counter', params: { clock: 12 * 60, queue: 4, warm: 2.4 }, cam: [640, 360, 1.1, 700, 360, 1.25], sfx: ['crowd'] }
  ],
  r3: [
    { cap: 'Правило три.', rule: RULES.r3, setup: 'warehouse', params: { clock: 10 * 60 }, cam: [640, 360, 1.0, 640, 360, 1.1], sfx: ['boom'], w: 18 },
    { cap: 'Каждую коробку — *в свою ячейку.*', setup: 'warehouse', params: { clock: 10 * 60 }, cam: [570, 520, 1.7, 540, 520, 1.95], sfx: ['box'] },
    { cap: 'Не влезает — *не вскрывай.*', setup: 'rack', params: { clock: 10 * 60, rack: 'A' }, cam: [640, 360, 1.15, 660, 360, 1.3], sfx: ['tape'] },
    { cap: 'Поставь у стены, *к остальным.*', setup: 'hall', params: { clock: 10 * 60, boxes: ['ticking', 'meow', 'music', 'snore'] }, cam: [165, 600, 2.15, 150, 600, 2.5], sfx: ['box'] },
    { cap: 'Они тоже *когда-то не влезли.*', setup: 'hall', params: { clock: 10 * 60, boxes: ['ticking', 'meow', 'music', 'snore'] }, cam: [158, 610, 2.8, 158, 610, 3.3], sfx: ['tick'] }
  ],
  r4: [
    { cap: 'Правило четыре.', rule: RULES.r4, setup: 'counter', params: { clock: 13 * 60, customer: 'pickup', bubble: 'Вот мой код получения.' }, cam: [640, 360, 1.0, 640, 360, 1.1], sfx: ['boom'], w: 18 },
    { cap: 'Никогда не называй код *вслух.*', setup: 'counter', params: { clock: 13 * 60, customer: 'pickup', bubble: 'Вот мой код получения.' }, cam: [742, 478, 2.7, 742, 478, 3.2], sfx: ['beep'], noBubble: true },
    { cap: 'Клиент забыл телефон —', setup: 'counter', params: { clock: 13 * 60, customer: 'pickup', bubble: 'Я забыл телефон. Продиктуйте?' }, cam: [602, 268, 2.15, 602, 268, 2.35], sfx: ['ui'] },
    { cap: 'введи код *сам.*', setup: 'terminal', params: { clock: 13 * 60 }, cam: [700, 380, 1.6, 700, 380, 1.85], sfx: ['key'] },
    { cap: 'Цифры не произноси. *Их слышно.*', setup: 'terminal', params: { clock: 13 * 60 }, cam: [470, 300, 2.2, 500, 310, 2.5], card: { title: '5061', sub: 'код получения · не произноси вслух' }, sfx: ['whisper'], glitch: true }
  ],
  r5: [
    { cap: 'Правило пять.', rule: RULES.r5, setup: 'counter', params: { clock: 15 * 60, grom: true }, cam: [625, 360, 1.1, 625, 360, 1.2], sfx: ['boom'], w: 18 },
    { cap: 'Если человек кричит и *сносит коробки* —', setup: 'counter', params: { clock: 15 * 60, grom: true }, cam: [830, 390, 1.7, 900, 400, 1.5], sfx: ['smash'], shake: 2.2, jolt: 10, noBubble: true },
    { cap: 'это *Витя.*', setup: 'counter', params: { clock: 15 * 60, grom: true }, cam: [620, 270, 2.0, 620, 270, 2.2], sfx: ['hit'], jolt: 6, noBubble: true },
    { cap: 'Витя *не покупатель.*', setup: 'counter', params: { clock: 15 * 60, grom: true, queue: 2, warm: 2.2 }, cam: [625, 360, 1.2, 625, 360, 1.3], sfx: ['crowd'] },
    { cap: 'Витя — *погода.*', setup: 'hall', params: { clock: 16 * 60 }, cam: [640, 300, 1.9, 640, 300, 1.7], sfx: ['wind'] },
    { cap: 'Чай, скидка, *переждать.*', setup: 'counter', params: { clock: 15 * 60, grom: true }, cam: [1041, 639, 3.0, 1041, 639, 2.5], sfx: ['cup'], noBubble: true }
  ],
  r6: [
    { cap: 'Правило шесть.', rule: RULES.r6, setup: 'hall', params: { lightsOn: false, clock: 19 * 60 + 30, boxes: ['ticking', 'meow', 'music'] }, cam: [610, 380, 1.0, 610, 380, 1.08], lights: false, sfx: ['boom'], w: 18 },
    { cap: 'Посылка тикает — *не трогай.*', setup: 'hall', params: { lightsOn: false, clock: 19 * 60 + 30, boxes: ['ticking'] }, cam: [160, 600, 2.8, 160, 600, 3.4], lights: false, sfx: ['tick'] },
    { cap: 'Мяукает — *покорми.*', setup: 'counter', params: { clock: 17 * 60 }, cam: [1162, 630, 2.9, 1162, 630, 2.4], sfx: ['meow'] },
    { cap: 'Стучит изнутри — *постучи в ответ.*', setup: 'hall', params: { lightsOn: false, clock: 19 * 60 + 30, boxes: ['snore'] }, cam: [160, 600, 3.5, 160, 600, 2.9], lights: false, sfx: ['knock'] },
    { cap: 'Ответили —', setup: 'hall', params: { lightsOn: false, clock: 19 * 60 + 30, boxes: ['ticking', 'meow', 'music'] }, cam: [640, 380, 1.05, 640, 380, 1.25], lights: false, sfx: ['knock2'], glitch: true },
    { cap: 'уходи в подсобку *до утра.*', setup: 'night', params: { view: 'hall' }, cam: [640, 520, 1.7, 640, 520, 1.85], lights: false, sfx: ['drone'], noLateBubble: true }
  ],
  r7: [
    { cap: 'Правило семь.', rule: RULES.r7, setup: 'night', params: { view: 'hall' }, cam: [640, 550, 1.85, 640, 550, 2.0], lights: false, sfx: ['boom'], w: 18, noLateBubble: true },
    { cap: 'Долг забирают *не по времени,*', setup: 'night', params: { view: 'hall' }, cam: [640, 550, 1.95, 640, 550, 2.15], lights: false, sfx: ['knock'], noLateBubble: true },
    { cap: 'а когда в кассе *достаточно денег.*', setup: 'counter', params: { phase: 'evening', clock: 20 * 60 + 10, shiftOpen: false }, cam: [416, 661, 2.0, 416, 661, 1.8], sfx: ['cash'] },
    { cap: 'Пришли раньше —', setup: 'night', params: { view: 'hall' }, cam: [665, 550, 1.9, 665, 550, 2.05], lights: false, sfx: ['hit'], jolt: 5, noLateBubble: true },
    { cap: 'значит, ты *плохо считал.*', setup: 'counter', params: { clock: 20 * 60 }, cam: [420, 245, 3.0, 420, 245, 3.6], sfx: ['clock'] }
  ],
  last: [
    { cap: 'И последнее.', rule: RULES.last, setup: 'counter', params: { lightsOn: false, clock: 20 * 60 + 40 }, cam: [640, 360, 1.15, 640, 360, 1.02], lights: false, blank: true, sfx: ['boom'], glitch: true, w: 20 },
    { cap: 'Если ты дослушал — ты *уже принял смену.*', setup: 'counter', params: { lightsOn: false, clock: 20 * 60 + 40 }, cam: [640, 400, 1.3, 640, 380, 1.12], lights: false, sfx: ['drone'] },
    { cap: 'Ключ повернулся *с той стороны.*', setup: 'night', params: { view: 'hall' }, cam: [665, 550, 1.9, 665, 550, 2.1], lights: false, sfx: ['lock'], jolt: 3, noLateBubble: true },
    { cap: '*Начни с первого правила.*', setup: 'hall', params: { lightsOn: false, clock: 19 * 60 + 20, boxes: ['ticking', 'meow', 'music'] }, cam: [610, 380, 1.0, 610, 380, 1.1], lights: false, sfx: ['switch'], glitch: true }
  ],
  cat: [
    { cap: 'И *покорми кота.*', setup: 'counter', params: { clock: 18 * 60, cat: true }, cam: [1162, 630, 2.7, 1162, 630, 2.3], sfx: ['meow'] },
    { cap: 'Он видел *больше, чем ты.*', setup: 'counter', params: { clock: 18 * 60, cat: true }, cam: [1165, 600, 4.2, 1165, 600, 5.0], sfx: ['heart'], flash: 0.05 }
  ],
  card: [
    { cap: 'Пэ-вэ-зэ. *Смена.*', setup: 'menu', params: {}, cam: [640, 400, 1.22, 640, 400, 1.26], foot: 'ПВЗ: СМЕНА · СКОРО В RUSTORE', sfx: ['warm'], dim: 0.34 },
    { cap: 'Десять смен. Один долг. И кот, который *ждёт.*', setup: 'menu', params: {}, cam: [640, 400, 1.28, 640, 400, 1.22], foot: 'ПВЗ: СМЕНА · СКОРО В RUSTORE', cap2: 'СМЕНА 2 — УЖЕ ЗАВТРА', cta: 'СКОРО В RUSTORE', sfx: ['warm'], dim: 0.34 }
  ]
};

module.exports = { SHOTS, RULES };
