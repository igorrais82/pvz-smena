/* ПВЗ: Смена — запуск, игровой цикл, пауза, переходы, платформенные мосты */
(function () {
  'use strict';
  var PVZ = window.PVZ;
  var U = PVZ.util;

  var G = (PVZ.game = {
    W: 1280,
    H: 720,
    scale: 1,
    canvas: null,
    ctx: null,
    scene: null,
    t: 0,
    paused: false,
    trans: null,
    pauseBtns: [],
    perf: { acc: 0, n: 0, low: false },
    last: 0
  });

  PVZ.logical = { w: 1280, h: 720 };

  function isTouch() {
    return ('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0;
  }
  PVZ.isTouch = isTouch;

  function setupResolution() {
    var canvas = G.canvas;
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var ua = navigator.userAgent || '';
    var android = /Android/i.test(ua);
    var lowPower = android && ((navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 4) <= 3);
    PVZ.lowPower = lowPower;
    if (PVZ.art) PVZ.art.lowPower = lowPower;
    G.mobile = /Android|iPhone|iPad|Mobile/i.test(ua);
    // На Android рисуем в 1280×720: это освобождает CPU/GPU под WebAudio
    // и снижает риск underrun-ов на разных моделях.
    var scale = (lowPower || android) ? 1 : (dpr >= 2 ? 1.25 : 1);
    G.scale = scale;
    canvas.width = Math.round(1280 * scale);
    canvas.height = Math.round(720 * scale);
    G.ctx.setTransform(scale, 0, 0, scale, 0, 0);
    G.ctx.imageSmoothingEnabled = true;
    // на телефоне/планшете текст крупнее, иначе 11 px логических нечитаемы
    applyTextScale();
    // запас справа под DOM-кнопки звука и полного экрана: 42×2 + отступы,
    // пересчитанные в логические пиксели канваса
    try {
      var cw = canvas.getBoundingClientRect().width || 1280;
      var k = 1280 / Math.max(1, cw);
      if (PVZ.art) PVZ.art.safeRight = Math.min(320, Math.round(112 * k));
    } catch (e) { /* раскладка ещё не готова — останется значение по умолчанию */ }
    placeOverlayButtons();
  }

  /* Кнопки звука и полного экрана живут в DOM, а не на канвасе. На широких
     окнах они уезжали в чёрные поля мимо игры, а в ровном 16:9 налезали на
     правую карточку HUD. Прибиваем их к правому верхнему углу самой игры. */
  function placeOverlayButtons() {
    var tr = document.getElementById('topright');
    if (!tr || !G.canvas) return;
    var r = G.canvas.getBoundingClientRect();
    if (!r || !r.width) return;
    var vw = document.documentElement.clientWidth || window.innerWidth || 1280;
    var right = Math.max(0, Math.round(vw - r.right));
    var top = Math.max(0, Math.round(r.top));
    tr.style.right = 'calc(' + (right + 10) + 'px + env(safe-area-inset-right, 0px))';
    tr.style.top = 'calc(' + (top + 10) + 'px + env(safe-area-inset-top, 0px))';
  }
  PVZ.placeOverlayButtons = placeOverlayButtons;

  /* Крупный текст: авто по размеру экрана, но игрок может переопределить через ?ui= */
  function applyTextScale() {
    var params = new URLSearchParams(location.search);
    var forced = parseFloat(params.get('ui') || '');
    var w = window.innerWidth || 1280;
    var h = window.innerHeight || 720;
    // телефон/небольшой планшет: компактный HUD и крупнее шрифт.
    // G.mobile — страховка для WebView, где ширина может прийти больше 1000.
    var compact = !!(G.mobile && isTouch()) || w < 1000 || h < 540;
    var v;
    if (forced > 0) v = forced;
    else if (compact) v = w < 760 ? 1.38 : 1.3;
    else v = w < 1150 ? 1.06 : 1;
    if (PVZ.art && PVZ.art.setCompact) PVZ.art.setCompact(compact);
    if (PVZ.art && PVZ.art.setTextScale) PVZ.art.setTextScale(v);
  }

  G.setScene = function (s) {
    if (G.scene && G.scene.exit) {
      try { G.scene.exit(); } catch (e) { console.warn(e); }
    }
    G.scene = s;
    if (s && s.enter) {
      try { s.enter(G); } catch (e) { console.error(e); }
    }
  };

  G.goto = function (s) {
    if (G.trans) return;
    G.trans = { phase: 'out', a: 0, s: s };
  };

  /* сохранить игру вместе с состоянием смены */
  G.persist = function () {
    if (G.scene && G.scene.isShift && G.scene.serialize) {
      try { PVZ.state.data.shift = G.scene.serialize(); } catch (e) { /* ignore */ }
    }
    PVZ.state.save();
  };

  G.togglePause = function () {
    if (G.trans) return;
    G.paused = !G.paused;
    if (G.paused) {
      PVZ.audio.ui();
      G.pauseBtns = [
        { id: 'resume', rect: { x: 490, y: 262, w: 300, h: 56 }, label: 'Продолжить' },
        { id: 'sound', rect: { x: 490, y: 326, w: 300, h: 46 }, label: (PVZ.state.data && PVZ.state.data.settings.sound) ? 'Звук: вкл' : 'Звук: выкл' },
        { id: 'diff', rect: { x: 490, y: 380, w: 300, h: 46 }, label: 'Режим: ' + (PVZ.state.isCalm() ? 'спокойный' : 'обычный') },
        { id: 'ads', rect: { x: 490, y: 434, w: 300, h: 46 }, label: (PVZ.ads && PVZ.ads.consent && PVZ.ads.consent()) ? 'Реклама: персональная' : 'Реклама: обезличенная' },
        { id: 'menu', rect: { x: 490, y: 488, w: 300, h: 46 }, label: 'Сохранить и в меню' }
      ];
      G.persist();
    }
  };

  /* кнопка "Назад" на Android */
  G.onAndroidBack = function () {
    if (G.paused) { G.paused = false; return 'resume'; }
    if (G.scene && G.scene.isCollection) {
      G.goto(PVZ.scenes.menu());
      return 'back';
    }
    if (G.scene && G.scene.isMenu) return 'exit';
    G.togglePause();
    return 'paused';
  };

  G.drawPause = function (ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(8,5,4,0.72)';
    ctx.fillRect(0, 0, 1280, 720);
    PVZ.art.paper(ctx, 400, 168, 480, 430, {
      r: 8, step: 24, marginX: 52, tape: true, torn: true, seed: 2.4
    });
    PVZ.art.txt(ctx, 'ПАУЗА', 640, 232, 34, '#7a3b2e', 800, 'center');
    G.pauseBtns.forEach(function (b) {
      var hov = U.hit(b.rect, PVZ.input.x, PVZ.input.y) && !PVZ.input.touch;
      PVZ.art.button(ctx, b.rect, b.label, { hover: hov, size: 20, paper: true });
    });
    PVZ.art.txt(ctx, 'Смена сохраняется автоматически — можно закрыть игру', 640, 566, 13, 'rgba(70,82,92,0.65)', 600, 'center');
    ctx.restore();
  };

  G.onTapPause = function (x, y) {
    for (var i = 0; i < G.pauseBtns.length; i++) {
      var b = G.pauseBtns[i];
      if (U.hit(b.rect, x, y)) {
        PVZ.audio.click();
        if (b.id === 'resume') G.paused = false;
        else if (b.id === 'menu') {
          G.paused = false;
          G.persist();
          G.goto(PVZ.scenes.menu());
        } else if (b.id === 'sound') {
          PVZ.state.data.settings.sound = !PVZ.state.data.settings.sound;
          PVZ.audio.muted = !PVZ.state.data.settings.sound;
          b.label = PVZ.state.data.settings.sound ? 'Звук: вкл' : 'Звук: выкл';
          G.persist();
        } else if (b.id === 'diff') {
          PVZ.state.data.settings.difficulty = PVZ.state.isCalm() ? 'normal' : 'calm';
          b.label = 'Режим: ' + (PVZ.state.isCalm() ? 'спокойный' : 'обычный');
          G.persist();
        } else if (b.id === 'ads') {
          if (PVZ.ads && PVZ.ads.setConsent) {
            PVZ.ads.setConsent(!PVZ.ads.consent());
            b.label = PVZ.ads.consent() ? 'Реклама: персональная' : 'Реклама: обезличенная';
          }
        }
        return;
      }
    }
  };

  function loop(ts) {
    var rawDt = G.last ? Math.max(0, (ts - G.last) / 1000) : 0.016;
    var dt = Math.min(0.05, rawDt);
    G.last = ts;
    G.t += dt;

    // адаптивное качество: если мобильник не тянет, убираем лишние эффекты
    if (!G.perf.low && G.mobile && PVZ.art && !PVZ.art.lowPower) {
      G.perf.acc += Math.min(0.2, rawDt);
      G.perf.n++;
      if (G.perf.acc >= 3.5) {
        var fps = G.perf.n / G.perf.acc;
        G.perf.acc = 0;
        G.perf.n = 0;
        if (fps < 45) {
          G.perf.low = true;
          PVZ.art.lowPower = true;
          if (G.scale > 1) {
            G.scale = 1;
            G.canvas.width = 1280;
            G.canvas.height = 720;
            G.ctx.setTransform(1, 0, 0, 1, 0, 0);
            G.ctx.imageSmoothingEnabled = true;
          }
        }
      }
    }

    // переход между сценами — мягкое затухание
    if (G.trans) {
      if (G.trans.phase === 'out') {
        G.trans.a += dt * 3.2;
        if (G.trans.a >= 1) {
          G.trans.a = 1;
          G.setScene(G.trans.s);
          G.trans.phase = 'in';
        }
      } else {
        G.trans.a -= dt * 3.2;
        if (G.trans.a <= 0) {
          G.trans.a = 0;
          G.trans = null;
        }
      }
    }

    if (!G.paused && G.scene && G.scene.update) {
      try { G.scene.update(dt); } catch (e) { G.lastError = String(e && e.stack || e).split('\n').slice(0, 2).join(' '); console.error(e); }
    }

    // музыка подстраивается под обстановку в зале
    try {
      var tension = G.scene && G.scene.musicTension ? G.scene.musicTension() : 0.16;
      var mood = G.scene && G.scene.musicMood ? G.scene.musicMood() : 'calm';
      var phase = G.scene && G.scene.musicPhase ? G.scene.musicPhase() : null;
      PVZ.music.update(dt, G.paused ? 0.08 : tension, mood, phase);
    } catch (e) { /* музыка не должна ломать игру */ }

    var ctx = G.ctx;
    ctx.setTransform(G.scale, 0, 0, G.scale, 0, 0);
    ctx.clearRect(0, 0, 1280, 720);
    if (G.scene && G.scene.draw) {
      try { G.scene.draw(ctx); } catch (e) { G.lastError = String(e && e.stack || e).split('\n').slice(0, 2).join(' '); console.error(e); }
    }
    if (G.paused) G.drawPause(ctx);
    if (G.trans) PVZ.art.fade(ctx, G.trans.a, '#0d0a08');
    if (G.lastError) {
      ctx.save();
      ctx.fillStyle = 'rgba(150,28,20,0.94)';
      ctx.fillRect(0, 684, 1280, 36);
      ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffe8e0';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('JS ERROR: ' + G.lastError, 10, 702);
      ctx.restore();
    }

    requestAnimationFrame(loop);
  }

  /* ---------------- запуск ---------------- */
  function addManifest() {
    // под file:// манифест не грузится (CORS), и не нужен: он для установки PWA
    if (location.protocol === 'file:' || !document.createElement) return;
    var link = document.createElement('link');
    link.rel = 'manifest';
    link.href = 'manifest.webmanifest';
    var head = document.head || document.documentElement;
    if (head && typeof head.appendChild === 'function') head.appendChild(link);
  }

  function boot() {
    var canvas = document.getElementById('game');
    G.canvas = canvas;
    G.ctx = canvas.getContext('2d');
    setupResolution();
    addManifest();
    window.addEventListener('resize', setupResolution);
    window.addEventListener('orientationchange', function () { setTimeout(setupResolution, 250); });
    // канвас получает окончательный размер после первой раскладки — ещё раз
    // выравниваем кнопки на следующем кадре и после полной загрузки
    requestAnimationFrame(placeOverlayButtons);
    window.addEventListener('load', placeOverlayButtons);

    PVZ.input.init(canvas);

    // звук
    var soundBtn = document.getElementById('btn-sound');
    var saved = PVZ.state.load();
    var soundOn = saved ? saved.settings.sound !== false : true;
    PVZ.audio.muted = !soundOn;
    soundBtn.classList.toggle('off', !soundOn);
    soundBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      PVZ.audio.resume();
      PVZ.audio.muted = !PVZ.audio.muted;
      if (PVZ.state.data) {
        PVZ.state.data.settings.sound = !PVZ.audio.muted;
        G.persist();
      }
      soundBtn.classList.toggle('off', PVZ.audio.muted);
      if (!PVZ.audio.muted) PVZ.audio.click();
    });

    // полный экран
    var fullBtn = document.getElementById('btn-full');
    fullBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var d = document;
      if (!d.fullscreenElement && !d.webkitFullscreenElement) {
        (d.documentElement.requestFullscreen || d.documentElement.webkitRequestFullscreen || function () {}).call(d.documentElement);
      } else {
        (d.exitFullscreen || d.webkitExitFullscreen || function () {}).call(d);
      }
    });

    // пауза при уходе из приложения
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && G.scene && !G.paused && G.scene.isShift) {
        G.togglePause();
        G.persist();
      }
    });

    // первичное состояние
    if (!PVZ.state.data) {
      PVZ.state.data = PVZ.state.fresh();
    }
    PVZ.state.data.settings.sound = !PVZ.audio.muted;
    // согласие на персонализацию рекламы — в нативный SDK до первого ролика
    try { if (PVZ.ads && PVZ.ads.applyConsent) PVZ.ads.applyConsent(); } catch (e) { /* рекламы может не быть */ }
    // громкость и тема фона из приложения «Радио ПВЗ»
    try {
      if (PVZ.state.hasApp('radio')) {
        PVZ.apps.applyRadio(PVZ.state.data.radioStation == null ? 2 : PVZ.state.data.radioStation);
      } else if (PVZ.music && PVZ.music.setTrack) {
        PVZ.music.setTrack(1);
      }
    } catch (e) { /* радио не критично */ }
    G.setScene(PVZ.scenes.menu());
    requestAnimationFrame(loop);

    applyDevQuery();
  }

  /* отладочные точки входа: index.html?dev=day / warehouse / rack / evening / report / terminal.
     В релизной сборке (window.PVZ_RELEASE) выключены полностью. */
  function applyDevQuery() {
    if (window.PVZ_RELEASE) return;
    var params = new URLSearchParams(location.search);
    var dev = params.get('dev');
    if (!dev) return;
    if (dev !== 'tutorial' && PVZ.state.data) PVZ.state.data.tutorialSeen = true;
    // в отладочных сценах обязательные приложения уже стоят (кроме обучения и магазина)
    if (dev !== 'tutorial' && dev !== 'apps' && PVZ.state.data) {
      PVZ.apps.CORE.forEach(function (id) {
        if (!PVZ.state.hasApp(id)) PVZ.state.data.apps.push(id);
      });
      PVZ.state.save();
    }
    var s;

    function dayScene() {
      s = PVZ.scenes.shift({ day: 1, phase: 'day' });
      G.setScene(s);
      s.debug.st.clock = 12 * 60;
      return s;
    }

    if (dev === 'day') {
      dayScene();
      s.debug.spawn();
      s.debug.spawn();
      s.debug.step();
    } else if (dev === 'cast') {
      dayScene();
      setTimeout(function () { try { s.debug.castTalk('marina'); } catch (e) { /* ignore */ } }, 200);
    } else if (dev === 'crowd') {
      // бесконечный режим: на кадре не нужен вечерний визит мафии
      PVZ.state.data.mode = 'endless';
      PVZ.state.data.debt = 0;
      PVZ.state.data.freed = true;
      dayScene();
      s.debug.st.day = 10;
      s.debug.st.shiftOpen = true;
      s.debug.st.doorOpen = true;
      s.debug.st.lightsOn = true;
      s.debug.st.clock = 15 * 60;
      for (var ci = 0; ci < 8; ci++) s.debug.spawn('question');
      s.debug.step();
    } else if (dev === 'boxes') {
      PVZ.state.data.mode = 'endless';
      PVZ.state.data.debt = 0;
      PVZ.state.data.freed = true;
      s = PVZ.scenes.shift({ day: 5, phase: 'day' });
      G.setScene(s);
      s.debug.view('hall');
      if (PVZ.boxes) {
        ['ticking', 'meow', 'music', 'moving'].forEach(function (k) { PVZ.boxes.add(k, 5); });
        s.debug.st.clock = 14 * 60;
      }
    } else if (dev === 'pickup') {
      dayScene();
      s.debug.spawn('pickup');
      s.debug.step();
      s.debug.st.customer.bubble = 'Здравствуйте! Вот мой код получения.';
    } else if (dev === 'question' || dev === 'return' || dev === 'resolve') {
      dayScene();
      s.debug.spawn(dev);
      s.debug.step();
      setTimeout(function () { s.onTap(620, 300); }, 120);
    } else if (dev === 'terminal') {
      dayScene();
      s.debug.spawn('pickup');
      s.debug.step();
      setTimeout(function () { s.debug.terminal(); }, 100);
    } else if (dev === 'warehouse') {
      dayScene();
      s.debug.view('warehouse');
    } else if (dev === 'rack') {
      dayScene();
      s.debug.spawn('pickup');
      s.debug.step();
      var cust = s.debug.st.customer;
      var target = s.debug.st.orders.find(function (o) { return o.code === cust.code; });
      if (target) { s.debug.st.rack = target.cell.charAt(0); s.debug.view('rack'); }
    } else if (dev === 'hall') {
      dayScene();
      s.debug.view('hall');
    } else if (dev === 'evening') {
      s = PVZ.scenes.shift({ day: 1, phase: 'evening' });
      G.setScene(s);
      s.debug.st.clock = 20 * 60 + 10;
      s.debug.view('hall');
    } else if (dev === 'morning') {
      s = PVZ.scenes.shift({ day: 1, phase: 'morning' });
      G.setScene(s);
      s.debug.view('warehouse');
    } else if (dev === 'laptop') {
      dayScene();
      s.debug.spawn();
      s.debug.step();
      s.debug.laptop();
    } else if (dev === 'apps') {
      s = PVZ.scenes.shift({ day: 1, phase: 'morning' });
      G.setScene(s);
      s.debug.appstore();
    } else if (dev === 'appsdesk') {
      s = PVZ.scenes.shift({ day: 1, phase: 'morning' });
      G.setScene(s);
      s.debug.laptop();
    } else if (dev === 'scary' || dev === 'mafia') {
      G.setScene(PVZ.scenes.mafia({
        result: {
          day: 3, demand: 610, paid: 350, short: true, moneyBefore: 350, moneyAfter: 0,
          debtBefore: 8000, debtAfter: 7650, visits: 3, rage: false,
          taken: [{
            id: 'decor_cat', name: 'Фигурка кота', icon: '🐈', level: 2, tier: 'серебряный', price: 700,
            line: 'У тебя нет денег, чтобы расплатиться с нами? Тогда этот кот поможет. *собирает фигурку кота со стола*'
          }]
        },
        report: null
      }));
    } else if (dev === 'shop') {
      dayScene();
      s.debug.step();
      G.setScene(PVZ.scenes.shop({ from: 'dev' }));
    } else if (dev === 'devmenu') {
      dayScene();
      s.debug.spawn();
      s.debug.step();
      s.debug.st.dev.open = true;
    } else if (dev === 'report') {
      G.setScene(PVZ.scenes.report({ day: 3, served: 11, plan: 11, complaints: 1, returns: 2, received: 7, earned: 3120, rating: 4.4, money: 8640, bonus: 300, late: 1, referred: 3, refBonus: 90, boxStats: { shelf: 2, opened: 1, reported: 0, sent: 1, arrived: 2 }, castNums: 4 }));
    } else if (dev === 'intro') {
      G.setScene(PVZ.scenes.intro());
    } else if (dev === 'tutorial') {
      PVZ.state.data.tutorialSeen = false;
      s = PVZ.scenes.shift({ day: 1, phase: 'morning' });
      G.setScene(s);
    } else if (dev === 'bandit') {
      dayScene();
      s.debug.threat('bandit');
    } else if (dev === 'sick') {
      dayScene();
      s.debug.threat('sick');
    } else if (dev === 'fire') {
      dayScene();
      s.debug.threat('fire');
    } else if (dev === 'phone') {
      dayScene();
      s.debug.phone();
    }
  }

  /* видимая ошибка на канвасе — для отладки на устройстве */
  window.addEventListener('error', function (e) {
    G.lastError = (e.message || 'error') + ' — ' + ((e.filename || '').split('/').pop()) + ':' + (e.lineno || 0);
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
