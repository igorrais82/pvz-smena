/* Видео-сцена: рендер игры в вертикальный кадр 1080x1920 с титрами и эффектами.
   Загружается в страницу игры через CDP. */
(function () {
  'use strict';
  var PVZ = window.PVZ;
  var W = 1080, H = 1920;
  var FRAME = { x: 0, y: 0, w: 1080, h: 1620 };
  var PAPER = '#efe3cc';
  var INK = '#f4ead8';
  var ACCENT = '#f2994a';
  var DIM = 'rgba(244,234,216,0.55)';
  var DARK = '#120c09';

  var stage = document.createElement('canvas');
  stage.width = W; stage.height = H;
  var S = stage.getContext('2d');
  if (PVZ.meta) PVZ.meta.drawTip = function () {};
  var bgCanvas = document.createElement('canvas');
  bgCanvas.width = 270; bgCanvas.height = 480;
  var BG = bgCanvas.getContext('2d');

  var noise = document.createElement('canvas');
  noise.width = 270; noise.height = 480;
  (function () {
    var n = noise.getContext('2d');
    var img = n.createImageData(270, 480);
    for (var i = 0; i < img.data.length; i += 4) {
      var v = Math.random() * 255;
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v;
      img.data[i + 3] = Math.random() * 70;
    }
    n.putImageData(img, 0, 0);
  })();

  var scan = document.createElement('canvas');
  scan.width = 4; scan.height = 4;
  (function () {
    var n = scan.getContext('2d');
    n.fillStyle = 'rgba(0,0,0,0.22)';
    n.fillRect(0, 0, 4, 2);
  })();

  /* кэши: фон, бумажная рамка, узор сканлайнов */
  var scanPat = S.createPattern(scan, 'repeat');
  var vigGrad = null;
  var bgCache = null;
  var paperFrame = null;
  var wrapCache = {};

  function buildPaperFrame() {
    var pad = 70, w = FRAME.w + pad * 2, h = FRAME.h + pad * 2;
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var x = c.getContext('2d');
    x.shadowColor = 'rgba(0,0,0,0.55)';
    x.shadowBlur = 36;
    x.shadowOffsetY = 14;
    x.fillStyle = '#d8c7ab';
    x.fillRect(pad - 5, pad - 5, FRAME.w + 10, FRAME.h + 10);
    return { canvas: c, pad: pad };
  }

  function buildBg(cam) {
    var c = bgCanvas, x = BG;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, c.width, c.height);
    // вертикальный кроп 9:16 вокруг центра кадра
    var ch = 720 / (cam[2] || 1), cw = ch * 9 / 16;
    var cx = cam[0], cy = cam[1] + (cam[4] - cam[1]) * 0.5;
    var sx = Math.max(0, Math.min(1280 - cw, cx - cw / 2));
    var sy = Math.max(0, Math.min(720 - ch, cy - ch / 2));
    var k = c.width / cw;
    x.save();
    x.filter = 'blur(9px) saturate(0.75) brightness(0.45)';
    x.translate(-sx * k, -sy * k);
    x.scale(k, k);
    if (V.cur && V.cur.s && V.cur.s.draw) V.cur.s.draw(x);
    x.restore();
    return c;
  }

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---------- сцены ---------- */
  var V = window.__V = {};

  function reset(cfg) {
    cfg = cfg || {};
    var data = PVZ.state.data;
    data.tutorialSeen = true;
    data.apps = ['appstore', 'phone', 'terminal', 'market', 'reviews'];
    data.money = cfg.money != null ? cfg.money : 3400;
    data.rating = cfg.rating != null ? cfg.rating : 4.6;
    data.day = cfg.day || 1;
    if (data.boxes) data.boxes.length = 0;
    data.suspicious = { boxes: [], seq: 0, opened: 0, reported: 0, sent: 0, arrived: 0 };
    try {
      var m = PVZ.state.mafiaState();
      m.seen = PVZ.sys.MAFIA_STORIES.map(function (x) { return x.id; });
      data.bossCallDay = 9;
    } catch (e) { /* ignore */ }
    data.cat = cfg.cat === false ? null : (data.cat || { name: 'Мурзик', fur: 'ginger', takenDay: 2, petDay: 0 });
    var s = PVZ.scenes.shift({ day: cfg.day || 1, phase: cfg.phase || 'day', clock: cfg.clock != null ? cfg.clock : 12 * 60 });
    PVZ.game.setScene(s);
    var st = s.debug.st;
    st.shiftOpen = cfg.shiftOpen !== false;
    st.doorOpen = cfg.doorOpen !== false;
    st.lightsOn = cfg.lightsOn !== false;
    st.clock = cfg.clock != null ? cfg.clock : 12 * 60;
    st.spawnT = 1e9;
    st.eventT = 1e9;
    st.npcT = 1e9;
    st.npcSpawned = true;
    st.friendT = 1e9;
    st.bossCallT = 1e9;
    st.catStorySpawned = true;
    st.queue.length = 0;
    st.customer = null;
    st.special = null;
    st.msg = null;
    st.msgT = 0;
    st.tut = null;
    st.dlg = null;
    st.view = 'counter';
    st.viewFade = 0;
    st.drag = null;
    st.held = null;
    st.threat = null;
    st.moment = null;
    st.lateWaiting = false;
    st.smash = null;
    st.catAnim = { anim: 'sit', t: 0 };
    if (cfg.eventT !== false) st.eventT = 1e9;
    // спокойная касса: без случайных событий и без всплывающих подсказок
    st.rush = null;
    st.rushNext = 1e9;
    st.combo = 0;
    return { s: s, st: st, data: data };
  }

  function spawnAt(s, st, kind, opts) {
    opts = opts || {};
    s.debug.spawn(kind || 'pickup');
    var c = st.queue[st.queue.length - 1];
    if (!c) return null;
    st.queue.length = 0;
    st.customer = c;
    c.state = 'atCounter';
    c.moving = false;
    c.arrived = true;
    c.arrivedT = 1;
    c.vx = opts.x != null ? opts.x : 625;
    c.vgy = 800;
    c.vh = 580 * (c.height || 1);
    if (opts.bubble) { c.bubble = opts.bubble; c.bubbleAlpha = 1; }
    if (opts.expr) c.expr = opts.expr;
    if (opts.name) c.name = opts.name;
    if (opts.code) c.code = opts.code;
    if (opts.patience != null) c.patience = opts.patience;
    return c;
  }

  var SETUPS = {
    /* пустой зал у стойки */
    counter: function (p) {
      var r = reset(p);
      r.st.view = 'counter';
      if (p.customer) spawnAt(r.s, r.st, p.customer, p);
      if (p.queue) {
        for (var qi = 0; qi < p.queue; qi++) r.s.debug.spawn('pickup');
      }
      if (p.grom) {
        r.st.day = 2;
        var sp = r.s.debug.special('grom');
        if (sp) {
          var c = sp.c;
          r.st.queue.length = 0;
          r.st.customer = c;
          c.state = 'atCounter';
          c.moving = false;
          c.arrived = true;
          c.arrivedT = 1;
          c.vx = 625; c.vgy = 800; c.vh = 580 * (c.height || 1);
          c.bubble = p.bubble || 'Три недели! Три недели я ждал!';
          c.bubbleAlpha = 1;
          r.st.smash = { t: 0.4, x: 985, y: 470, seed: 4 };
        }
      }
      return r;
    },
    /* зал: дверь, примерочная, стопка посылок */
    hall: function (p) {
      var r = reset(p);
      r.st.view = 'hall';
      if (p.boxes) {
        var kinds = p.boxes === true ? ['ticking', 'meow', 'music'] : p.boxes;
        kinds.forEach(function (k) { PVZ.boxes.add(k, r.st.day); });
      }
      if (p.late) r.st.lateWaiting = true;
      return r;
    },
    /* склад с поставкой */
    warehouse: function (p) {
      var r = reset(p);
      r.st.view = 'warehouse';
      return r;
    },
    /* стеллаж с ячейками */
    rack: function (p) {
      var r = reset(p);
      r.st.view = 'rack';
      r.st.rack = p.rack || 'A';
      return r;
    },
    /* экран терминала */
    terminal: function (p) {
      var r = reset(p);
      r.st.view = 'counter';
      r.s.debug.terminal();
      return r;
    },
    /* ноутбук с приложениями */
    laptop: function (p) {
      var r = reset(p);
      r.st.view = 'counter';
      r.s.debug.laptop();
      if (p.app) r.s.debug.openApp(p.app);
      return r;
    },
    /* меню игры */
    menu: function () {
      PVZ.game.setScene(PVZ.scenes.menu());
      return { s: PVZ.game.scene, st: null };
    },
    /* ночь: закрытая дверь, тень позднего гостя */
    night: function (p) {
      var r = reset(Object.assign({}, p, { phase: 'evening', clock: p.clock != null ? p.clock : 20 * 60 + 30, shiftOpen: false }));
      r.st.view = p.view || 'hall';
      r.st.lightsOn = false;
      r.st.doorOpen = false;
      r.st.cashDone = true;
      if (p.late !== false) r.st.lateWaiting = true;
      return r;
    }
  };

  V.setup = function (name, params) {
    var fn = SETUPS[name];
    if (!fn) throw new Error('unknown setup: ' + name);
    var r = fn(params || {});
    V.cur = r;
    V.frameNo = 0;
    bgCache = null;
    // прогрев: даём сцене устояться
    var warm = (params && params.warm) || 0.6;
    for (var i = 0; i < warm * 30; i++) {
      r.s.update(1 / 30);
      if (r.st) r.st.msg = null;
    }
    return { ok: true, view: r.st && r.st.view };
  };

  /* ---------- отрисовка ---------- */
  function drawSceneInto(ctx, w, h, cam) {
    var s = V.cur && V.cur.s;
    if (!s || !s.draw) return;
    var k = w / cam.w;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    ctx.translate(-cam.x * k, -cam.y * k);
    ctx.scale(k, k);
    s.draw(ctx);
    ctx.restore();
  }

  function camRect(c, k) {
    var z = c[2] + (c[5] - c[2]) * k;
    var x = c[0] + (c[3] - c[0]) * k;
    var y = c[1] + (c[4] - c[1]) * k;
    var sw = 1280 / z, sh = 720 / z;
    x = clamp(x, sw / 2, 1280 - sw / 2);
    y = clamp(y, sh / 2, 720 - sh / 2);
    return { x: x - sw / 2, y: y - sh / 2, w: sw, h: sh };
  }

  /* вертикальный кроп 2:3: кадр заполняет почти весь экран */
  function camRect23(c, k) {
    var z = c[2] + (c[5] - c[2]) * k;
    var zz = 1 + Math.max(0, z - 1) * 0.22;
    var sw = 480 / zz, sh = 720 / zz;
    var x = c[0] + (c[3] - c[0]) * k;
    var y = c[1] + (c[4] - c[1]) * k;
    x = clamp(x, sw / 2, 1280 - sw / 2);
    y = clamp(y, sh / 2, 720 - sh / 2);
    return { x: x - sw / 2, y: y - sh / 2, w: sw, h: sh };
  }

  function tokensOf(t) {
    if (!t) return [];
    if (Array.isArray(t)) return t;
    return [{ s: t, hi: false }];
  }

  function wrap(ctx, toks, maxW) {
    var lines = [], line = [], w = 0;
    var space = ctx.measureText(' ').width;
    toks.forEach(function (tk) {
      var parts = String(tk.s).split(/(\s+)/).filter(function (x) { return x.length; });
      parts.forEach(function (part) {
        if (/^\s+$/.test(part)) {
          if (line.length) { line.push({ s: ' ', hi: false, sp: true }); w += space; }
          return;
        }
        var pw = ctx.measureText(part).width;
        if (w + pw > maxW && line.length) {
          while (line.length && line[line.length - 1].sp) { line.pop(); w -= space; }
          lines.push(line); line = []; w = 0;
        }
        line.push({ s: part, hi: tk.hi });
        w += pw;
      });
    });
    if (line.length) lines.push(line);
    return lines;
  }

  function drawCaption(toks, y, size, maxW, color, hiColor, weight, cx) {
    if (!toks.length) return;
    S.save();
    S.font = (weight || 800) + ' ' + size + 'px "Segoe UI", system-ui, sans-serif';
    S.textBaseline = 'top';
    S.textAlign = 'left';
    S.shadowColor = 'rgba(0,0,0,0.8)';
    S.shadowBlur = 16;
    S.shadowOffsetY = 4;
    var key = size + '|' + maxW + '|' + JSON.stringify(toks);
    var lines = wrapCache[key];
    if (!lines) { lines = wrap(S, toks, maxW); wrapCache[key] = lines; }
    var lh = size * 1.22;
    var total = lines.length * lh;
    var yy = y - total / 2;
    var mid = cx == null ? W / 2 : cx;
    lines.forEach(function (line) {
      var lw = 0;
      line.forEach(function (tk) { lw += S.measureText(tk.s).width; });
      var x = mid - lw / 2;
      line.forEach(function (tk) {
        S.fillStyle = tk.hi ? hiColor : color;
        S.fillText(tk.s, x, yy);
        x += S.measureText(tk.s).width;
      });
      yy += lh;
    });
    S.restore();
  }

  V.frame = function (spec) {
    spec = spec || {};
    var T0 = performance.now();
    var f = V.frameNo++;
    var n = spec.frames || 1;
    var k = n > 1 ? ease(clamp(f / (n - 1), 0, 1)) : 0;

    if (spec.advance !== false && V.cur && V.cur.s) {
      var dt = 1 / 24;
      V.cur.s.update(dt);
      if (V.cur.st) V.cur.st.msg = null;
    }
    if (V.cur && V.cur.st) {
      V.cur.st.specialBanner = 0;
      if (V.cur.st.special) V.cur.st.special.done = true;
      if (V.cur.st.dlg) V.cur.st.dlg = null;
      if (spec.noBubble && V.cur.st.customer) V.cur.st.customer.bubble = null;
      if (spec.lights != null) V.cur.st.lightsOn = spec.lights;
      if (spec.door != null) V.cur.st.doorOpen = spec.door;
    }
    var T1 = performance.now();

    // полноэкранный кадр: вертикальный кроп 2:3, без полей
    S.setTransform(1, 0, 0, 1, 0, 0);
    S.globalAlpha = 1;
    S.fillStyle = DARK;
    S.fillRect(0, 0, W, H);
    var camMain = camRect23(spec.cam || [640, 360, 1, 640, 360, 1], k);
    var shake = spec.shake || 0;
    var sx = Math.sin(f * 7.3) * shake + (spec.jolt ? (Math.random() - 0.5) * spec.jolt : 0);
    var sy = Math.cos(f * 9.1) * shake * 0.7 + (spec.jolt ? (Math.random() - 0.5) * spec.jolt : 0);

    if (!spec.blank) {
      S.save();
      S.translate(sx, sy);
      var savedBubble = null;
      if (spec.noLateBubble && PVZ.art && PVZ.art.bubble) {
        savedBubble = PVZ.art.bubble;
        PVZ.art.bubble = function () {};
      }
      drawSceneInto(S, FRAME.w, FRAME.h, camMain);
      if (savedBubble) PVZ.art.bubble = savedBubble;
      S.restore();
    }
    var T2 = performance.now();

    // доп. затемнение для финальных карточек
    if (spec.dim) {
      S.fillStyle = 'rgba(8,5,4,' + spec.dim + ')';
      S.fillRect(0, 0, W, FRAME.h);
    }

    // нижний градиент под титры
    var gb = S.createLinearGradient(0, 880, 0, H);
    gb.addColorStop(0, 'rgba(10,7,5,0)');
    gb.addColorStop(0.34, 'rgba(10,7,5,0.66)');
    gb.addColorStop(0.58, 'rgba(10,7,5,0.96)');
    gb.addColorStop(1, 'rgba(8,5,4,0.99)');
    S.fillStyle = gb;
    S.fillRect(0, 880, W, H - 880);

    // верхний градиент под шапку
    var gt = S.createLinearGradient(0, 0, 0, 300);
    gt.addColorStop(0, 'rgba(8,5,4,0.88)');
    gt.addColorStop(1, 'rgba(8,5,4,0)');
    S.fillStyle = gt;
    S.fillRect(0, 0, W, 300);

    if (!spec.blank) {
      // виньетка
      if (!vigGrad) {
        vigGrad = S.createRadialGradient(W / 2, FRAME.h * 0.46, FRAME.w * 0.2, W / 2, FRAME.h * 0.46, FRAME.w * 0.95);
        vigGrad.addColorStop(0, 'rgba(0,0,0,0)');
        vigGrad.addColorStop(1, 'rgba(10,6,4,0.5)');
      }
      S.fillStyle = vigGrad;
      S.fillRect(0, 0, W, FRAME.h);

      // сканлайны
      S.save();
      S.globalAlpha = 0.13;
      S.fillStyle = scanPat;
      S.fillRect(0, 0, W, FRAME.h);
      S.restore();

      // глитч на склейке
      if (spec.glitch) {
        S.save();
        for (var g = 0; g < 7; g++) {
          var gy = Math.random() * FRAME.h;
          var gh = 6 + Math.random() * 30;
          var dx = (Math.random() - 0.5) * 70;
          S.drawImage(stage, 0, gy, W, gh, dx, gy, W, gh);
        }
        S.restore();
      }
    }

    // врезка-табло
    if (spec.card) {
      var cd = spec.card;
      var cw = 860, ch = 320, cx = (W - cw) / 2, cy = 380;
      S.save();
      S.shadowColor = 'rgba(0,0,0,0.6)';
      S.shadowBlur = 40;
      S.shadowOffsetY = 12;
      S.fillStyle = 'rgba(9,24,20,0.95)';
      rr(S, cx, cy, cw, ch, 18);
      S.fill();
      S.restore();
      S.save();
      S.strokeStyle = 'rgba(150,220,190,0.28)';
      S.lineWidth = 2;
      rr(S, cx, cy, cw, ch, 18);
      S.stroke();
      S.fillStyle = ACCENT;
      S.fillRect(cx, cy + 40, 8, ch - 80);
      S.textAlign = 'center';
      S.font = '700 22px Consolas, monospace';
      S.fillStyle = 'rgba(180,235,205,0.6)';
      S.fillText(cd.kicker || 'ТЕРМИНАЛ · ПВЗ №14', W / 2, cy + 58);
      S.font = '800 68px "Segoe UI", system-ui, sans-serif';
      S.fillStyle = '#f2f7ef';
      S.fillText(cd.title, W / 2, cy + 160);
      S.font = '600 30px Consolas, monospace';
      S.fillStyle = 'rgba(200,235,215,0.55)';
      S.fillText(cd.sub || '', W / 2, cy + 222);
      S.restore();
    }

    // шапка
    S.save();
    S.font = '700 30px Consolas, monospace';
    S.fillStyle = ACCENT;
    S.textAlign = 'left';
    S.fillText('ПВЗ · СМЕНА', 52, 66);
    S.font = '600 24px Consolas, monospace';
    S.fillStyle = 'rgba(244,234,216,0.45)';
    S.textAlign = 'right';
    S.fillText(spec.rec || 'ЗАПИСЬ 01 / 10', W - 52, 66);
    S.strokeStyle = 'rgba(244,234,216,0.16)';
    S.lineWidth = 2;
    S.beginPath();
    S.moveTo(52, 94);
    S.lineTo(W - 52, 94);
    S.stroke();
    S.restore();

    // метка наблюдения
    S.save();
    S.font = '600 19px Consolas, monospace';
    S.fillStyle = 'rgba(240,230,210,0.66)';
    S.textAlign = 'left';
    S.fillText('● REC  ' + (spec.stamp || '12:07:44'), 52, 136);
    S.textAlign = 'right';
    S.fillStyle = 'rgba(240,230,210,0.42)';
    S.fillText(spec.camLabel || 'КАМЕРА 2', W - 52, 136);
    S.restore();

    // номер и название правила
    if (spec.rule) {
      S.save();
      S.textAlign = 'left';
      S.font = '900 68px Consolas, monospace';
      S.fillStyle = 'rgba(242,153,74,0.85)';
      S.fillText(spec.rule.n, 58, 1142);
      S.font = '700 18px Consolas, monospace';
      S.fillStyle = 'rgba(242,153,74,0.75)';
      S.fillText('ПРАВИЛО', 148, 1100);
      S.font = '800 46px "Segoe UI", system-ui, sans-serif';
      S.fillStyle = PAPER;
      S.shadowColor = 'rgba(0,0,0,0.7)';
      S.shadowBlur = 14;
      S.fillText(spec.rule.title, 148, 1144);
      S.restore();
    }

    // титры
    var capY = (spec.cap2 || spec.cta) ? 1290 : 1435;
    if (spec.cap) {
      drawCaption(tokensOf(spec.cap), capY, 60, 920, INK, ACCENT, 800, 480);
    }
    if (spec.cap2) {
      drawCaption(tokensOf(spec.cap2), 1465, 34, 860, DIM, ACCENT, 600, 480);
    }

    // кнопка-призыв
    if (spec.cta) {
      S.save();
      S.font = '800 40px "Segoe UI", system-ui, sans-serif';
      var tw = S.measureText(spec.cta).width;
      var bw = tw + 84, bh = 90, bx = (W - bw) / 2, by = 1520;
      S.shadowColor = 'rgba(242,153,74,0.45)';
      S.shadowBlur = 34;
      S.fillStyle = ACCENT;
      rr(S, bx, by, bw, bh, 45);
      S.fill();
      S.shadowBlur = 0;
      S.fillStyle = '#2a1708';
      S.textAlign = 'center';
      S.textBaseline = 'middle';
      S.fillText(spec.cta, W / 2, by + bh / 2 + 2);
      S.restore();
    }

    // прогресс правил
    if (spec.ruleIdx) {
      var totalTicks = 8, tw2 = 34, gap = 14;
      var startX = (W - (totalTicks * tw2 + (totalTicks - 1) * gap)) / 2;
      for (var ri = 1; ri <= totalTicks; ri++) {
        var active = ri <= spec.ruleIdx;
        S.fillStyle = active ? (ri === spec.ruleIdx ? ACCENT : 'rgba(242,153,74,0.55)') : 'rgba(244,234,216,0.18)';
        S.fillRect(startX + (ri - 1) * (tw2 + gap), 1740, tw2, 5);
      }
      S.font = '600 22px Consolas, monospace';
      S.fillStyle = 'rgba(244,234,216,0.4)';
      S.textAlign = 'center';
      S.fillText('ПРАВИЛО ' + spec.ruleIdx + ' ИЗ ' + totalTicks, W / 2, 1782);
    }

    // нижняя подпись
    S.save();
    S.font = '600 24px Consolas, monospace';
    S.fillStyle = 'rgba(244,234,216,0.32)';
    S.textAlign = 'center';
    S.fillText(spec.foot || 'ПВЗ: СМЕНА · СКОРО В RUSTORE', W / 2, 1852);
    S.restore();

    // зерно
    S.save();
    S.globalAlpha = 0.055;
    S.globalCompositeOperation = 'overlay';
    for (var i = 0; i < 2; i++) {
      var ox = Math.random() * 810, oy = Math.random() * 1440;
      S.drawImage(noise, ox, oy);
    }
    S.restore();

    // мягкая вспышка
    if (spec.flash) {
      S.fillStyle = 'rgba(255,225,180,' + spec.flash + ')';
      S.fillRect(0, 0, W, H);
    }

    var T3 = performance.now();
    var out = stage.toDataURL('image/jpeg', 0.9);
    V.prof = {
      update: +(T1 - T0).toFixed(1),
      frame: +((typeof T2 === 'number' ? T2 : T1) - T1).toFixed(1),
      overlay: +(T3 - (typeof T2 === 'number' ? T2 : T1)).toFixed(1),
      encode: +(performance.now() - T3).toFixed(1)
    };
    return out;
  };

  V.snap = function (spec) {
    V.frameNo = 0;
    return V.frame(spec);
  };

  /* Постер/обложка: сцена во весь кадр + крупный текст. */
  V.poster = function (cfg) {
    V.setup(cfg.setup, cfg.params || {});
    for (var i = 0; i < 20; i++) V.cur.s.update(1 / 30);
    if (V.cur.st) {
      V.cur.st.msg = null;
      V.cur.st.specialBanner = 0;
      if (V.cur.st.special) V.cur.st.special.done = true;
      if (cfg.lights != null) V.cur.st.lightsOn = cfg.lights;
    }
    var w = cfg.w || 1080, h = cfg.h || 1920;
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var x = cv.getContext('2d');
    var camh = cfg.camh || 720, camw = camh * w / h;
    var cam = { x: cfg.camx - camw / 2, y: cfg.camy - camh / 2, w: camw, h: camh };
    cam.x = Math.max(0, Math.min(1280 - camw, cam.x));
    cam.y = Math.max(0, Math.min(720 - camh, cam.y));
    drawSceneInto(x, w, h, cam);

    if (cfg.dim) {
      x.fillStyle = 'rgba(8,5,4,' + cfg.dim + ')';
      x.fillRect(0, 0, w, h);
    }

    // затемнение сверху и снизу
    var g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(10,7,5,0.92)');
    g.addColorStop(0.34, 'rgba(10,7,5,0.12)');
    g.addColorStop(0.58, 'rgba(10,7,5,0.05)');
    g.addColorStop(1, 'rgba(10,7,5,0.96)');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);

    var unit = h / 1920;
    x.textAlign = 'center';
    x.textBaseline = 'top';

    if (cfg.top) {
      x.font = '700 ' + Math.round(42 * unit) + 'px Consolas, monospace';
      x.fillStyle = ACCENT;
      x.fillText(cfg.top, w / 2, Math.round(150 * unit));
    }

    if (cfg.big) {
      var size = Math.round((cfg.bigSize || 118) * unit);
      var maxW = w - 120;
      x.font = '900 ' + size + 'px "Segoe UI", system-ui, sans-serif';
      var lines = String(cfg.big).split('\n');
      var widest = 0;
      lines.forEach(function (line) { widest = Math.max(widest, x.measureText(line).width); });
      while (widest > maxW && size > 40) {
        size -= 3;
        x.font = '900 ' + size + 'px "Segoe UI", system-ui, sans-serif';
        widest = 0;
        lines.forEach(function (line) { widest = Math.max(widest, x.measureText(line).width); });
      }
      var yy = Math.round(h * (cfg.textY || 0.64));
      lines.forEach(function (line) {
        x.fillStyle = '#f7ecd8';
        x.fillText(line, w / 2, yy);
        yy += size * 1.08;
      });
    }

    if (cfg.small) {
      x.font = '600 ' + Math.round(36 * unit) + 'px Consolas, monospace';
      x.fillStyle = 'rgba(244,234,216,0.7)';
      x.fillText(cfg.small, w / 2, Math.round(h * 0.88));
    }

    // зерно
    x.save();
    x.globalAlpha = 0.06;
    x.globalCompositeOperation = 'overlay';
    for (var k = 0; k < 6; k++) x.drawImage(noise, Math.random() * w, Math.random() * h);
    x.restore();

    return cv.toDataURL('image/jpeg', 0.93);
  };
})();
