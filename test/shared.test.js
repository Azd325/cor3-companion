const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadPage } = require("./page.js");

test("every packet is walked once for all helpers, then done runs once", () => {
  const { window, feed } = loadPage([]);
  const seen = [], done = [];
  window.__cor3.onData((o) => seen.push(Object.keys(o).join(",")), () => done.push("a"));
  window.__cor3.onData(() => {}, () => done.push("b"));
  feed(["market", { event: { action: "get.jobs" }, data: { jobs: [{ id: 1 }] } }]);
  assert.deepEqual(seen, ["event,data", "action", "jobs", "id"]);
  assert.deepEqual(done, ["a", "b"]);
  assert.equal(window.__cor3PacketListeners.length, 1);
});

test("time left reads like the top bar", () => {
  const { window } = loadPage([]);
  const left = (ms) => window.__cor3.left(Date.now() + ms);
  assert.equal(left(-1), null);
  assert.equal(left(40e3 + 500), "40s");
  assert.equal(left(4.5 * 60e3 + 500), "4m 30s");
  assert.equal(left(42 * 60e3 + 500), "42m");
  assert.equal(left(65 * 60e3 + 500), "1h 05m");
});

test("a decision inside an expedition keeps the expedition's risk score", () => {
  const { window, feed } = loadPage(["src/helpers/expeditions/expeditions.js"]);
  const msg = { id: "m1", decisionOptions: [{ id: 1, riskModifier: 5, lootModifier: 2 }], decisionDeadline: new Date(Date.now() + 60e3).toISOString() };
  feed({ data: { expedition: { id: "e1", status: "RUNNING", endTime: new Date(Date.now() + 3600e3).toISOString(), riskScore: 42, messages: [msg] } } });
  assert.equal(window.__cor3Expeditions.decisions.get("m1").riskScore, 42);
  assert.equal(window.__cor3Expeditions.expeditions.get("e1").status, "RUNNING");
});

test("the minigame switch stays on unless all three old switches were off", () => {
  const load = (storage) => {
    const { window } = loadPage(["src/helpers/minigames/minigames.js"], { storage });
    return window.__cor3Minigames.on;
  };
  assert.equal(load({}), true);
  assert.equal(load({ "cor3-icewall-helper": { enabled: false } }), true);
  assert.equal(load({ "cor3-icewall-helper": { enabled: false }, "cor3-protocol-helper": { enabled: false },
    "cor3-dailyops-helper": { enabled: false } }), false);
});

test("an option of a helper registers a switch without a shortcut", () => {
  const { window } = loadPage([], { window: { __cor3Helpers: [{ id: "alerts", name: "Notify on reset", parent: "jobs" }], __cor3Toggles: {} } });
  let on = false;
  window.__cor3.helper("alerts", () => on, (v) => { on = v; });
  window.__cor3Toggles.alerts.set(true);
  assert.equal(on, true);
});
