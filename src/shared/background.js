// Background script: market reset alerts (helpers/jobs/alerts.js).
// The game tab hands over the next job reset of every market you've opened
// (through bridge.js). One alarm per market, repeating on its reset cycle, so
// it keeps going with the game in a background tab or closed, while the
// browser runs. When one goes off, a notification says that market has new
// jobs; clicking it brings up the game. Notifications are an optional
// permission, asked for when you switch the alerts on in the toolbar menu.
const api = globalThis.browser ?? globalThis.chrome;
const PREFIX = "reset:";
const COR3 = ["*://cor3.gg/*", "*://*.cor3.gg/*"];
const NOTIFY = { permissions: ["notifications"] };

async function allowed() {
  try { return !!api.notifications && (await api.permissions.contains(NOTIFY)); } catch (_) { return false; }
}

// Makes the alarms match what the game tab sent: { on, list: [{ id, name, at, cycle }] }.
async function sync(msg) {
  const granted = await allowed();
  const want = new Map();
  if (msg.on && granted) {
    for (const r of msg.list) {
      if (!(r.at > Date.now())) continue;
      const period = r.cycle >= 3600e3 ? r.cycle / 60e3 : undefined;
      want.set(PREFIX + JSON.stringify([r.id, r.name]), { when: r.at, periodInMinutes: period });
    }
  }
  for (const a of await api.alarms.getAll()) {
    if (!a.name.startsWith(PREFIX)) continue;
    const w = want.get(a.name);
    // Already set for the same time (within a minute) and cycle: leave it.
    if (w && Math.abs(a.scheduledTime - w.when) < 60e3 && a.periodInMinutes === w.periodInMinutes) want.delete(a.name);
    else await api.alarms.clear(a.name);
  }
  for (const [name, w] of want) {
    api.alarms.create(name, w.periodInMinutes ? w : { when: w.when });
  }
  return { granted };
}

// "10h", "6h 30m".
function span(ms) {
  const m = Math.round(ms / 60e3), h = Math.floor(m / 60);
  return h ? `${h}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`;
}

api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.cor3Alerts !== "sync" || !Array.isArray(msg.list)) return false;
  // Only from our own content script on cor3.gg.
  if (sender.id !== api.runtime.id || !/^https?:\/\/([^/]+\.)?cor3\.gg\//.test(sender.url || sender.tab?.url || "")) return false;
  sync(msg).then(sendResponse, () => sendResponse({ granted: false }));
  return true;
});

api.alarms.onAlarm.addListener(async (alarm) => {
  if (!alarm.name.startsWith(PREFIX) || !(await allowed())) return;
  let id, name;
  try { [id, name] = JSON.parse(alarm.name.slice(PREFIX.length)); } catch (_) { return; }
  hookClicks();
  const next = alarm.periodInMinutes ? ` Next reset in ${span(alarm.periodInMinutes * 60e3)}.` : "";
  api.notifications.create(PREFIX + id, {
    type: "basic",
    iconUrl: api.runtime.getURL("icons/icon-128.png"),
    title: `${name} market: new jobs`,
    message: `Its jobs just reset.${next}`,
  });
});

async function cor3Tabs() {
  try { return await api.tabs.query({ url: COR3 }); } catch (_) { return []; }
}

// Clicking a notification brings up the game (or opens it). The notifications
// API only exists once it's allowed, so this is hooked up when first needed.
let clickHooked = false;
function hookClicks() {
  if (clickHooked || !api.notifications) return;
  clickHooked = true;
  api.notifications.onClicked.addListener(async (nid) => {
    if (!nid.startsWith(PREFIX)) return;
    api.notifications.clear(nid);
    const [tab] = await cor3Tabs();
    if (!tab) { api.tabs.create({ url: "https://cor3.gg/" }); return; }
    api.tabs.update(tab.id, { active: true });
    if (api.windows) api.windows.update(tab.windowId, { focused: true });
  });
}
hookClicks();

// Notifications allowed from the toolbar menu: tell the game tabs, which
// switch the alerts on and send their reset times.
api.permissions.onAdded.addListener(async (p) => {
  if (!(p.permissions || []).includes("notifications")) return;
  for (const t of await cor3Tabs()) api.tabs.sendMessage(t.id, { cor3Alerts: "granted" }).catch(() => {});
});
// Taken away in the browser's settings: drop the alarms.
api.permissions.onRemoved.addListener(async (p) => {
  if (!(p.permissions || []).includes("notifications")) return;
  for (const a of await api.alarms.getAll()) if (a.name.startsWith(PREFIX)) api.alarms.clear(a.name);
});
