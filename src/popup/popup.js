// Toolbar menu: version, and a switch per helper that talks to the open
// cor3.gg tabs (shared/bridge.js passes it on to the helpers in the page).
const api = globalThis.browser ?? globalThis.chrome;
document.getElementById("version").textContent = "v" + api.runtime.getManifest().version;

const COR3 = ["*://cor3.gg/*", "*://*.cor3.gg/*"];

// One row per helper: name, what it does, its switch and its shortcut.
const list = document.getElementById("helpers");
for (const h of globalThis.__cor3Helpers) {
  const li = document.createElement("li");
  li.dataset.id = h.id;
  const txt = document.createElement("div");
  txt.className = "txt";
  const name = document.createElement("div");
  name.className = "name";
  name.textContent = h.name;
  const desc = document.createElement("div");
  desc.className = "desc";
  desc.textContent = h.desc;
  // Shown when the game changed the data this helper reads.
  const warn = document.createElement("div");
  warn.className = "warn";
  warn.hidden = true;
  txt.append(name, desc, warn);
  const ctl = document.createElement("div");
  ctl.className = "ctl";
  const sw = document.createElement("button");
  sw.className = "sw";
  sw.setAttribute("role", "switch");
  sw.setAttribute("aria-label", h.name.replace("&", "and"));
  ctl.append(sw);
  // An option of the helper above it: indented, no shortcut of its own.
  if (h.parent) li.className = "sub";
  else {
    const kbd = document.createElement("kbd");
    kbd.textContent = "Alt+" + h.key;
    ctl.append(kbd);
  }
  li.append(txt, ctl);
  list.append(li);
}
const rows = [...list.children];
const hint = document.getElementById("hint");

async function cor3Tabs() {
  try { return await api.tabs.query({ url: COR3 }); } catch (_) { return []; }
}

async function send(tab, msg) {
  try { return await api.tabs.sendMessage(tab.id, { cor3Helper: true, ...msg }); } catch (_) { return null; }
}

function show(states, warnings) {
  for (const li of rows) {
    const sw = li.querySelector(".sw");
    const on = states ? states[li.dataset.id] : undefined;
    sw.disabled = on === undefined;
    sw.setAttribute("aria-checked", on ? "true" : "false");
    const w = warnings && warnings[li.dataset.id];
    const line = li.querySelector(".warn");
    line.hidden = !w;
    line.textContent = w ? `\u26a0 The game's ${w} changed. This may show wrong or no info until an update.` : "";
  }
  if (!states) hint.textContent = "Open cor3.gg (or reload it) to switch helpers here. Shortcuts work in the game.";
}

let tabs = [];
async function refresh() {
  tabs = await cor3Tabs();
  // The active cor3.gg tab first, so the switches show what you're looking at.
  tabs.sort((a, b) => (b.active === true) - (a.active === true));
  for (const t of tabs) {
    const r = await send(t, { type: "get" });
    if (r && r.states) return show(r.states, r.warnings);
  }
  show(null);
}

for (const li of rows) {
  li.querySelector(".sw").addEventListener("click", async (e) => {
    const on = e.currentTarget.getAttribute("aria-checked") !== "true";
    // Notify on reset needs the browser's OK to show notifications. Asked
    // straight from the click (browsers only allow it then). If the menu
    // closes while the browser asks, the background script switches the
    // alerts on once allowed.
    if (li.dataset.id === "alerts" && on) {
      let ok = false;
      try { ok = await api.permissions.request({ permissions: ["notifications"] }); } catch (_) {}
      if (!ok) return;
    }
    let reply = null;
    for (const t of tabs) {
      const r = await send(t, { type: "set", id: li.dataset.id, on });
      if (r && r.states && !reply) reply = r;
    }
    show(reply && reply.states, reply && reply.warnings);
  });
}

refresh();
