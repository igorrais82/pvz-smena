/* «ПВЗ: Смена» — офлайн-мета-прогресс: вход, задачи, достижения, рекорды.
   Модуль не меняет движок: всё живёт в PVZ.state.data.meta и переживает
   новый забег, как Premium-покупки. */
(function () {
  var art = PVZ.art;
  var U = PVZ.util;
  var M = (PVZ.meta = PVZ.meta || {});

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dateKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function parseKey(k) {
    var p = String(k || '').split('-');
    return p.length === 3 ? new Date(+p[0], +p[1] - 1, +p[2]) : null;
  }
  function dayDiff(a, b) {
    var da = parseKey(a), db = parseKey(b);
    if (!da || !db) return 999;
    return Math.round((db.getTime() - da.getTime()) / 86400000);
  }
  function mondayKey() {
    var d = new Date();
    var wd = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - wd);
    return dateKey(d);
  }
  function seedOf(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function totals() {
    return (PVZ.state && PVZ.state.data && PVZ.state.data.totals) || { days: 0, served: 0, complaints: 0, earned: 0, returns: 0, minigame: 0 };
  }

  var LOGIN = [
    { coins: 1, money: 100, label: 'тёплый старт' },
    { coins: 1, money: 150, label: 'кофе за стойкой' },
    { coins: 2, money: 200, label: 'смена без спешки' },
    { coins: 2, money: 250, label: 'удачный день' },
    { coins: 3, money: 300, label: 'хорошая серия' },
    { coins: 4, money: 400, label: 'почти неделя' },
    { coins: 5, money: 500, label: 'полная неделя' }
  ];

  var TASK_POOL = [
    { id: 'served', title: 'Обслужить покупателей', metric: 'served', targets: [5, 7, 9], coins: 2, money: 200 },
    { id: 'earned', title: 'Заработать за смены', metric: 'earned', targets: [1200, 1800, 2500], coins: 2, money: 250 },
    { id: 'returns', title: 'Оформить возвраты', metric: 'returns', targets: [2, 2, 3], coins: 3, money: 300 },
    { id: 'minigame', title: 'Сыграть в мини-игру', metric: 'minigame', targets: [1, 2, 2], coins: 2, money: 150 }
  ];

  var ACH = [
    { id: 'first_shift', title: 'Первая смена', desc: 'Закрыть одну смену', metric: function (d, m) { return totals().days || 0; }, target: 1, coins: 2 },
    { id: 'served_25', title: 'У прилавка', desc: 'Обслужить 25 покупателей', metric: function () { return totals().served || 0; }, target: 25, coins: 3 },
    { id: 'served_100', title: 'Сто выдач', desc: 'Обслужить 100 покупателей', metric: function () { return totals().served || 0; }, target: 100, coins: 8 },
    { id: 'perfect_3', title: 'Без жалоб', desc: 'Три смены без жалоб и с планом', metric: function (d, m) { return m.records.perfectShifts || 0; }, target: 3, coins: 5 },
    { id: 'returns_10', title: 'Возвраты под контролем', desc: 'Оформить 10 возвратов', metric: function () { return totals().returns || 0; }, target: 10, coins: 3 },
    { id: 'secrets_5', title: 'Кто ищет — находит', desc: 'Найти 5 секретов', metric: function (d) { return (d.eggs || []).length; }, target: 5, coins: 3 },
    { id: 'friends_5', title: 'Свои люди', desc: 'Познакомиться с 5 персонажами', metric: function (d) { return Object.keys((d.cast && d.cast.met) || {}).length; }, target: 5, coins: 3 },
    { id: 'friends_15', title: 'Весь зал в лицо', desc: 'Познакомиться со всеми персонажами', metric: function (d) { return Object.keys((d.cast && d.cast.met) || {}).length; }, target: 15, coins: 10 },
    { id: 'endless_10', title: 'Долгая смена', desc: 'Продержаться 10 смен в бесконечном режиме', metric: function (d, m) { return Math.max((d.endlessBest && d.endlessBest.day) || 0, m.records.bestEndlessDay || 0); }, target: 10, coins: 5 },
    { id: 'rating_4_8', title: 'Любимый пункт', desc: 'Довести рейтинг до 4,80', metric: function (d, m) { return Math.max(d.rating || 0, m.records.bestRating || 0); }, target: 4.8, coins: 4 }
  ];

  M.dateKey = dateKey;
  M.ensure = function () {
    var d = PVZ.state && PVZ.state.data;
    if (!d) return null;
    if (!d.meta || typeof d.meta !== 'object') d.meta = {};
    var m = d.meta;
    if (!m.login || typeof m.login !== 'object') m.login = { last: '', streak: 0, grace: '' };
    if (typeof m.login.last !== 'string') m.login.last = '';
    if (typeof m.login.streak !== 'number') m.login.streak = 0;
    if (typeof m.login.grace !== 'string') m.login.grace = '';
    if (!m.tasks || typeof m.tasks !== 'object') m.tasks = { date: '', list: [], base: null };
    if (!Array.isArray(m.tasks.list)) m.tasks.list = [];
    if (!m.week || typeof m.week !== 'object') m.week = { start: '', base: null, claimed: false };
    if (!m.achievements || typeof m.achievements !== 'object') m.achievements = {};
    if (!m.records || typeof m.records !== 'object') m.records = {};
    var r = m.records;
    r.bestShiftMoney = r.bestShiftMoney || 0;
    r.bestRating = r.bestRating || 0;
    r.bestServed = r.bestServed || 0;
    r.perfectShifts = r.perfectShifts || 0;
    r.bestEndlessDay = r.bestEndlessDay || 0;
    if (typeof m.collectionReward !== 'boolean') m.collectionReward = false;
    if (typeof m.lastRecord !== 'string') m.lastRecord = '';
    if (!Array.isArray(m.seenTips)) m.seenTips = [];
    return m;
  };

  M.loginInfo = function () {
    var m = M.ensure();
    var today = dateKey();
    var last = m.login.last;
    var diff = last ? dayDiff(last, today) : null;
    var claimed = last === today;
    var streak = m.login.streak || 0;
    var nextStreak = 1;
    var grace = false;
    if (!last) nextStreak = 1;
    else if (diff === 1) nextStreak = streak + 1;
    else if (diff === 2 && streak >= 3 && m.login.grace !== last) { nextStreak = streak + 1; grace = true; }
    else nextStreak = 1;
    var day = ((Math.max(1, nextStreak) - 1) % 7) + 1;
    return {
      claimed: claimed, streak: claimed ? streak : nextStreak,
      day: ((Math.max(1, claimed ? streak : nextStreak) - 1) % 7) + 1,
      reward: LOGIN[day - 1], grace: grace, today: today
    };
  };

  M.claimDaily = function () {
    var m = M.ensure();
    var info = M.loginInfo();
    if (info.claimed) return { ok: false, msg: 'Подарок уже получен сегодня.' };
    var today = dateKey();
    var diff = m.login.last ? dayDiff(m.login.last, today) : null;
    if (diff === 2 && m.login.streak >= 3 && m.login.grace !== m.login.last) m.login.grace = m.login.last;
    else if (diff !== 2) m.login.grace = '';
    m.login.last = today;
    m.login.streak = info.streak;
    M.award(info.reward.coins, info.reward.money);
    M.notify('Подарок дня: +' + info.reward.coins + ' 🪙 и ' + info.reward.money + ' ₽', 'good');
    save();
    return { ok: true, reward: info.reward, streak: info.streak, grace: info.grace };
  };

  M._pickTasks = function () {
    var date = dateKey();
    var seed = seedOf(date);
    var pool = TASK_POOL.slice();
    for (var i = pool.length - 1; i > 0; i--) {
      var j = seed % (i + 1);
      var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
      seed = Math.floor(seed / 7) + 17;
    }
    var tIdx = seed % 3;
    return pool.slice(0, 3).map(function (def) {
      return {
        id: def.id, title: def.title, metric: def.metric,
        target: def.targets[Math.min(tIdx, def.targets.length - 1)],
        coins: def.coins, money: def.money, claimed: false
      };
    });
  };

  M.ensureTasks = function () {
    var m = M.ensure();
    var today = dateKey();
    if (m.tasks.date !== today) {
      m.tasks.date = today;
      m.tasks.list = M._pickTasks();
      m.tasks.base = {
        served: totals().served || 0,
        earned: totals().earned || 0,
        returns: totals().returns || 0,
        minigame: totals().minigame || 0
      };
      save();
    }
    return m.tasks;
  };

  M.taskProgress = function (task) {
    var tasks = M.ensureTasks();
    var base = tasks.base || {};
    var now = totals()[task.metric] || 0;
    var start = base[task.metric] || 0;
    return Math.max(0, Math.min(task.target, now - start));
  };

  M.taskList = function () {
    var tasks = M.ensureTasks();
    return tasks.list.map(function (t) {
      var p = M.taskProgress(t);
      return {
        id: t.id, title: t.title, target: t.target, coins: t.coins, money: t.money,
        claimed: !!t.claimed, progress: p, done: p >= t.target
      };
    });
  };

  M.claimTask = function (id) {
    var tasks = M.ensureTasks();
    for (var i = 0; i < tasks.list.length; i++) {
      var t = tasks.list[i];
      if (t.id !== id) continue;
      if (t.claimed) return { ok: false, msg: 'Награда уже получена.' };
      var p = M.taskProgress(t);
      if (p < t.target) return { ok: false, msg: 'Задача ещё не выполнена.' };
      t.claimed = true;
      M.award(t.coins, t.money);
      M.notify('Задача «' + t.title + '»: +' + t.coins + ' 🪙 и ' + t.money + ' ₽', 'good');
      save();
      return { ok: true, coins: t.coins, money: t.money };
    }
    return { ok: false, msg: 'Задача не найдена.' };
  };

  M.weekInfo = function () {
    var m = M.ensure();
    var start = mondayKey();
    if (m.week.start !== start) {
      m.week.start = start;
      m.week.base = { served: totals().served || 0, earned: totals().earned || 0 };
      m.week.claimed = false;
      save();
    }
    var base = m.week.base || { served: 0, earned: 0 };
    var served = Math.max(0, (totals().served || 0) - (base.served || 0));
    var earned = Math.max(0, (totals().earned || 0) - (base.earned || 0));
    return {
      served: Math.min(30, served), targetServed: 30,
      earned: Math.min(10000, earned), targetEarned: 10000,
      done: served >= 30 || earned >= 10000, claimed: !!m.week.claimed,
      coins: 12, money: 1500
    };
  };

  M.claimWeek = function () {
    var w = M.weekInfo();
    if (w.claimed) return { ok: false, msg: 'Контракт уже получен.' };
    if (!w.done) return { ok: false, msg: 'Контракт ещё не выполнен.' };
    M.ensure().week.claimed = true;
    M.award(w.coins, w.money);
    M.notify('Недельный контракт: +' + w.coins + ' 🪙 и ' + w.money + ' ₽', 'good');
    save();
    return { ok: true, coins: w.coins, money: w.money };
  };

  M.achievementList = function () {
    var m = M.ensure();
    var d = PVZ.state.data;
    return ACH.map(function (a) {
      var p = 0;
      try { p = +a.metric(d, m) || 0; } catch (e) { p = 0; }
      var got = !!m.achievements[a.id];
      return {
        id: a.id, title: a.title, desc: a.desc, target: a.target,
        coins: a.coins, value: Math.min(a.target, p), progress: p,
        done: p >= a.target, claimed: got
      };
    });
  };

  M.checkAchievements = function () {
    var m = M.ensure();
    var newly = [];
    M.achievementList().forEach(function (a) {
      if (a.done && !a.claimed) {
        m.achievements[a.id] = { day: dateKey(), at: Date.now() };
        M.award(a.coins, 0);
        M.notify('Достижение: ' + a.title + ' · +' + a.coins + ' 🪙', 'good');
        newly.push(a);
      }
    });
    var col = M.collection();
    if (col.met >= col.total && col.total > 0 && !m.collectionReward) {
      m.collectionReward = true;
      M.award(10, 2000);
      M.notify('Коллекция собрана: +10 🪙 и 2 000 ₽', 'good');
      newly.push({ id: 'collection', title: 'Коллекция собрана', coins: 10, money: 2000 });
    }
    if (newly.length) save();
    return newly;
  };

  M.collection = function () {
    var d = PVZ.state.data || {};
    var chars = (PVZ.cast && PVZ.cast.CHARS) || [];
    var met = 0, stories = 0, totalStories = 0;
    chars.forEach(function (ch) {
      if (d.cast && d.cast.met && d.cast.met[ch.id] != null) met++;
      var done = (d.cast && d.cast.beats && d.cast.beats[ch.id]) || [];
      stories += done.length;
      totalStories += (ch.beats || []).length;
    });
    var eggs = (d.eggs || []).length;
    var totalEggs = (PVZ.sys && PVZ.sys.EGGS) ? PVZ.sys.EGGS.length : 16;
    return { met: met, total: chars.length, stories: stories, totalStories: totalStories, eggs: eggs, totalEggs: totalEggs };
  };

  M.recordShift = function (data) {
    if (!data) return;
    var m = M.ensure();
    var key = (data.mode || 'story') + ':' + data.day + ':' + (data.earned || 0);
    if (m.lastRecord === key) return;
    m.lastRecord = key;
    var r = m.records;
    r.bestShiftMoney = Math.max(r.bestShiftMoney || 0, data.earned || 0);
    r.bestRating = Math.max(r.bestRating || 0, data.rating || 0);
    r.bestServed = Math.max(r.bestServed || 0, data.served || 0);
    if ((data.complaints || 0) === 0 && (!data.plan || data.served >= data.plan)) {
      r.perfectShifts = (r.perfectShifts || 0) + 1;
    }
    if (data.mode === 'endless' && data.day) r.bestEndlessDay = Math.max(r.bestEndlessDay || 0, data.day);
    save();
  };

  M.award = function (coins, money) {
    if (coins > 0 && PVZ.state && PVZ.state.premiumCoins) PVZ.state.premiumCoins(coins);
    if (money > 0 && PVZ.state && PVZ.state.addMoney) PVZ.state.addMoney(money);
  };

  function save() {
    try { if (PVZ.state && PVZ.state.save) PVZ.state.save(); } catch (e) { /* ignore */ }
  }

  M.nextGoal = function (data) {
    var info = M.loginInfo();
    var tail = (data && data.mode !== 'endless' && data.debt > 0) ? ' · сюжет: долг мафии' : '';
    if (!info.claimed) return 'забрать подарок дня · +' + info.reward.coins + ' 🪙 и ' + info.reward.money + ' ₽' + tail;
    var tasks = M.taskList();
    var ready = tasks.filter(function (t) { return t.done && !t.claimed; }).length;
    if (ready) return 'забрать награду за ' + ready + ' выполненную задачу' + tail;
    var w = M.weekInfo();
    if (w.done && !w.claimed) return 'получить недельный контракт · +' + w.coins + ' 🪙' + tail;
    if (data && data.final) return 'посмотреть итоги забега и начать новый';
    return 'следующая смена · план ' + (data && data.plan ? data.plan : 8) + ' выдач · подарок дня уже ждёт' + tail;
  };

  M.menuSummary = function () {
    var m = M.ensure();
    if (!m) return null;
    M.ensureTasks();
    var info = M.loginInfo();
    var tasks = M.taskList();
    var ach = M.achievementList();
    var w = M.weekInfo();
    return {
      login: info,
      tasksDone: tasks.filter(function (t) { return t.done; }).length,
      tasksClaimed: tasks.filter(function (t) { return t.claimed; }).length,
      tasksTotal: tasks.length,
      tasksReady: tasks.filter(function (t) { return t.done && !t.claimed; }).length,
      achUnlocked: ach.filter(function (a) { return a.claimed; }).length,
      achTotal: ach.length,
      week: w,
      record: m.records.bestShiftMoney || 0,
      next: M.nextGoal(null)
    };
  };

  M.toasts = [];
  M.notify = function (text, kind) {
    M.toasts.push({ text: text, kind: kind || 'info', until: Date.now() + 4200 });
    if (M.toasts.length > 3) M.toasts.shift();
  };
  M.drawToasts = function (ctx) {
    if (!M.toasts || !M.toasts.length) return;
    var now = Date.now();
    M.toasts = M.toasts.filter(function (x) { return x.until > now; });
    if (!M.toasts.length) return;
    var compact = !!art.compact;
    var shift = !!(PVZ.game && PVZ.game.scene && PVZ.game.scene.isShift);
    var baseY = shift ? (compact ? 120 : 112) : 18;
    M.toasts.slice(0, 3).forEach(function (toast, i) {
      var left = toast.until - now;
      var a = Math.min(1, left / 450);
      var size = compact ? 15 : 13;
      var tw = Math.min(compact ? 980 : 820, art.txtW(ctx, toast.text, size, 700) + 54);
      var x = (1280 - tw) / 2;
      var y = baseY + i * 38;
      ctx.save();
      ctx.globalAlpha = a;
      art.fillRR(ctx, x, y, tw, 32, 16, 'rgba(22,16,12,0.90)');
      art.strokeRR(ctx, x, y, tw, 32, 16, toast.kind === 'good' ? 'rgba(143,224,168,0.55)' : 'rgba(255,210,140,0.42)', 1.2);
      ctx.beginPath();
      ctx.arc(x + 16, y + 16, 4, 0, Math.PI * 2);
      ctx.fillStyle = toast.kind === 'good' ? '#8fe0a8' : '#ffd479';
      ctx.fill();
      art.txt(ctx, toast.text, x + 28, y + 21, size, '#fff3e2', 700);
      ctx.restore();
    });
  };

  M.tip = function (id, text) {
    var m = M.ensure();
    if (!m || m.seenTips.indexOf(id) >= 0) return false;
    m.seenTips.push(id);
    save();
    M.activeTip = { text: text, until: Date.now() + 5200 };
    return true;
  };

  M.drawTip = function (ctx) {
    var tip = M.activeTip;
    if (!tip) return;
    var left = tip.until - Date.now();
    if (left <= 0) { M.activeTip = null; return; }
    var a = Math.min(1, left / 600);
    var compact = !!art.compact;
    var w = compact ? 900 : 720;
    var h = compact ? 62 : 54;
    var x = compact ? 340 : (1280 - w) / 2;
    var y = compact ? 104 : 110;
    ctx.save();
    ctx.globalAlpha = a;
    art.paper(ctx, x, y, w, h, {
      dark: true, r: 14, step: 16, margin: false, tape: false, torn: false,
      shadow: 12, seed: 8.1, border: 'rgba(255,210,140,0.45)'
    });
    art.fillRR(ctx, x + 12, y + 12, 4, h - 24, 2, '#ffd479');
    art.txt(ctx, 'ПОДСКАЗКА', x + 28, y + (compact ? 24 : 21), compact ? 12 : 10, '#ffd479', 800);
    var body = art.fitTxt(ctx, tip.text, w - 60, compact ? 16 : 14, 600, 11);
    art.txt(ctx, body.text, x + 28, y + (compact ? 47 : 40), body.size, '#fff3e2', 600);
    ctx.restore();
  };

  /* ---------------- экран «Награды и рекорды» ---------------- */
  PVZ.scenes.meta = function (opts) {
    opts = opts || {};
    var scene = {};
    var tab = 'today';
    var t = 0;
    var hits = [];
    var tabs = [];
    var closeRect = null;

    function panel() {
      return art.compact ? { x: 16, y: 88, w: 1248, h: 596 } : { x: 120, y: 50, w: 1040, h: 620 };
    }
    function layoutTabs() {
      var p = panel();
      var defs = [{ id: 'today', label: 'Сегодня' }, { id: 'ach', label: 'Достижения' }, { id: 'records', label: 'Рекорды' }];
      var tw = art.compact ? 220 : 180;
      var th = art.compact ? 44 : 38;
      tabs = defs.map(function (d, i) {
        return { id: d.id, label: d.label, rect: { x: p.x + 32 + i * (tw + 10), y: p.y + 70, w: tw, h: th } };
      });
      closeRect = { x: p.x + p.w - (art.compact ? 200 : 52), y: p.y + 16, w: 36, h: 36 };
    }
    scene.enter = function () {
      layoutTabs();
      PVZ.meta.ensure();
      PVZ.meta.ensureTasks();
      PVZ.meta.checkAchievements();
      PVZ.audio.resume();
    };
    scene.update = function (dt) { t += dt; };

    function note(ctx, r, bg, border) {
      art.fillRR(ctx, r.x, r.y, r.w, r.h, 10, bg || 'rgba(255,255,255,0.55)');
      art.strokeRR(ctx, r.x, r.y, r.w, r.h, 10, border || 'rgba(120,95,70,0.24)', 1.2);
    }
    function button(ctx, r, label, primary, disabled) {
      var hov = !disabled && U.hit(r, PVZ.input.x, PVZ.input.y) && !PVZ.input.touch;
      var bg = disabled ? 'rgba(120,95,70,0.12)' : primary ? (hov ? '#ffe27a' : '#ffd479') : (hov ? '#f4e7cd' : '#f7f0dd');
      art.fillRR(ctx, r.x, r.y, r.w, r.h, 8, bg);
      art.strokeRR(ctx, r.x, r.y, r.w, r.h, 8, disabled ? 'rgba(120,95,70,0.14)' : 'rgba(120,95,70,0.3)', 1);
      art.txt(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 5, art.compact ? 14 : 12, disabled ? 'rgba(70,82,92,0.38)' : '#3a2a21', 800, 'center');
    }
    function bar(ctx, x, y, w, h, v, col) {
      art.fillRR(ctx, x, y, w, h, h / 2, 'rgba(90,80,60,0.16)');
      if (v > 0) art.fillRR(ctx, x, y, Math.max(h, w * Math.min(1, v)), h, h / 2, col || '#c9a227');
    }

    function drawToday(ctx, p, cy) {
      var compact = art.compact;
      var m = PVZ.meta.ensure();
      var info = PVZ.meta.loginInfo();
      var daily = { x: p.x + 32, y: cy, w: p.w - 64, h: compact ? 106 : 96 };
      note(ctx, daily, 'rgba(255,212,121,0.16)', 'rgba(201,162,39,0.35)');
      art.txt(ctx, 'ЕЖЕДНЕВНЫЙ ВХОД · ДЕНЬ ' + info.day + ' / 7', daily.x + 18, daily.y + (compact ? 28 : 25), compact ? 16 : 14, '#7a3b2e', 800);
      art.txt(ctx, 'Серия: ' + info.streak + (info.grace ? ' · пропуск прощён' : ''), daily.x + 18, daily.y + (compact ? 54 : 48), compact ? 14 : 12, 'rgba(70,82,92,0.72)', 700);
      art.txt(ctx, '+' + info.reward.coins + ' 🪙  ·  +' + U.fmtMoney(info.reward.money), daily.x + 18, daily.y + (compact ? 82 : 70), compact ? 18 : 16, '#9a6a1f', 800);
      var db = { x: daily.x + daily.w - (compact ? 190 : 170), y: daily.y + 22, w: compact ? 172 : 152, h: compact ? 58 : 50 };
      button(ctx, db, info.claimed ? 'ПОЛУЧЕНО' : 'ЗАБРАТЬ', !info.claimed, info.claimed);
      hits.push({ id: 'daily', rect: db, disabled: info.claimed });

      var tasks = PVZ.meta.taskList();
      var rowH = compact ? 66 : 56;
      var rowGap = 7;
      var top = daily.y + daily.h + 18;
      tasks.forEach(function (tk, i) {
        var r = { x: p.x + 32, y: top + i * (rowH + rowGap), w: p.w - 64, h: rowH };
        note(ctx, r, tk.claimed ? 'rgba(90,168,119,0.10)' : 'rgba(255,255,255,0.48)', tk.done && !tk.claimed ? 'rgba(201,162,39,0.5)' : 'rgba(120,95,70,0.18)');
        var check = { x: r.x + 18, y: r.y + rowH / 2 - 10, w: 20, h: 20 };
        art.fillRR(ctx, check.x, check.y, check.w, check.h, 6, tk.done ? '#5a8a52' : 'rgba(120,95,70,0.14)');
        if (tk.done) art.txt(ctx, '✓', check.x + 10, check.y + 15, 12, '#fff', 900, 'center');
        art.txt(ctx, tk.title, r.x + 52, r.y + (compact ? 26 : 23), compact ? 17 : 14, '#2f3a45', 800);
        art.txt(ctx, tk.progress + ' / ' + tk.target, r.x + r.w - 160, r.y + (compact ? 26 : 23), compact ? 15 : 13, '#7a6a52', 800, 'right');
        var bw = r.w - 52 - 180;
        bar(ctx, r.x + 52, r.y + (compact ? 42 : 36), bw, compact ? 8 : 7, tk.progress / Math.max(1, tk.target), tk.done ? '#5a8a52' : '#c9a227');
        art.txt(ctx, '+' + tk.coins + ' 🪙 · ' + tk.money + ' ₽', r.x + 52, r.y + rowH - (compact ? 13 : 11), compact ? 12 : 10, 'rgba(122,59,46,0.72)', 700);
        var cb = { x: r.x + r.w - 154, y: r.y + (compact ? 12 : 10), w: 136, h: rowH - (compact ? 24 : 20) };
        button(ctx, cb, tk.claimed ? 'ПОЛУЧЕНО' : tk.done ? 'ЗАБРАТЬ' : 'В ПРОЦЕССЕ', tk.done && !tk.claimed, !tk.done || tk.claimed);
        hits.push({ id: 'task:' + tk.id, rect: cb, disabled: tk.claimed || !tk.done });
      });

      var w = PVZ.meta.weekInfo();
      var wr = { x: p.x + 32, y: top + 3 * (rowH + rowGap) + 10, w: p.w - 64, h: compact ? 72 : 64 };
      note(ctx, wr, 'rgba(143,208,192,0.12)', 'rgba(63,111,98,0.28)');
      art.txt(ctx, 'НЕДЕЛЬНЫЙ КОНТРАКТ', wr.x + 18, wr.y + (compact ? 26 : 23), compact ? 16 : 14, '#3f6f62', 800);
      art.txt(ctx, w.served + ' / ' + w.targetServed + ' выдач · ' + U.fmtMoney(w.earned) + ' / ' + U.fmtMoney(w.targetEarned) +
        ' · награда +' + w.coins + ' 🪙 и ' + U.fmtMoney(w.money), wr.x + 18, wr.y + (compact ? 52 : 44), compact ? 13 : 11, 'rgba(70,82,92,0.72)', 700);
      var wb = { x: wr.x + wr.w - (compact ? 190 : 170), y: wr.y + 14, w: compact ? 172 : 152, h: wr.h - 28 };
      button(ctx, wb, w.claimed ? 'ПОЛУЧЕНО' : w.done ? 'ЗАБРАТЬ' : 'В ПРОЦЕССЕ', w.done && !w.claimed, w.claimed || !w.done);
      hits.push({ id: 'week', rect: wb, disabled: w.claimed || !w.done });
    }

    function drawAch(ctx, p, cy) {
      var compact = art.compact;
      var list = PVZ.meta.achievementList();
      var cols = 2;
      var gap = 12;
      var cw = (p.w - 64 - gap) / cols;
      var ch = compact ? 82 : 74;
      list.forEach(function (a, i) {
        var col = i % cols, row = Math.floor(i / cols);
        var r = { x: p.x + 32 + col * (cw + gap), y: cy + row * (ch + 8), w: cw, h: ch };
        note(ctx, r, a.claimed ? 'rgba(90,168,119,0.10)' : 'rgba(255,255,255,0.48)', a.claimed ? 'rgba(90,168,119,0.35)' : 'rgba(120,95,70,0.18)');
        art.txt(ctx, a.title, r.x + 14, r.y + (compact ? 24 : 22), compact ? 16 : 14, '#2f3a45', 800);
        art.txt(ctx, a.desc, r.x + 14, r.y + (compact ? 46 : 40), compact ? 12 : 10.5, 'rgba(70,82,92,0.66)', 600);
        bar(ctx, r.x + 14, r.y + (compact ? 58 : 52), r.w - 28, compact ? 7 : 6, a.value / Math.max(1, a.target), a.claimed ? '#5a8a52' : '#c9a227');
        art.txt(ctx, Math.round(a.value) + ' / ' + a.target, r.x + r.w - 14, r.y + (compact ? 70 : 62), compact ? 12 : 10, '#7a6a52', 800, 'right');
        if (a.claimed) art.txt(ctx, 'ПОЛУЧЕНО', r.x + r.w - 14, r.y + (compact ? 24 : 22), compact ? 12 : 10, '#5a8a52', 800, 'right');
        else art.txt(ctx, '+' + a.coins + ' 🪙', r.x + r.w - 14, r.y + (compact ? 24 : 22), compact ? 13 : 11, '#9a6a1f', 800, 'right');
      });
    }

    function drawRecords(ctx, p, cy) {
      var compact = art.compact;
      var m = PVZ.meta.ensure();
      var r = m.records;
      var col = PVZ.meta.collection();
      var cards = [
        ['ЛУЧШАЯ СМЕНА', U.fmtMoney(r.bestShiftMoney)],
        ['ЛУЧШИЙ РЕЙТИНГ', (r.bestRating || 0).toFixed(2)],
        ['БОЛЬШЕ ВСЕГО ВЫДАЧ', String(r.bestServed || 0)],
        ['СМЕН БЕЗ ЖАЛОБ', String(r.perfectShifts || 0)],
        ['РЕКОРД ENDLESS', String(Math.max(r.bestEndlessDay || 0, (PVZ.state.data.endlessBest && PVZ.state.data.endlessBest.day) || 0)) + ' смен'],
        ['ВСЕГО СМЕН', String(PVZ.state.data.totals.days || 0)]
      ];
      var gap = 12, cw = (p.w - 64 - gap) / 2, ch = compact ? 100 : 88;
      cards.forEach(function (c, i) {
        var x = p.x + 32 + (i % 2) * (cw + gap);
        var y = cy + Math.floor(i / 2) * (ch + gap);
        note(ctx, { x: x, y: y, w: cw, h: ch }, 'rgba(255,255,255,0.48)');
        art.txt(ctx, c[0], x + 16, y + (compact ? 28 : 25), compact ? 13 : 11, 'rgba(70,82,92,0.66)', 800);
        art.txt(ctx, c[1], x + 16, y + (compact ? 68 : 60), compact ? 27 : 24, '#9a6a1f', 800);
      });
      var cr = { x: p.x + 32, y: cy + 3 * (ch + gap), w: p.w - 64, h: compact ? 76 : 68 };
      note(ctx, cr, 'rgba(143,208,192,0.12)', 'rgba(63,111,98,0.28)');
      art.txt(ctx, 'КОЛЛЕКЦИЯ', cr.x + 18, cr.y + (compact ? 26 : 23), compact ? 16 : 14, '#3f6f62', 800);
      art.txt(ctx, 'Люди ' + col.met + ' / ' + col.total + ' · истории ' + col.stories + ' / ' + col.totalStories + ' · секреты ' + col.eggs + ' / ' + col.totalEggs,
        cr.x + 18, cr.y + (compact ? 52 : 45), compact ? 14 : 12, 'rgba(70,82,92,0.72)', 700);
      art.txt(ctx, m.collectionReward ? 'НАГРАДА ПОЛУЧЕНА' : 'награда: +10 🪙 и 2 000 ₽',
        cr.x + cr.w - 18, cr.y + (compact ? 52 : 45), compact ? 13 : 11, m.collectionReward ? '#5a8a52' : '#9a6a1f', 800, 'right');
    }

    scene.draw = function (ctx) {
      var p = panel();
      var compact = art.compact;
      ctx.fillStyle = 'rgba(8,5,4,0.62)';
      ctx.fillRect(0, 0, 1280, 720);
      art.paper(ctx, p.x, p.y, p.w, p.h, {
        r: 20, step: 24, margin: false, torn: false, tape: false,
        shadow: 24, seed: 7.2, border: 'rgba(120,95,70,0.32)'
      });
      art.txt(ctx, 'НАГРАДЫ И РЕКОРДЫ', p.x + 32, p.y + (compact ? 44 : 40), compact ? 24 : 21, '#7a3b2e', 900);
      art.txt(ctx, 'ежедневный вход · задачи · достижения', p.x + 32, p.y + (compact ? 64 : 58), compact ? 13 : 11, 'rgba(70,82,92,0.62)', 600);

      hits = [];
      tabs.forEach(function (tb) {
        var active = tb.id === tab;
        var hov = U.hit(tb.rect, PVZ.input.x, PVZ.input.y);
        art.fillRR(ctx, tb.rect.x, tb.rect.y, tb.rect.w, tb.rect.h, 9, active ? '#f2994a' : hov ? 'rgba(201,162,39,0.18)' : 'rgba(120,95,70,0.10)');
        art.txt(ctx, tb.label, tb.rect.x + tb.rect.w / 2, tb.rect.y + tb.rect.h / 2 + 6, compact ? 17 : 14, active ? '#2a1a10' : '#5b4a3c', 800, 'center');
      });
      var ch = U.hit(closeRect, PVZ.input.x, PVZ.input.y);
      art.fillRR(ctx, closeRect.x, closeRect.y, closeRect.w, closeRect.h, 9, ch ? '#e4572e' : 'rgba(120,95,70,0.12)');
      art.txt(ctx, '✕', closeRect.x + closeRect.w / 2, closeRect.y + closeRect.h / 2 + 7, 18, ch ? '#fff' : '#5b4a3c', 800, 'center');

      var cy = p.y + (compact ? 130 : 118);
      if (tab === 'today') drawToday(ctx, p, cy);
      else if (tab === 'ach') drawAch(ctx, p, cy);
      else drawRecords(ctx, p, cy);

      art.txt(ctx, 'Esc — назад', p.x + 32, p.y + p.h - 14, compact ? 12 : 10, 'rgba(70,82,92,0.5)', 600);
      PVZ.meta.drawToasts(ctx);
    };

    scene.onTap = function (x, y) {
      if (U.hit(closeRect, x, y)) { PVZ.audio.click(); PVZ.game.goto(PVZ.scenes.menu()); return; }
      for (var i = 0; i < tabs.length; i++) {
        if (U.hit(tabs[i].rect, x, y)) { tab = tabs[i].id; PVZ.audio.ui(); return; }
      }
      for (var h = 0; h < hits.length; h++) {
        var hit = hits[h];
        if (hit.disabled || !U.hit(hit.rect, x, y)) continue;
        PVZ.audio.click();
        var res = null;
        if (hit.id === 'daily') res = PVZ.meta.claimDaily();
        else if (hit.id === 'week') res = PVZ.meta.claimWeek();
        else if (hit.id.indexOf('task:') === 0) res = PVZ.meta.claimTask(hit.id.slice(5));
        if (res && res.ok) PVZ.audio.coin();
        return;
      }
    };
    scene.onKey = function (k) {
      if (k === 'Escape') PVZ.game.goto(PVZ.scenes.menu());
    };
    void t; void opts;
    return scene;
  };
})();
