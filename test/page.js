// Loads extension scripts into a stubbed page (no DOM), with the real
// shared/core.js, and returns { window, feed(packet) }. feed hands a decoded
// websocket packet to every helper that reads the game's data.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

const root = join(__dirname, "..");
const noop = () => {};

function loadPage(files, extra = {}) {
  const store = new Map(Object.entries(extra.storage || {}).map(([k, v]) => [k, JSON.stringify(v)]));
  const document = {
    readyState: "loading",
    hidden: false,
    body: null,
    head: null,
    documentElement: { contains: () => false },
    addEventListener: noop,
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
    createTreeWalker: () => ({ nextNode: () => null }),
    ...extra.document,
  };
  const window = {
    addEventListener: noop,
    postMessage: noop,
    innerWidth: 1280,
    __cor3Helpers: [],
    ...extra.window,
  };
  window.window = window;
  const context = vm.createContext({
    window, document, console, queueMicrotask, setTimeout, clearTimeout,
    setInterval: () => 0, clearInterval: noop, requestAnimationFrame: noop,
    MutationObserver: class { observe() {} },
    NodeFilter: { SHOW_TEXT: 4 },
    getComputedStyle: () => ({ position: "static" }),
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
  });
  for (const f of ["src/shared/core.js", ...files]) {
    vm.runInContext(readFileSync(join(root, f), "utf8"), context, { filename: f });
  }
  const feed = (packet) => { for (const fn of window.__cor3PacketListeners || []) fn(packet); };
  return { window, feed, store };
}

module.exports = { loadPage };
