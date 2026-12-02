// Market job resets: when each market you've opened gets new jobs. Markets
// reset on a fixed cycle, so a reset time the game sent once is counted
// forward. Shared by the job tracker (panel, map marks), the top bar and the
// reset alerts (window.__cor3Markets). Read-only; it never sends anything.
// Runs at document_start, after network.js.
(() => {
  "use strict";
  const cor3 = window.__cor3;
  if (!cor3 || window.__cor3Markets) return;
  const { toMs, left, load, saveSoon } = cor3;
  const net = window.__cor3Net;

  // Every market you've opened: id -> { id, name, resetAt, cycle, seenAt }.
  const STORE_KEY = "cor3-markets";
  const state = load(STORE_KEY, { markets: null });
  // Before 1.5 the job tracker kept these in its own store.
  if (!state.markets) state.markets = load("cor3-job-tracker", {}).markets || {};
  const save = () => saveSoon(STORE_KEY, state);
  // The last market replies, to check in the console (__cor3Markets.debug).
  const debug = [];

  // The cycle is learned from two reset times of the same market; until
  // then the known cycles are used: HOME 6h, USOL 8h, SOYUZ 10h, D4RK 12h.
  const H = 3600e3;
  const KNOWN_CYCLES = [[/home/i, 6 * H], [/usol/i, 8 * H], [/soyuz/i, 10 * H], [/d4rk|dark/i, 12 * H]];
  // The server a market sits on (servers on the network map carry its id).
  const marketServer = (id) => Object.values(net.servers).find((s) => s.marketId != null && String(s.marketId) === id) || null;
  // The market on a server, or null.
  const marketOf = (s) => (s && s.marketId != null ? state.markets[String(s.marketId)] || { id: String(s.marketId) } : null);
  const marketName = (m) => m.name || marketServer(m.id)?.serverName || "Market";
  const cycleOf = (m) => m.cycle || KNOWN_CYCLES.find(([re]) => re.test(`${m.name || ""} ${marketServer(m.id)?.serverName || ""}`))?.[1] || 0;

  function setReset(id, at) {
    const m = (state.markets[id] = { ...state.markets[id], id });
    const diff = toMs(at) - toMs(m.resetAt);
    // A gap that isn't a whole number of the cycle we have means that cycle is wrong.
    const cur = cycleOf(m);
    if (diff >= H && diff <= 24 * H && (!cur || Math.min(diff % cur, cur - (diff % cur)) > 60e3)) m.cycle = diff;
    m.resetAt = at;
    m.seenAt = Date.now();
  }

  // A market's next job reset, counted forward by its cycle from the last
  // reset time the game sent: { at (ms, or null when unknown), fresh, since }.
  // "fresh" means it has reset since you last opened it, so it has new jobs.
  function nextReset(m) {
    let at = toMs(m.resetAt);
    if (!(at > 0)) return { at: null, fresh: false };
    const now = Date.now(), fresh = at <= now, cyc = cycleOf(m);
    if (fresh && cyc) at += Math.ceil((now - at + 1) / cyc) * cyc;
    return { at: at > now ? at : null, fresh, since: fresh ? now - toMs(m.resetAt) : 0 };
  }
  // Job resets of every market you've opened: markets with new jobs first,
  // then by the next reset.
  function resets() {
    return Object.values(state.markets).filter((m) => m.resetAt).map((m) => {
      const n = nextReset(m);
      const s = marketServer(m.id);
      return { id: m.id, name: marketName(m), server: s?.serverName || "", fresh: n.fresh, since: n.since,
               ms: n.at ? n.at - Date.now() : Infinity, left: n.at ? left(n.at) : null };
    }).sort((a, b) => (b.fresh - a.fresh) || a.ms - b.ms);
  }
  // "new jobs, next reset in 2h 10m" or "jobs reset in 2h 10m".
  function resetText(m) {
    const n = nextReset(m), l = n.at ? left(n.at) : null;
    return n.fresh ? `new jobs${l ? `, next reset in ${l}` : ""}` : l ? `jobs reset in ${l}` : "";
  }
  // The next job reset of every market with its cycle, for the reset alerts:
  // [{ id, name, at (ms), cycle (ms, 0 if unknown) }].
  const schedule = () => Object.values(state.markets).map((m) => {
    const n = nextReset(m);
    return n.at ? { id: m.id, name: marketName(m), at: n.at, cycle: cycleOf(m) } : null;
  }).filter(Boolean);

  // ---------- reading the game's data ----------
  // Which market a reply is about: the market's own info (its id and name)
  // comes with the options reply; its job list doesn't say, so it goes to the
  // market whose info came in just before or just after it.
  let lastMarket = null, pendingReset = null, changed = false;
  cor3.onData((node) => {
    const action = node.event && typeof node.event.action === "string" ? node.event.action : null;
    const d = node.data && typeof node.data === "object" && !Array.isArray(node.data) ? node.data : null;
    if (action && d && (d.market || "nextJobsResetAt" in d || node.event?.name === "market")) {
      debug.push({ t: new Date().toTimeString().slice(0, 8), name: node.event?.name, action, keys: Object.keys(d).join(","),
        marketId: d.market?.id ?? d.marketId ?? null, marketName: d.market?.marketName ?? null, reset: d.nextJobsResetAt ?? null });
      if (debug.length > 30) debug.shift();
    }
    if (d && d.market && typeof d.market === "object" && d.market.id != null) {
      const id = String(d.market.id);
      const m = (state.markets[id] = { ...state.markets[id], id });
      if (d.market.marketName) m.name = d.market.marketName;
      lastMarket = { id, t: Date.now() };
      if (pendingReset && Date.now() - pendingReset.t < 5000) { setReset(id, pendingReset.at); pendingReset = null; }
      changed = true;
    }
    if (node.nextJobsResetAt && toMs(node.nextJobsResetAt) > 0) {
      const own = node.market?.id ?? node.marketId ??
        (Array.isArray(node.jobs) ? node.jobs.find((j) => j && j.marketId != null)?.marketId : null);
      const id = own != null ? String(own) : lastMarket && Date.now() - lastMarket.t < 5000 ? lastMarket.id : null;
      if (id) setReset(id, node.nextJobsResetAt);
      else pendingReset = { at: node.nextJobsResetAt, t: Date.now() };
      changed = true;
    }
  }, () => {
    if (!changed) return;
    changed = false;
    save();
    cor3.emit("markets");
  });

  window.__cor3Markets = { state, debug, resets, resetText, schedule, marketOf, marketName };
})();
