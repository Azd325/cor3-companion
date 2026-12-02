// COR3 minigame solvers: one switch (Alt+H) for ICE WALL Break, the protocol
// minigame and daily ops. Each solver (icewall.js, protocol.js, dailyops.js)
// adds itself with window.__cor3Minigames.add({ open, tick, clear }). Nothing
// runs while no minigame is on screen: the shared page watcher notices one
// opening, and only then the solvers look at it four times a second.
// Loaded before the solvers. It never sends anything to the game.
(() => {
  "use strict";
  const cor3 = window.__cor3;
  if (!cor3 || window.__cor3Minigames) return;

  // Before 1.5 each solver had its own switch: stay on unless all three were off.
  const STORE_KEY = "cor3-minigames";
  const was = ["cor3-icewall-helper", "cor3-protocol-helper", "cor3-dailyops-helper"]
    .map((k) => cor3.load(k, { enabled: true }).enabled);
  const state = cor3.load(STORE_KEY, { enabled: was.some(Boolean) });

  const games = [];
  let timer = 0;
  function tick() {
    let any = false;
    for (const g of games) {
      const open = state.enabled && g.open();
      if (open) { any = true; g.tick(); } else if (g.shown) g.clear();
      g.shown = open;
    }
    if (!any && timer) { clearInterval(timer); timer = 0; }
  }
  // A minigame came on screen: watch it until it's gone.
  function wake() {
    if (timer || !state.enabled || !games.some((g) => g.open())) return;
    timer = cor3.every(250, tick, "COR3 minigames");
    tick();
  }
  cor3.onDom(wake, 250);

  window.__cor3Minigames = {
    get on() { return state.enabled; },
    add(game) {
      const safe = (fn) => () => { try { return fn(); } catch (e) { console.warn("[COR3 minigames]", e); } };
      games.push({ open: safe(game.open), tick: safe(game.tick), clear: safe(game.clear), shown: false });
      wake();
    },
  };

  // Alt+H or the menus switch all three on or off.
  cor3.helper("minigames", () => state.enabled, (on) => {
    state.enabled = on;
    cor3.save(STORE_KEY, state);
    if (on) wake(); else tick();
  });
})();
