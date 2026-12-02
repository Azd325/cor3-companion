// Job tracker option: notify on market reset.
// A browser notification when a market's jobs reset, even with the game in a
// background tab or closed (the browser just has to be running). Market
// resets (shared/markets.js) count every opened market's cycle forward; this hands
// those times to the extension's background script (shared/background.js,
// through shared/bridge.js), which sets one repeating alarm per market and
// shows the notification. Off until you switch it on: the browser asks once
// to allow notifications. It never sends anything to the game.
(() => {
  "use strict";
  const cor3 = window.__cor3;
  const markets = window.__cor3Markets;
  if (!cor3 || !markets || window.__cor3Alerts) return;
  window.__cor3Alerts = true;

  const STORE_KEY = "cor3-reset-alerts";
  const state = cor3.load(STORE_KEY, { on: false });
  const save = () => cor3.save(STORE_KEY, state);

  // Hands the current reset times to the extension, only when they changed.
  // The reply says whether notifications are allowed.
  let last = "";
  function sync(force) {
    const list = state.on ? (markets.schedule()) : [];
    const msg = JSON.stringify({ on: state.on, list });
    if (!force && msg === last) return;
    last = msg;
    window.postMessage({ cor3Helper: "alerts", on: state.on, list }, "*");
  }

  // Answers from bridge.js: notifications not allowed (switch back off and say
  // how to allow them), allowed just now from the toolbar menu (switch on), or
  // the extension asking for the times again.
  window.addEventListener("message", (e) => {
    const m = e.data;
    if (e.source !== window || !m || typeof m.cor3Helper !== "string") return;
    if (m.cor3Helper === "alerts-state" && m.granted === false && state.on) {
      state.on = false;
      save();
      last = "";
      hint("Allow notifications once: switch on \"Notify on reset\" under Job tracker, from the COR3 Companion icon in your browser's toolbar.");
    } else if (m.cor3Helper === "alerts-granted") {
      if (!state.on) { state.on = true; save(); }
      sync(true);
    } else if (m.cor3Helper === "alerts-resync") {
      sync(true);
    }
  });

  // A short note at the bottom of the game, in the panels' style.
  let toast = null, toastTimer = 0;
  function hint(text) {
    if (!toast) {
      toast = cor3.shadowHost("cor3-alerts-hint", `
        :host { all: initial; }
        div { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 2147483646;
              max-width: min(520px, calc(100vw - 32px)); padding: 8px 12px; border: 1px solid #2d4a55;
              border-radius: 6px; background: #08121a; color: #cfe7ee; box-shadow: 0 4px 16px #0008;
              font: 12px/1.45 ui-monospace, Consolas, monospace; }
      `);
      toast.box = document.createElement("div");
      toast.root.appendChild(toast.box);
    }
    toast.box.textContent = text;
    if (!toast.host.isConnected) document.body.appendChild(toast.host);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.host.remove(), 8000);
  }

  cor3.helper("alerts", () => state.on, (on) => { state.on = on; save(); sync(true); });
  cor3.on("markets", () => sync(false));
  sync(true);
})();
