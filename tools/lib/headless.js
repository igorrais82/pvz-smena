/* Общий headless-харнесс для инструментов проверки: Canvas 2D, localStorage,
   requestAnimationFrame и DOM-заглушки. Не является частью игры. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function boot() {
  if (global.PVZ) return global.PVZ;
  const ROOT = path.join(__dirname, '..', '..', 'game');
  function noop() {}
  function gradient() { return { addColorStop: noop }; }

  const canvas = {
    width: 1280, height: 720, style: {},
    getContext: () => ctxStub,
    addEventListener: noop,
    removeEventListener: noop,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 }),
    focus: noop
  };
  const ctxStub = new Proxy({}, {
    get(target, prop) {
      if (prop === 'measureText') return (s) => ({ width: String(s).length * 6.2 });
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return gradient;
      if (prop === 'createPattern') return () => null;
      if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      if (prop === 'canvas') return canvas;
      if (prop === 'globalAlpha') return 1;
      if (prop === 'lineWidth' || prop === 'shadowBlur') return 1;
      return noop;
    },
    set() { return true; }
  });

  const store = new Map();
  global.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  const buttons = {};
  function el(id) {
    if (id === 'game') return canvas;
    if (!buttons[id]) {
      buttons[id] = {
        style: {}, classList: { toggle: noop, add: noop, remove: noop },
        addEventListener: noop, appendChild: noop
      };
    }
    return buttons[id];
  }
  global.document = {
    readyState: 'complete',
    getElementById: el,
    addEventListener: noop,
    hidden: false,
    fullscreenElement: null,
    documentElement: { requestFullscreen: noop, style: {} },
    createElement: () => canvas
  };
  global.window = global;
  global.navigator = { maxTouchPoints: 0, userAgent: 'headless' };
  global.devicePixelRatio = 1;
  global.requestAnimationFrame = noop;
  global.cancelAnimationFrame = noop;
  global.location = { search: '', href: 'file:///game/index.html' };
  global.addEventListener = noop;
  global.removeEventListener = noop;
  global.URLSearchParams = URLSearchParams;

  const files = ['core.js', 'music.js', 'pay.js', 'ads.js', 'art.js', 'systems.js', 'talks.js',
    'cast.js', 'serve.js', 'boxes.js', 'apps.js', 'scenes.js', 'meta.js', 'main.js'];
  for (const f of files) {
    const code = fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');
    vm.runInThisContext(code, { filename: f });
  }
  return global.PVZ;
}

module.exports = { boot };
