// The network map: every server you've seen, the links between them, and
// whether (and how) you can get into a server now. Read from the game's
// websocket (read-only), kept between visits, and shared by the helpers
// (window.__cor3Net): the job tracker shows it per job, market resets name
// markets after their server. It never sends anything to the game server.
// Runs at document_start, after core.js and before the helpers.
(() => {
  "use strict";
  const cor3 = window.__cor3;
  if (!cor3 || window.__cor3Net) return;
  const { toMs, left, load, saveSoon, check, shape } = cor3;

  // ---------- state ----------
  // servers: IP -> server; net: { ids: [[serverIdA, serverIdB], ...], home, at }.
  const STORE_KEY = "cor3-network";
  const state = load(STORE_KEY, { servers: null, net: null });
  if (!state.servers) {
    // Before 1.5 the job tracker kept these in its own store.
    const old = load("cor3-job-tracker", {});
    state.servers = old.servers || {};
    state.net = old.net || null;
  }
  const save = () => saveSoon(STORE_KEY, state);
  // Every reply that lists servers, to check in the console (__cor3Net.debug).
  const debug = { lastMap: null, maps: [] };

  // ---------- reading the game's data ----------
  const isServer = (o) => typeof o.serverIp === "string" && typeof o.isAccessible === "boolean";
  let changed = false;
  function visit(node) {
    const action = node.event && typeof node.event.action === "string" ? node.event.action : null;
    const d = node.data && typeof node.data === "object" && !Array.isArray(node.data) ? node.data : null;
    // A server went into maintenance (push event).
    if (action === "maintenance" && d) {
      const s = Object.values(state.servers).find((x) =>
        (d.serverId != null && x.id === d.serverId) || (d.id != null && x.id === d.id) ||
        (d.serverIp && x.serverIp === d.serverIp));
      if (s) {
        s.isInMaintenance = true;
        if (d.maintenanceEndsAt) s.maintenanceEndsAt = d.maintenanceEndsAt;
        s.timeUntilMaintenance = null;
        changed = true;
      }
    }
    if (Array.isArray(node.servers)) {
      debug.maps.push({ t: new Date().toTimeString().slice(0, 8), keys: Object.keys(node).join(","),
        servers: node.servers.length, links: Array.isArray(node.connections) ? node.connections.length : null,
        server: shape(node.servers[0]), link: Array.isArray(node.connections) ? shape(node.connections[0]) : null });
      if (debug.maps.length > 10) debug.maps.shift();
    }
    // The links between servers, for working out routes. The game sends them
    // in their own reply (servers as { id, serverPlace } plus connections by
    // server id); the server details come in another reply.
    if (Array.isArray(node.servers) && Array.isArray(node.connections)) {
      check("jobs", "network map", !node.connections.length ||
        node.connections.some((c) => c && "serverA" in c && "serverB" in c), shape(node.connections[0]));
      debug.lastMap = { servers: node.servers.slice(0, 5), connections: node.connections.slice(0, 5) };
      const links = [];
      for (const c of node.connections) {
        if (c && c.serverA != null && c.serverB != null) links.push([String(c.serverA), String(c.serverB)]);
      }
      if (links.length) { state.net = { ...(state.net || {}), ids: links, at: Date.now() }; delete state.net.links; changed = true; }
    }
    if (isServer(node)) {
      const old = state.servers[node.serverIp] || {};
      const s = {
        id: node.id, serverIp: node.serverIp, serverName: node.serverName,
        isAccessible: node.isAccessible, isReachable: node.isReachable,
        hasAdminAccess: node.hasAdminAccess, isInMaintenance: node.isInMaintenance,
        _seen: Date.now(),
      };
      // Network map extras; smaller server objects in other events leave them out.
      for (const k of ["maintenanceEndsAt", "timeUntilMaintenance", "serverDefenceRate", "serverTypeName", "marketId"]) {
        s[k] = k in node ? node[k] : old[k];
      }
      if (!s.isInMaintenance && "isInMaintenance" in node) s.maintenanceEndsAt = null;
      state.servers[node.serverIp] = s;
      if (/^home\b/i.test(String(node.serverTypeName || "")) || /^home\b/i.test(String(node.serverName || ""))) {
        state.net = { ...(state.net || {}), home: node.serverIp };
      }
      changed = true;
    }
  }
  cor3.onData(visit, () => {
    if (!changed) return;
    changed = false;
    save();
    cor3.emit("network");
  });

  // ---------- finding servers ----------
  // A job's related server ({ serverIp, id, serverName }) as we know it.
  function find(rs) {
    if (!rs) return null;
    if (rs.serverIp && state.servers[rs.serverIp]) return state.servers[rs.serverIp];
    return Object.values(state.servers).find((s) =>
      (rs.id && s.id === rs.id) || (rs.serverName && s.serverName === rs.serverName)) || null;
  }
  // A server by the name or IP written in the game.
  function lookup(token) {
    if (state.servers[token]) return state.servers[token];
    const t = token.toLowerCase();
    return Object.values(state.servers).find((s) =>
      (s.serverName || "").toLowerCase() === t || (s.serverIp || "").toLowerCase() === t) || null;
  }

  // ---------- hacking ----------
  // Your installed programs' power comes from the loadout helper
  // (window.__cor3Loadout); null while the loadout isn't known.
  const loadout = () => window.__cor3Loadout || {};
  const pw = (x) => String(Math.round(x * 10) / 10); // power, 1 decimal
  const ownedFor = (type, on, listKey) => loadout().ownedFor?.(type, on, listKey) || [];
  // Your best HACK power against this server (only programs that work on its type).
  const hackPower = (s) => loadout().bestPower?.("HACK", s?.serverTypeName, "serverTypes") ?? null;
  const hackWord = (s, hack) => {
    if (hack !== 0) return `your HACK ${pw(hack)}`;
    const own = ownedFor("HACK", s?.serverTypeName, "serverTypes");
    return `no installed HACK program works on ${s?.serverTypeName || "this"} servers` +
      (own.length ? ` (you own ${own.join(", ")})` : "");
  };
  // No HACK program installed in your system at all (false while the loadout
  // isn't known). Then you can't hack anything, whatever the map says.
  function noHackTool() {
    const all = loadout().installed?.();
    return !!all && !all.some((a) => a.type === "HACK" && a.power > 0);
  }
  const noHackTip = () => {
    const own = ownedFor("HACK", "", "serverTypes");
    return "no hacking program is installed in your system" +
      (own.length ? `; install ${own.join(" or ")} in your Loadout` : "; install one in your Loadout");
  };
  // Why your HACK can't beat this server's defence.
  const tooStrong = (s) => {
    const hack = hackPower(s);
    return hack === 0 ? hackWord(s, 0) : `defence ${s.serverDefenceRate} is above your HACK ${pw(hack)}`;
  };
  function canHack(s) {
    const def = s.serverDefenceRate;
    if (typeof def !== "number" || def <= 0) return true;
    const hack = hackPower(s);
    return hack == null ? null : hack >= def;
  }

  // ---------- routes ----------
  // A server you don't have access to is still within reach when there is a
  // way to it from a server you have, through servers you can pass: ones you
  // have access to, or ones your HACK power beats, and none in maintenance.
  // Fewer hacks win, then fewer hops.
  const inMaint = (s) => s.isInMaintenance && !(toMs(s.maintenanceEndsAt) <= Date.now());
  // Links as server IPs (the game links servers by id).
  function neighbours() {
    const ip = {};
    for (const s of Object.values(state.servers)) if (s.id != null) ip[String(s.id)] = s.serverIp;
    const adj = {};
    for (const [a, b] of state.net?.ids || []) {
      if (!ip[a] || !ip[b]) continue;
      (adj[ip[a]] = adj[ip[a]] || []).push(ip[b]);
      (adj[ip[b]] = adj[ip[b]] || []).push(ip[a]);
    }
    return adj;
  }
  // Where routes start: Home and every server you have access to.
  const isStart = (ip) => ip === state.net?.home || !!state.servers[ip]?.isAccessible || !!state.servers[ip]?.hasAdminAccess;
  function starts() {
    const out = Object.keys(state.servers).filter(isStart);
    if (state.net?.home && !out.includes(state.net.home)) out.push(state.net.home);
    return out;
  }
  // Cheapest route to target from a server you already have (IPs, start and
  // target included), or null. With pass = () => true it finds the shortest
  // route of all.
  function cheapest(target, adj, pass) {
    const dist = {}, prev = {}, done = new Set();
    for (const ip of starts()) dist[ip] = 0;
    for (;;) {
      let cur = null;
      for (const k in dist) if (!done.has(k) && (cur == null || dist[k] < dist[cur])) cur = k;
      if (cur == null) return null;
      if (cur === target) break;
      done.add(cur);
      for (const nb of adj[cur] || []) {
        if (done.has(nb)) continue;
        const cost = nb === target ? 1 : pass(nb);
        if (cost == null) continue;
        if (dist[nb] == null || dist[cur] + cost < dist[nb]) { dist[nb] = dist[cur] + cost; prev[nb] = cur; }
      }
    }
    const path = [target];
    while (prev[path[0]] != null) path.unshift(prev[path[0]]);
    return path;
  }

  // Can you get into this server now, keeping the route in mind?
  // { ok: true | false | null (don't know yet), cls, text, tip, route }
  function reach(s) {
    if (!s) return { ok: null, cls: "", text: "? unknown", tip: "open the network map so the tracker can see this server" };
    if (inMaint(s)) return { ok: false, cls: "warn", text: "", tip: "in maintenance" };
    if (s.hasAdminAccess) return { ok: true, cls: "ok", text: "admin", tip: "admin access" };
    if (s.isAccessible) return { ok: true, cls: "ok", text: "access", tip: "access" };
    if (noHackTool()) return { ok: false, cls: "bad", text: "no HACK tool", tip: noHackTip() };
    const target = canHack(s);
    const hackTip = target == null ? "open your Loadout to compare its defence with your HACK power" : "";
    if (!state.net?.ids?.length || !starts().length) {
      // No links known yet: fall back to what the game says.
      return s.isReachable
        ? { ok: target, cls: "bad", text: "no access", tip: "no access" }
        // The game's "not reachable" alone doesn't mean you can't get there:
        // with a HACK program you may hack your way in. Only the map's links
        // tell, so ask for the map instead of saying "unreachable".
        : { ok: null, cls: "warn", text: "? open map",
            tip: "no direct way in yet; open (or close and reopen) the network map so the tracker can look for a route through servers you can hack" +
              (loadout().installed?.() ? "" : ", and your Loadout so it can check your HACK programs") };
    }
    const adj = neighbours();
    let unsure = false;
    const route = cheapest(s.serverIp, adj, (ip) => {
      const h = state.servers[ip];
      if (!h || inMaint(h)) return null;
      if (isStart(ip)) return 1;
      const c = canHack(h);
      if (c === false) return null;
      if (c == null) unsure = true;
      return 10; // a hack on the way
    });
    if (!route) {
      // Name the first server that blocks the shortest route.
      const any = cheapest(s.serverIp, adj, () => 1);
      let why = "no route from your servers on your network map";
      for (const ip of (any || []).slice(1, -1)) {
        const h = state.servers[ip];
        if (!h) continue;
        if (inMaint(h)) { const l = left(h.maintenanceEndsAt); why = `${h.serverName || ip} is in maintenance${l ? ` (${l} left)` : ""}`; break; }
        if (canHack(h) === false && !h.isAccessible) { why = `${h.serverName || ip}: ${tooStrong(h)}`; break; }
      }
      return { ok: false, cls: "bad", text: "no route", tip: why };
    }
    const hops = route.slice(1, -1).filter((ip) => !isStart(ip));
    const ok = target === false ? false : unsure || target == null ? null : true;
    const text = s.isReachable || !hops.length ? "no access" : `via ${hops.length} hack${hops.length > 1 ? "s" : ""}`;
    const tip = (hops.length ? `hack on the way: ${hops.map((ip) => state.servers[ip]?.serverName || ip).join(", ")}` : "reachable, no access yet") +
      (hackTip ? `; ${hackTip}` : "");
    return { ok, cls: ok === false ? "bad" : "warn", text, tip, route };
  }

  window.__cor3Net = {
    state, debug,
    get servers() { return state.servers; },
    get home() { return state.net?.home || null; },
    find, lookup, inMaint, reach, canHack, hackPower, hackWord, tooStrong, pw,
  };
})();
