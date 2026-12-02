// Passes the toolbar menu's switches to the helpers in the page (toggles.js).
// Runs in the extension's isolated world, which can talk to both sides.
(() => {
  "use strict";
  const api = globalThis.browser ?? globalThis.chrome;

  function ask(msg) {
    return new Promise((resolve) => {
      const nonce = Math.random().toString(36).slice(2);
      const done = (reply) => { window.removeEventListener("message", onMsg); clearTimeout(timer); resolve(reply); };
      const onMsg = (e) => {
        const m = e.data;
        if (e.source === window && m && m.cor3Helper === "states" && m.nonce === nonce) {
          // Plain data only: the page can't hand the extension anything else.
          const warnings = {};
          for (const [id, w] of Object.entries(m.warnings || {})) if (typeof w === "string") warnings[id] = w.slice(0, 200);
          done({ states: m.states || {}, warnings });
        }
      };
      const timer = setTimeout(() => done(null), 1000);
      window.addEventListener("message", onMsg);
      window.postMessage({ cor3Helper: "ask", nonce, type: msg.type, id: msg.id, on: msg.on }, "*");
    });
  }

  // Market reset alerts (helpers/jobs/alerts.js): the page hands over the next reset
  // of each market; the background script sets the alarms and shows the
  // notifications. Only plain, checked values go on.
  window.addEventListener("message", (e) => {
    const m = e.data;
    if (e.source !== window || !m || m.cor3Helper !== "alerts") return;
    const list = (Array.isArray(m.list) ? m.list : []).slice(0, 20).map((r) => ({
      id: String(r && r.id).slice(0, 40), name: String(r && r.name).slice(0, 40),
      at: Number(r && r.at), cycle: Number(r && r.cycle) || 0,
    })).filter((r) => r.at > 0);
    api.runtime.sendMessage({ cor3Alerts: "sync", on: m.on === true, list })
      .then((reply) => window.postMessage({ cor3Helper: "alerts-state", granted: !!(reply && reply.granted) }, "*"))
      .catch(() => {});
  });

  api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    // From the background script: notifications were just allowed, or it
    // needs the reset times again.
    if (msg && (msg.cor3Alerts === "granted" || msg.cor3Alerts === "resync")) {
      window.postMessage({ cor3Helper: msg.cor3Alerts === "granted" ? "alerts-granted" : "alerts-resync" }, "*");
      return false;
    }
    if (!msg || msg.cor3Helper !== true) return false;
    ask(msg).then((reply) => sendResponse(reply || { states: null }));
    return true; // answer asynchronously
  });
})();
