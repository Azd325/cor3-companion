// COR3 job tracker.
// Listens (read-only) to the game's websocket, picks out your taken jobs, and
// shows them in a small floating panel with what's left to do and how to get
// into each server (shared/network.js) and when markets reset (shared/markets.js).
// It never sends anything to the game server.
(() => {
  "use strict";

  const { esc, left, load, saveSoon, shadowHost, setHTML, check, shape, findProps } = window.__cor3;
  const net = window.__cor3Net, markets = window.__cor3Markets;
  const { marketOf, marketName, resetText } = markets;

  // ---------- state ----------
  const STORE_KEY = "cor3-job-tracker";
  const state = load(STORE_KEY, { jobs: {}, checks: {}, auto: {}, panel: { x: 20, y: 80, open: true, min: false } });
  // The network map and markets moved to their own stores (shared/network.js, markets.js).
  delete state.servers; delete state.net; delete state.markets; delete state.market?.resetAt;
  // Raw copies of the last job lists, for checking in the console (window.__cor3JobTracker).
  const debug = { lastJobs: null, lastRecentJobs: null };
  // The market's current offers by id, for checking each job card.
  const offers = new Map();
  if (!state.auto) state.auto = {};
  window.__cor3JobTracker = { debug, state, decryptFiles, decryptCheck, conditionItems: (j) => conditionItems(j), serversDone: (j) => serversDone(j), reach: (ip) => net.reach(net.servers[ip]) };
  // Kept in localStorage, so the panel and the top bar show your jobs as soon
  // as the game opens again; the game's next job list replaces them.
  const save = () => saveSoon(STORE_KEY, state);

  const isJob = (o) => ["TAKEN", "COMPLETED", "FAILED"].includes(o.status) &&
    ("conditions" in o || "relatedServers" in o) && o.id != null;

  // One object of the game's data at a time (window.__cor3.onData).
  let changed = false;
  function visit(node) {
    // Small push events from the market: the job's task is done (ready to
    // complete), or the job was completed and handed in.
    const action = node.event && typeof node.event.action === "string" ? node.event.action : null;
    const d = node.data && typeof node.data === "object" && !Array.isArray(node.data) ? node.data : null;
    // What the game says a file needs to decrypt (file analysis, failed decrypt).
    if (noteNeed(node)) changed = true;
    if (action && action.startsWith("job.") && d) check("jobs", "job updates", d.jobId != null, shape(d));
    if (action && d && d.jobId != null) {
      const id = String(d.jobId);
      const job = state.jobs[id];
      if (action === "job.can-complete" && job) {
        job.canComplete = d.canComplete ?? true;
        if (job.canComplete) tickAll(job);
        changed = true;
      } else if (action === "job.completed" && job) {
        job.status = "COMPLETED";
        job.canComplete = false;
        changed = true;
      } else if (action === "job.fail" && job) {
        job.status = "FAILED";
        changed = true;
      }
    }
    if (Array.isArray(node.jobs)) {
      // Offers in the market's job tab (not taken yet).
      state.market = { ...(state.market || {}), offers: node.jobs.length, at: Date.now() };
      debug.lastJobs = node.jobs;
      offers.clear();
      for (const j of node.jobs) if (j && j.id != null) offers.set(String(j.id), j);
      changed = true;
    }
    if (Array.isArray(node.recentJobs)) {
      // Authoritative list of your taken jobs: every entry counts, even if it
      // carries fewer fields than expected; drop ones that are no longer in it.
      debug.lastRecentJobs = node.recentJobs;
      const recent = node.recentJobs.filter((j) => j && typeof j === "object" && j.id != null);
      check("jobs", "job list", !node.recentJobs.length ||
        recent.some((j) => "endTime" in j && ("conditions" in j || "relatedServers" in j)), shape(node.recentJobs[0]));
      state.market = { ...(state.market || {}), taken: recent.length, at: Date.now() };
      const keep = new Set(recent.map((j) => String(j.id)));
      for (const id of Object.keys(state.jobs)) if (!keep.has(id)) delete state.jobs[id];
      for (const j of recent) {
        const id = String(j.id);
        state.jobs[id] = { status: "TAKEN", ...state.jobs[id], ...j, _seen: Date.now() };
      }
      changed = true;
    }
    if (isJob(node)) {
      state.jobs[String(node.id)] = { ...state.jobs[String(node.id)], ...node, _seen: Date.now() };
      changed = true;
    }
  }
  window.__cor3.onData(visit, () => {
    if (!changed) return;
    changed = false;
    save(); render(); annotateJobCards(); window.__cor3.emit("jobs");
  });
  // The map and market resets show in the panel and on the job cards too.
  window.__cor3.on("network", () => { render(); annotateJobCards(); });
  window.__cor3.on("markets", render);

  // ---------- panel ----------
  const CSS = `
    :host { all: initial; }
    .p { position: fixed; z-index: 2147483646; width: 340px; max-height: 70vh; display: flex; flex-direction: column;
         background: rgba(8,16,22,.92); border: 1px solid #2d4a55; border-radius: 6px; color: #cfe7ee;
         font: 11px/1.45 ui-monospace, Consolas, monospace; box-shadow: 0 4px 14px rgba(0,0,0,.45); }
    .h { display: flex; align-items: stretch; height: 22px; line-height: 22px; cursor: move; user-select: none;
         border-bottom: 1px solid #2d4a55; }
    .h b { flex: 1; padding: 0 8px; color: #76c1d1; letter-spacing: .05em; }
    .h button { all: unset; padding: 0 8px; border-left: 1px solid #1d3640; color: #cfe7ee; cursor: pointer; }
    .h button:hover { background: #10222b; }
    .b { overflow: auto; padding: 6px 8px; }
    .job { border: 1px solid #22363f; border-radius: 4px; padding: 6px; margin-bottom: 6px; }
    .job.ready { border-color: #2fae6a; }
    .job.done { opacity: .5; }
    .prog { height: 3px; background: #1d3640; border-radius: 2px; margin: 4px 0 2px; }
    .prog i { display: block; height: 100%; background: #ffc800; border-radius: 2px; }
    .ready .prog i { background: #2fae6a; }
    .auto { flex: none; font-size: 9px; color: #5df0a0; }
    label.chk span.auto { text-decoration: none; opacity: 1; }
    .t { display: flex; gap: 6px; align-items: baseline; }
    .t .n { flex: 1; font-weight: 700; color: #e6f6fa; }
    .badge { font-size: 10px; padding: 0 4px; border-radius: 3px; background: #1d3640; color: #76c1d1; }
    .badge.ok { background: #144d30; color: #5df0a0; }
    .badge.bad { background: #4d1b14; color: #ff8a70; }
    .badge.warn { background: #4d3510; color: #ffa040; }
    .time { color: #ffc800; font-size: 11px; }
    .sec { margin-top: 4px; color: #7f9aa3; font-size: 10px; text-transform: uppercase; }
    label { display: flex; gap: 6px; align-items: center; cursor: pointer; word-break: break-all; }
    label.chk span { text-decoration: line-through; opacity: .6; }
    label > span { flex: 1; }
    .cp { all: unset; flex: none; font-size: 10px; padding: 0 4px; border-radius: 3px; background: #1d3640; color: #76c1d1; cursor: pointer; }
    .cp:hover { background: #2d4a55; color: #e6f6fa; }
    .cp.ok { background: #144d30; color: #5df0a0; }
    .srv { display: flex; flex-wrap: wrap; gap: 3px 6px; align-items: center; }
    .srv .ip { flex: 1 1 150px; word-break: break-all; }
    .route { color: #7f9aa3; font-size: 10px; margin: 0 0 2px 8px; word-break: break-all; }
    .route .hop { color: #ffa040; }
    .badge.mk { background: #2a2147; color: #c3b2ff; }
    .new { color: #5df0a0; }
    .route .mk { color: #c3b2ff; }
    .empty { color: #7f9aa3; padding: 8px 0; }
    .desc { color: #9fb6bd; margin-top: 2px; }
  `;

  let host, root, panel, lastHtml = "";
  function ensurePanel() {
    if (panel && document.documentElement.contains(host)) return true;
    if (!document.body) return false;
    ({ host, root } = shadowHost("cor3-job-tracker-host", CSS));
    panel = document.createElement("div");
    panel.className = "p";
    lastHtml = "";
    root.appendChild(panel);
    document.body.appendChild(host);

    // Dragging by the header.
    let drag = null;
    panel.addEventListener("mousedown", (e) => {
      if (!e.target.closest(".h") || e.target.closest("button")) return;
      drag = { dx: e.clientX - state.panel.x, dy: e.clientY - state.panel.y };
      e.preventDefault();
    });
    window.addEventListener("mousemove", (e) => {
      if (!drag) return;
      state.panel.x = Math.max(0, e.clientX - drag.dx);
      state.panel.y = Math.max(0, e.clientY - drag.dy);
      panel.style.left = state.panel.x + "px";
      panel.style.top = state.panel.y + "px";
    });
    window.addEventListener("mouseup", () => { if (drag) { drag = null; save(); } });

    panel.addEventListener("click", (e) => {
      const cp = e.target.closest("button[data-copy]");
      if (cp) {
        // The button sits inside the to-do label; don't let the click tick the checkbox.
        e.preventDefault();
        copyText(cp.dataset.copy).then((ok) => {
          cp.textContent = ok ? "copied" : "failed";
          cp.classList.toggle("ok", ok);
          clearTimeout(cp._t);
          cp._t = setTimeout(() => { cp.textContent = "copy"; cp.classList.remove("ok"); }, 1200);
        });
        return;
      }
      const btn = e.target.closest("button[data-act]");
      if (btn) {
        const act = btn.dataset.act;
        if (act === "min") state.panel.min = !state.panel.min;
        if (act === "close") state.panel.open = false;
        if (act === "clear") { state.jobs = {}; state.checks = {}; state.auto = {}; window.__cor3.emit("jobs"); }
        save(); render();
      }
    });
    panel.addEventListener("change", (e) => {
      const cb = e.target.closest("input[data-key]");
      if (!cb) return;
      state.checks[cb.dataset.key] = cb.checked;
      delete state.auto[cb.dataset.key];
      save(); render(); markTerminal(); window.__cor3.emit("jobs");
    });
    return true;
  }

  const copyText = (text) => window.__cor3.copyText(text);

  function timeLeft(job) {
    if (!job.endTime) return "";
    const s = Math.floor((new Date(job.endTime).getTime() - Date.now()) / 1000);
    if (s <= 0) return "expired";
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return `${h}h ${String(m).padStart(2, "0")}m ${String(sec).padStart(2, "0")}s`;
  }

  // Same flattening the game uses for the job card: ips, file names, log names, files.
  // A step that asks you to download a file and then decrypt it (DecryptDownloadedFile)
  // becomes two steps: the download on the server, then the decrypt in your
  // downloads, which no longer needs the server (`local`).
  const DL_DECRYPT = (kind) => /download/i.test(kind) && /decrypt/i.test(kind);
  function conditionItems(job) {
    const out = [];
    for (const item of job.conditions?.items || []) {
      const d = item?.details || {};
      const kind = item.type || item.action || item.kind || item.conditionType || "";
      const done = item.isCompleted ?? item.completed ?? item.isDone ?? item.done ?? (item.status ? /complete|done/i.test(item.status) : undefined);
      const push = (key, text, what) => {
        if (what !== "file" || !DL_DECRYPT(kind)) return out.push({ key, text, kind, what, done: done === true });
        out.push({ key, text, kind: "Download", what, done: done === true });
        out.push({ key: `${key}|decrypt`, text, kind: "Decrypt", what, done: done === true, local: true });
      };
      if (d.ips?.length) d.ips.forEach((ip) => push(ip, ip, "ip"));
      else if (d.fileNames?.length) d.fileNames.forEach((f) => push(f, f, "file"));
      else if (d.logNames?.length) d.logNames.forEach((l) => push(l, l, "log"));
      else if (d.files?.length) d.files.forEach((f) => push(f?.id || f?.name || "", f?.name || "", "file"));
    }
    return out;
  }

  // Maintenance starting within this time gets a warning.
  const SOON_MS = 2 * 3600 * 1000;

  // Installed programs' power, from the loadout helper (helpers/loadout).
  const { pw, hackPower, hackWord } = net;
  const typeKey = (t) => String(t ?? "").trim().toLowerCase().replace(/^\./, "");
  const bestPower = (...a) => window.__cor3Loadout?.bestPower?.(...a) ?? null;
  const ownedFor = (...a) => window.__cor3Loadout?.ownedFor?.(...a) || [];

  // ---------- decrypting ----------
  // Required DECRYPT power per file (the file's crypt rate), from what the game sends
  // when you analyse a file or a decrypt fails for lack of power: file id or name -> number.
  const needs = {};
  const DECRYPT_COND = /decrypt/i;
  const extOf = (name) => { const m = /\.([a-z0-9]+)$/i.exec(String(name || "")); return m ? m[1] : ""; };
  // A file's name without its extension: a job names log_6564.dat while the
  // server lists the encrypted log_6564.bin, so files match on this.
  const baseName = (name) => String(name || "").replace(/\.[a-z0-9]+$/i, "");
  const numIn = (o, keys) => { for (const k of keys) if (typeof o?.[k] === "number" && o[k] > 0) return o[k]; return null; };
  const NEED_KEYS = ["cryptRate", "requiredDecryptPower", "decryptPowerRequired", "requiredPower", "encryptionLevel"];
  // Files a job asks you to decrypt: { name, ext, need }.
  function decryptFiles(job) {
    const out = [];
    for (const item of job?.conditions?.items || []) {
      const kind = String(item?.type || item?.action || item?.kind || item?.conditionType || "");
      if (!DECRYPT_COND.test(kind)) continue;
      const d = item.details || {};
      const files = (d.files || []).map((f) => ({ id: f?.id, name: f?.name || "", f }))
        .concat((d.fileNames || []).map((n) => ({ name: n })));
      if (!files.length) files.push({ name: d.fileName || "" });
      for (const f of files) {
        const ext = typeKey(d.fileExtension || d.fileType || f.f?.extension || f.f?.fileType || extOf(f.name));
        const need = numIn(f.f, NEED_KEYS) ?? numIn(d, NEED_KEYS) ?? needs[f.id] ?? needs[f.name] ?? needs[baseName(f.name)] ?? null;
        out.push({ name: f.name, ext, need });
      }
    }
    return out;
  }
  // Can you decrypt this file now? { ok: true | false | null, text, tip }
  // The job names the file as it is once decrypted (archive_1.png), while the
  // file on the server has its encrypted type (archive_1.eb52x, TYPE EB52X),
  // and that's the type programs list. So a program that doesn't list the
  // job's extension may still fit: only flag it when no DECRYPT program is
  // installed at all.
  function decryptCheck(f) {
    let power = bestPower("DECRYPT", f.ext, "fileTypes");
    if (power == null) return { ok: null, text: "DECRYPT ?", tip: "open your Loadout so the tracker knows your DECRYPT power" };
    let unsure = "";
    if (power === 0 && f.ext) {
      power = bestPower("DECRYPT", "", "fileTypes");
      unsure = "; the job names the decrypted file, so the tracker can't tell which program fits its encrypted type";
    }
    if (power === 0) {
      const own = ownedFor("DECRYPT", "", "fileTypes");
      return { ok: false, text: `DECRYPT &#10007;`,
        tip: "no DECRYPT program installed" + (own.length ? `; install ${own.join(" or ")}` : "") };
    }
    if (f.need == null) return { ok: true, text: `DECRYPT ${pw(power)}`, tip: `your best DECRYPT power is ${pw(power)}; the game hasn't said how much this file needs yet` + unsure };
    const ok = power >= f.need;
    return { ok, text: `DECRYPT ${pw(power)}/${pw(f.need)} ${ok ? "&#10003;" : "&#10007;"}`,
      tip: (ok ? `your DECRYPT ${pw(power)} beats the ${pw(f.need)} this file needs` : `this file needs DECRYPT ${pw(f.need)}, you have ${pw(power)}`) + unsure };
  }
  // Why decrypting blocks this job, or [] when it doesn't.
  const decryptBlockers = (job) => decryptFiles(job).map((f) => [f, decryptCheck(f)])
    .filter(([, c]) => c.ok === false).map(([f, c]) => `${f.name || "file"}: ${c.tip}`);
  // Remember a required DECRYPT power the game told us about.
  function noteNeed(d) {
    if (!d || typeof d !== "object") return false;
    let need = null;
    if (d.kind === "insufficient_power" && String(d.ability || "DECRYPT").toUpperCase() === "DECRYPT") need = numIn(d, ["required"]);
    else if (typeof d.canDecrypt === "boolean") need = numIn(d, ["cryptRate", "requiredPower", "required"]);
    if (need == null) return false;
    let hit = false;
    for (const k of [d.fileId, d.id, d.file?.id, d.fileName, d.name, d.file?.name]) {
      if (k != null && k !== "") { needs[k] = need; hit = true; }
    }
    for (const n of [d.fileName, d.name, d.file?.name]) if (typeof n === "string" && n) needs[baseName(n)] = need;
    return hit;
  }

  // Extra facts about a server: maintenance times and defence against your HACK power.
  function serverInfo(s) {
    const out = [];
    if (s.isInMaintenance) {
      const l = left(s.maintenanceEndsAt);
      out.push({ cls: "warn", text: l ? `maintenance, ${l} left` : "maintenance", tip: "in maintenance" });
    } else {
      const ms = window.__cor3.toMs(s.timeUntilMaintenance) - Date.now();
      if (ms > 0 && ms < SOON_MS) {
        out.push({ cls: "warn", text: `maint. in ${left(s.timeUntilMaintenance)}`, tip: "maintenance starts soon" });
      }
    }
    const def = s.serverDefenceRate;
    if (!s.isAccessible && typeof def === "number" && def > 0) {
      const hack = hackPower(s);
      out.push(hack == null
        ? { cls: "", text: `DEF ${def}`, tip: "defence rate; open your Loadout to compare with your HACK power" }
        : { cls: hack >= def ? "ok" : "bad", text: `DEF ${def} · HACK ${pw(hack)} ${hack >= def ? "&#10003;" : "&#10007;"}`,
            tip: hack >= def ? "your best HACK power for this server type beats the defence rate"
              : hack === 0 ? hackWord(s, 0) : "your best HACK power for this server type is below the defence rate" });
    }
    return out;
  }

  // ---------- routes ----------
  // The route as a short line, e.g. "Home → RM7-S4L2 → 10.0.0.7", with servers
  // you still have to hack in orange.
  function routeLine(route) {
    return route.map((ip, i) => {
      const s = net.servers[ip] || {};
      const m = i && i < route.length - 1 && marketOf(s);
      const name = esc(ip === net.home ? "Home" : s.serverName || ip) + (m ? ` <span class="mk">(${esc(marketName(m))} market)</span>` : "");
      return i && i < route.length - 1 && !s.isAccessible ? `<span class="hop">${name}</span>` : name;
    }).join(" &rarr; ");
  }

  function accessBadge(rs) {
    const s = net.find(rs);
    const r = net.reach(s);
    if (!s) return `<span class="badge" title="${esc(r.tip)}">${r.text}</span>`;
    const mk = marketOf(s);
    const tag = mk ? marketTag(mk) : "";
    const extra = serverInfo(s).map((i) => `<span class="badge ${i.cls}" title="${esc(i.tip)}">${i.text}</span>`).join("");
    return (r.text ? `<span class="badge ${r.cls}" title="${esc(r.tip)}">${r.text}</span>` : "") + extra + tag;
  }

  // "SOYUZ market" on a server that has a market, with its next job reset.
  function marketTag(m) {
    const tip = !m.resetAt ? "Has a market; open it once to learn when its jobs reset"
      : `Has a market: ${resetText(m) || "open it to see when its jobs reset"}`;
    return `<span class="badge mk" title="${esc(tip)}">${esc(marketName(m))} market</span>`;
  }

  function render() {
    if (!state.panel.open) { if (host) host.style.display = "none"; return; }
    if (!ensurePanel()) return;
    host.style.display = "";
    panel.style.left = state.panel.x + "px";
    panel.style.top = state.panel.y + "px";

    const jobs = Object.values(state.jobs).sort((a, b) => {
      const rank = (j) => (j.status === "TAKEN" ? 0 : 1);
      return rank(a) - rank(b) || String(a.endTime || "").localeCompare(String(b.endTime || ""));
    });
    const active = jobs.filter((j) => j.status === "TAKEN").length;

    let html = `<div class="h"><b>&#9670; JOBS (${active})</b>
      <button data-act="clear" title="Forget stored jobs">clear</button>
      <button data-act="min">${state.panel.min ? "+" : "&ndash;"}</button>
      <button data-act="close" title="Alt+J to reopen">&times;</button></div>`;

    if (!state.panel.min) {
      html += `<div class="b">`;
      if (!jobs.length) {
        html += state.market?.at
          ? `<div class="empty">You have no taken jobs. Accept a job in the market and it shows up here.</div>`
          : `<div class="empty">No job data yet. Open the market's job tab once so the tracker can read it.</div>`;
      }
      for (const j of jobs) {
        const done = j.status !== "TAKEN";
        const items = conditionItems(j);
        const servers = j.relatedServers || [];
        html += `<div class="job ${j.canComplete ? "ready" : ""} ${done ? "done" : ""}">
          <div class="t"><span class="n">${esc(j.name || j.id)}</span>
            ${j.canComplete ? `<span class="badge ok">READY</span>`
              : !done && items.length ? `<span class="badge">${doneCount(j, items)}/${items.length} done</span>`
              : `<span class="badge">${esc(j.status)}</span>`}</div>`;
        if (!done && j.endTime) html += `<div class="time" data-end="${esc(j.endTime)}"></div>`;
        if (!done && items.length) html += `<div class="prog"><i style="width:${j.canComplete ? 100 : Math.round(100 * doneCount(j, items) / items.length)}%"></i></div>`;
        if (j.features?.[0]) html += `<div class="desc">${esc(j.features[0])}</div>`;
        if (items.length) {
          html += `<div class="sec">To do</div>`;
          const dec = done ? [] : decryptFiles(j);
          for (const it of items) {
            const key = `${j.id}|${it.key}`;
            const chk = !!state.checks[key];
            // Files to decrypt get your DECRYPT power next to them.
            const f = !chk && DECRYPT_COND.test(it.kind) && dec.find((x) => x.name === it.text);
            const c = f && decryptCheck(f);
            const badge = c ? `<span class="badge ${c.ok === false ? "bad" : c.ok && f.need != null ? "ok" : ""}" title="${esc(c.tip)}">${c.text}</span>` : "";
            html += `<label class="${chk ? "chk" : ""}"><input type="checkbox" data-key="${esc(key)}" ${chk ? "checked" : ""}>
              <span>${it.kind ? esc(it.kind) + " " : ""}${esc(it.what)}: ${esc(it.text)}</span>${chk && state.auto[key] ? `<span class="auto" title="Ticked by the tracker when the game showed this step done">\u2713 auto</span>` : ""}${badge}${it.what === "ip" && it.text ? `<button class="cp" data-copy="${esc(it.text)}" title="Copy IP">copy</button>` : ""}</label>`;
          }
        }
        if (servers.length) {
          html += `<div class="sec">Servers</div>`;
          for (const rs of servers) {
            html += `<div class="srv"><span class="ip">${esc(rs.serverName ?? "")}${rs.serverName && rs.serverIp ? " &middot; " : ""}${esc(rs.serverIp ?? "")}</span>${accessBadge(rs)}</div>`;
            const r = net.reach(net.find(rs));
            if (r.route && r.route.length > 2 && r.text !== "no access") html += `<div class="route">${routeLine(r.route)}</div>`;
          }
        }
        html += `</div>`;
      }
      const seen = Object.keys(net.servers).length;
      const m = state.market;
      const when = m?.at ? new Date(m.at).toTimeString().slice(0, 5) : "";
      const rs = markets.resets();
      const reset = rs.length
        ? `Job resets: ${rs.map((r) => `<span title="${esc(r.server)}">${esc(r.name)}</span> ${r.fresh ? `<span class="new">new jobs</span>${r.left ? ` (next ${r.left})` : ""}` : r.left || "?"}`).join(" &middot; ")}.<br>`
        : "";
      html += `<div class="empty">${m?.at ? `Market (${when}): ${m.offers ?? "?"} offers, ${m.taken ?? "?"} taken.<br>` : ""}${reset}${seen} servers known from the network map.</div></div>`;
    }
    // Rewriting the panel resets its scroll and can swallow a click, so only
    // write it when something other than the ticking countdowns changed.
    if (html === lastHtml) return tickTimes();
    const body = panel.querySelector(".b");
    const scroll = body ? body.scrollTop : 0;
    setHTML(panel, html);
    lastHtml = html;
    tickTimes();
    const nb = panel.querySelector(".b");
    if (nb) nb.scrollTop = scroll;
  }

  // Countdowns update in place, without redrawing the panel.
  function tickTimes() {
    if (!panel) return;
    for (const el of panel.querySelectorAll(".time[data-end]")) {
      const t = timeLeft({ endTime: el.dataset.end });
      if (el.textContent !== t) el.textContent = t;
    }
  }

  // Alt+J or the toolbar menu shows or hides the panel.
  window.__cor3.helper("jobs", () => state.panel.open, (on) => { state.panel.open = on; save(); render(); });

  // ---------- access marks on the market's job cards ----------
  // The cards only show server names as text ("Servers - RM7-S4L2, 10.0.0.7"),
  // so match each name/IP against the servers seen on the network map.
  const MARK_CLASS = "cor3-jt-mark";
  const { GREEN, RED } = window.__cor3.color;
  const SERVER_TEXT = [
    '[data-component-name="JobCardCollapsedText"]',
    '[data-component-name="JobCardExpandedInfoValue"]',
    '[data-component-name="JobSideoutInfoValue"]',
  ].join(",");

  // Text of an element without our own mark.
  function ownText(el) {
    let text = "";
    for (const n of el.childNodes) if (!(n.classList && n.classList.contains(MARK_CLASS))) text += n.textContent;
    return text.trim();
  }

  // The "Servers" line of every job card: the first text line of a collapsed
  // card, and the value next to the same label in the expanded views.
  function serverLines() {
    const out = [];
    let label = null;
    for (const card of document.querySelectorAll('[data-component-name="JobCardCollapsed"]')) {
      const first = card.querySelector('[data-component-name="JobCardCollapsedText"]');
      if (!first) continue;
      const text = ownText(first);
      const i = text.indexOf(" - ");
      if (i < 0) continue;
      label = label || text.slice(0, i).trim();
      out.push({ el: first, list: text.slice(i + 3) });
    }
    for (const el of document.querySelectorAll(SERVER_TEXT)) {
      if (el.getAttribute("data-component-name") === "JobCardCollapsedText") continue;
      const labelEl = el.previousElementSibling;
      const list = ownText(el);
      const isServers = (label && labelEl && ownText(labelEl) === label) ||
        list.split(",").some((t) => net.lookup(t.trim()));
      if (isServers) out.push({ el, list });
    }
    return out;
  }

  // Why a server blocks a job right now, or null when it doesn't.
  function blocker(token) {
    const s = net.lookup(token);
    if (!s) return `${token}: not on your network map yet, open the map`;
    const r = net.reach(s);
    if (net.inMaint(s)) {
      const l = left(s.maintenanceEndsAt);
      return `${token}: in maintenance${l ? `, ${l} left` : ""}`;
    }
    if (r.ok === true) return null;
    const def = s.serverDefenceRate, hack = hackPower(s);
    if (r.ok === false && r.text !== "no route" && r.text !== "no HACK tool" && typeof def === "number" && hack != null && hack < def) {
      return `${token}: ${net.tooStrong(s)}`;
    }
    return `${token}: ${r.tip}`;
  }

  // One mark per job card: ✓ when you can do the job now (every server is
  // yours or within reach), ✗ otherwise. Hovering it says what blocks it.
  // The job behind a card, from the card's React props (or its id in the
  // market's offers and your taken jobs).
  const jobLike = (o) => o && typeof o === "object" && o.id != null && ("conditions" in o || "relatedServers" in o);
  function cardJob(el) {
    return findProps(el, (p) => {
      if (jobLike(p)) return p;
      for (const k in p) if (jobLike(p[k])) return p[k];
      const id = p.jobId ?? null;
      return id != null ? offers.get(String(id)) || state.jobs[String(id)] || null : null;
    }, 15);
  }

  function annotateJobCards() {
    for (const { el, list } of serverLines()) {
      const tokens = list.split(",").map((t) => t.trim()).filter((t) => t && t !== "N/A");
      let mark = el.querySelector(`:scope > .${MARK_CLASS}`);
      if (!tokens.length) { if (mark) mark.remove(); continue; }
      const job = cardJob(el);
      const files = job ? decryptFiles(job) : [];
      const blocks = tokens.map(blocker).filter(Boolean).concat(job ? decryptBlockers(job) : []);
      const ok = !blocks.length;
      const unsure = files.some((f) => decryptCheck(f).ok === null);
      const tip = ok
        ? "You can do this job now: every server is yours or within reach" +
          (!files.length ? "" : unsure ? "; open your Loadout to check your DECRYPT power"
            : files.every((f) => f.need != null) ? ", and your DECRYPT is strong enough"
            : ", and you have a DECRYPT program for its files (the game shows the power a file needs when you analyse it)")
        : `Blocked by:\n${blocks.join("\n")}`;
      if (!mark) {
        mark = document.createElement("span");
        mark.className = MARK_CLASS;
        mark.style.cssText = "margin-left:6px;font-weight:700;cursor:help";
        el.appendChild(mark);
      }
      const ch = ok ? "\u2713" : "\u2717";
      if (mark.textContent !== ch) mark.textContent = ch;
      mark.style.color = ok ? GREEN : RED;
      if (mark.title !== tip) mark.title = tip;
    }
  }

  // ---------- job steps inside a server's terminal ----------
  // The server terminal (SAI Terminal) lists a server's blacklisted IPs
  // (Transit Access), files and logs. Rows a taken job needs get an outline
  // (red: delete, blue: download, yellow: other), the full name on hover, and
  // their tab a dot. Steps that add something (an IP, an upload) show as a
  // hint by the tabs. A step ticks itself in the panel when its row goes away
  // after a delete, or shows up after an add, while that list stays open.
  const T_STYLE_ID = "cor3-jt-term-style";
  const T_CSS = `
    [data-cor3-jt] { position: relative !important; border-radius: 3px; }
    [data-cor3-jt="delete"] { outline: 2px solid #ff5a4f !important; outline-offset: -2px; background-color: rgba(255,90,79,.07) !important; }
    [data-cor3-jt="download"] { outline: 2px solid #4fd1e8 !important; outline-offset: -2px; background-color: rgba(79,209,232,.07) !important; }
    [data-cor3-jt="job"] { outline: 2px solid #ffc800 !important; outline-offset: -2px; background-color: rgba(255,200,0,.06) !important; }
    [data-cor3-jt]::before { content: attr(data-cor3-jt-tag); position: absolute; left: 4px; top: 1px; z-index: 2;
      font: 700 9px/13px ui-monospace, Consolas, monospace; letter-spacing: .05em; padding: 0 5px; border-radius: 2px; pointer-events: none; }
    [data-cor3-jt="delete"]::before { background: #ff5a4f; color: #1a0b0a; }
    [data-cor3-jt="download"]::before { background: #4fd1e8; color: #06171b; }
    [data-cor3-jt="job"]::before { background: #ffc800; color: #1a1400; }
    [data-cor3-jt-dot] { position: relative !important; }
    [data-cor3-jt-dot]::after { content: ""; position: absolute; top: 2px; right: 0; width: 7px; height: 7px; border-radius: 50%;
      background: #ffc800; box-shadow: 0 0 6px #ffc800; pointer-events: none; }
  `;
  const TAB_FOR = { ip: /transit/i, file: /^files?$/i, log: /^logs?$/i };
  const actionOf = (kind) => /delet|remov|eras|wipe|clear|purge/i.test(kind) ? "delete"
    : /download|steal|copy|exfil/i.test(kind) ? "download"
    : /add|upload|plant|place|insert|inject/i.test(kind) ? "add" : "job";
  const norm = (t) => String(t || "").replace(/\s+/g, " ").trim();

  function doneCount(job, items) {
    return items.filter((it) => state.checks[`${job.id}|${it.key}`]).length;
  }
  // Nothing left to do on the job's servers: what's left (decrypting a
  // downloaded file) happens in your own downloads.
  function serversDone(job) {
    if (job.canComplete) return true;
    const items = conditionItems(job);
    return items.length > 0 && items.every((it) => it.local || state.checks[`${job.id}|${it.key}`]);
  }
  function tick(key) {
    if (state.checks[key]) return false;
    state.checks[key] = true;
    state.auto[key] = true;
    return true;
  }
  function tickAll(job) {
    for (const it of conditionItems(job)) tick(`${job.id}|${it.key}`);
  }

  // The open terminal: the window around the "LOGS" / "FILES" / "TRANSIT
  // ACCESS" tab buttons.
  const leafText = (el) => el.childElementCount === 0 ? norm(el.textContent) : null;
  function findTerminal() {
    // A native text search is far cheaper than walking every element.
    const found = document.evaluate(
      "//body//text()[translate(normalize-space(), 'logs', 'LOGS')='LOGS']",
      document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
    let logsTab = null;
    for (let i = 0; i < found.snapshotLength && !logsTab; i++) {
      const el = found.snapshotItem(i).parentElement;
      if (el && !el.closest('[id^="cor3-"]') && el.getClientRects().length) logsTab = el;
    }
    if (!logsTab) return null;
    let tabBar = logsTab.parentElement;
    for (let i = 0; tabBar && i < 4 && !/transit/i.test(tabBar.textContent); i++) tabBar = tabBar.parentElement;
    if (!tabBar) return null;
    let root = tabBar;
    for (let i = 0; root && i < 8; i++, root = root.parentElement) {
      if (root.querySelectorAll("button").length > 4 && root.textContent.length > tabBar.textContent.length + 40) break;
    }
    if (!root) return null;
    const tabs = {};
    for (const el of tabBar.querySelectorAll("*")) {
      const t = leafText(el);
      if (!t) continue;
      for (const k in TAB_FOR) if (TAB_FOR[k].test(t)) tabs[k] = el.closest("button, [role=tab]") || el;
    }
    return { root, tabBar, tabs };
  }

  // Which job server this terminal is: the one whose name or IP shows in it
  // outside the lists (the title next to the tabs).
  function terminalServer(term) {
    const head = norm(term.root.textContent.slice(0, 400));
    for (const j of Object.values(state.jobs)) {
      for (const rs of j.relatedServers || []) {
        if ((rs.serverName && head.includes(rs.serverName)) || (rs.serverIp && head.includes(rs.serverIp))) return rs;
      }
    }
    return null;
  }

  // The list row around a text element: the first ancestor that has
  // look-alike siblings (same tag and class) and the row's buttons, i.e. one
  // row of the list, not the name cell next to the type and size cells.
  function rowOf(el, root) {
    let cur = el;
    for (let i = 0; cur && cur !== root && i < 8; i++, cur = cur.parentElement) {
      const p = cur.parentElement;
      if (!p) break;
      const same = [...p.children].filter((c) => c.tagName === cur.tagName && c.className === cur.className);
      // A row holds its action buttons; a cell next to other cells doesn't.
      if (same.length >= 2 && cur.querySelector("button, [role=button]")) return cur;
    }
    return null;
  }

  // Text elements in the terminal whose text is exactly `text`, or with
  // `anyExt` the same file name whatever its extension.
  function findText(root, text, anyExt) {
    const key = (t) => anyExt ? baseName(norm(t)) : norm(t);
    const want = key(text);
    const out = [];
    for (const el of root.querySelectorAll("*")) {
      if (el.childElementCount || el.closest('[id^="cor3-"]')) continue;
      if (key(el.textContent) === want) out.push(el);
    }
    return out;
  }

  // The open tab: the one whose background differs from the other two.
  function activeTab(term) {
    const ks = Object.keys(term.tabs);
    if (ks.length < 3) return null;
    const bg = {};
    for (const k of ks) {
      const el = term.tabs[k];
      bg[k] = getComputedStyle(el).backgroundColor + getComputedStyle(el.parentElement).backgroundColor;
    }
    const odd = ks.filter((k) => ks.filter((o) => bg[o] === bg[k]).length === 1);
    return odd.length === 1 ? odd[0] : null;
  }

  // Steps seen in a terminal list: key -> { tab, seen }. A step only ticks
  // while the same tab stays open: its row went away (delete) or showed up (add).
  const seenRows = new Map();
  let hintHost = null, hintBox = null, lastHint = "";

  function clearMarks(keep) {
    for (const el of document.querySelectorAll("[data-cor3-jt]:not([data-cor3-jt-tile])")) if (!keep.has(el)) {
      el.removeAttribute("data-cor3-jt"); el.removeAttribute("data-cor3-jt-tag"); el.removeAttribute("data-cor3-jt-key");
      if (el.dataset.cor3JtTitle != null) { el.title = el.dataset.cor3JtTitle; delete el.dataset.cor3JtTitle; }
    }
  }

  function markStyle() {
    if (document.getElementById(T_STYLE_ID)) return;
    const st = document.createElement("style");
    st.id = T_STYLE_ID; st.textContent = T_CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function markTerminal() {
    if (!document.body) return;
    markStyle();
    const term = Object.keys(state.jobs).length ? findTerminal() : null;
    const marked = new Set(), dots = new Set(), adds = [];
    let changed = false;
    const rs = term && terminalServer(term);
    if (!term || !rs) seenRows.clear();
    if (term && rs) {
      const tab = activeTab(term);
      for (const job of Object.values(state.jobs)) {
        if (job.status !== "TAKEN" || !(job.relatedServers || []).some((x) =>
          (rs.serverIp && x.serverIp === rs.serverIp) || (rs.serverName && x.serverName === rs.serverName))) continue;
        for (const it of conditionItems(job)) {
          const key = `${job.id}|${it.key}`;
          if (it.done && tick(key)) changed = true;
          if (!it.text || !TAB_FOR[it.what] || it.local) continue;
          const act = actionOf(it.kind);
          // Download and decrypt jobs may name another extension than the server's file.
          const anyExt = it.what === "file" && /download|decrypt/i.test(it.kind);
          const hits = tab === it.what
            ? findText(term.root, it.text, anyExt).map((el) => rowOf(el, term.root)).filter(Boolean) : [];
          if (tab === it.what && !state.checks[key]) {
            const prev = seenRows.get(key);
            if (prev && prev.tab === tab) {
              if (act === "delete" && prev.seen && !hits.length && tick(key)) changed = true;
              if (act === "add" && !prev.seen && hits.length && tick(key)) changed = true;
            }
            seenRows.set(key, { tab, seen: hits.length > 0 });
          } else seenRows.delete(key);
          if (state.checks[key]) continue;
          if (term.tabs[it.what]) dots.add(term.tabs[it.what]);
          if (act === "add") { adds.push(it); continue; }
          const tag = act === "delete" ? "JOB · DELETE" : act === "download" ? "JOB · DOWNLOAD" : "JOB";
          const tip = `${it.text}\nJob "${job.name || job.id}": ${it.kind || act}`;
          for (const row of hits) {
            marked.add(row);
            if (row.getAttribute("data-cor3-jt") !== act) row.setAttribute("data-cor3-jt", act);
            if (row.getAttribute("data-cor3-jt-tag") !== tag) row.setAttribute("data-cor3-jt-tag", tag);
            if (row.getAttribute("data-cor3-jt-key") !== key) row.setAttribute("data-cor3-jt-key", key);
            if (row.dataset.cor3JtTitle == null) row.dataset.cor3JtTitle = row.title || "";
            if (row.title !== tip) row.title = tip;
          }
        }
      }
    }
    clearMarks(marked);
    for (const el of document.querySelectorAll("[data-cor3-jt-dot]")) if (!dots.has(el)) el.removeAttribute("data-cor3-jt-dot");
    for (const el of dots) if (!el.hasAttribute("data-cor3-jt-dot")) el.setAttribute("data-cor3-jt-dot", "");
    showHint(term, adds);
    if (changed) { save(); render(); window.__cor3.emit("jobs"); }
  }

  // A download leaves the server's list as it was, so a download step ticks
  // when you click the download button on its outlined row. We only watch
  // the click; the game handles it as usual.
  document.addEventListener("click", (e) => {
    const btn = e.target.closest && e.target.closest("button");
    const row = btn && btn.closest('[data-cor3-jt="download"]');
    if (!row) return;
    const isDownload = btn.querySelector('[data-sentry-component="DownloadIcon"]') ||
      btn === row.querySelector("button");
    const key = row.getAttribute("data-cor3-jt-key");
    if (isDownload && key && tick(key)) { save(); render(); window.__cor3.emit("jobs"); setTimeout(markTerminal, 50); }
  }, true);

  // "Job: add 203.0.113.45 [copy]" under the terminal's tabs.
  function showHint(term, adds) {
    const html = term && adds.length ? adds.map((it) =>
      `<div>Job: ${it.what === "ip" ? "add" : "upload"} <b>${esc(it.text)}</b>${it.what === "ip" ? ` <button data-copy="${esc(it.text)}">copy</button>` : ""}</div>`).join("") : "";
    if (!html) { if (hintHost) hintHost.style.display = "none"; lastHint = ""; return; }
    if (!hintHost || !document.documentElement.contains(hintHost)) {
      const made = shadowHost("cor3-jt-term-hint", `
        :host { all: initial; }
        .h { position: fixed; z-index: 2147483645; background: #081016; border: 1px dashed #ffc800; border-radius: 4px;
             padding: 3px 8px; color: #ffe48a; font: 11px/1.6 ui-monospace, Consolas, monospace; }
        b { color: #fff3c4; }
        button { all: unset; font-size: 10px; padding: 0 5px; border-radius: 3px; background: #1d3640; color: #76c1d1; cursor: pointer; }
        button:hover { background: #2d4a55; color: #e6f6fa; }`);
      hintHost = made.host;
      hintBox = document.createElement("div");
      hintBox.className = "h";
      made.root.appendChild(hintBox);
      document.body.appendChild(hintHost);
      hintBox.addEventListener("click", async (e) => {
        const b = e.target.closest("button[data-copy]");
        if (!b) return;
        if (await copyText(b.dataset.copy)) { b.textContent = "copied"; setTimeout(() => { b.textContent = "copy"; }, 1200); }
      });
      lastHint = "";
    }
    hintHost.style.display = "";
    if (html !== lastHint) { setHTML(hintBox, html); lastHint = html; }
    const r = term.tabBar.getBoundingClientRect();
    hintBox.style.top = `${Math.round(r.bottom + 6)}px`;
    hintBox.style.right = `${Math.max(8, Math.round(window.innerWidth - r.right))}px`;
  }

  // ---------- files to decrypt in your Downloads ----------
  // Once a job's file is downloaded, the decrypt step happens on your own
  // desktop: the Downloads folder icon and the file inside it get the same
  // yellow outline as a job row in a terminal. Seeing the file there also
  // ticks its download step, in case the download click wasn't caught.
  // The icon tile around a name: the nearest ancestor holding a picture
  // (svg/img of icon size) and no other text or buttons.
  function tileOf(label) {
    const text = norm(label.textContent);
    let el = label;
    for (let i = 0; el && i < 3; i++) {
      el = el.parentElement;
      if (!el || norm(el.textContent) !== text || el.querySelector("button")) return null;
      const pic = [...el.querySelectorAll("svg, img")].find((p) => p.getBoundingClientRect().height >= 24);
      if (pic) return el;
    }
    return null;
  }
  // Icon tiles whose name is one of `names` (or that name with any extension).
  function findTiles(names) {
    const out = new Map();
    const ok = names.filter((n) => n && !/['"]/.test(n));
    if (!ok.length || !document.body) return out;
    const test = ok.map((n) => `normalize-space()='${n}' or starts-with(normalize-space(), '${baseName(n)}.')`).join(" or ");
    const found = document.evaluate(`//body//text()[${test}]`, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
    for (let i = 0; i < found.snapshotLength; i++) {
      const label = found.snapshotItem(i).parentElement;
      if (!label || label.closest('[id^="cor3-"]') || !label.getClientRects().length) continue;
      const tile = tileOf(label);
      const name = norm(label.textContent);
      const hit = ok.find((n) => n === name || baseName(n) === baseName(name));
      if (tile && hit) out.set(tile, hit);
    }
    return out;
  }

  function markDownloads() {
    const keep = new Set();
    let changed = false;
    // Files still to decrypt, and whether their download is done.
    const todo = [];
    for (const job of Object.values(state.jobs)) {
      if (job.status !== "TAKEN" || job.canComplete) continue;
      const items = conditionItems(job);
      for (const it of items) {
        if (!it.local || state.checks[`${job.id}|${it.key}`]) continue;
        const dl = items.find((x) => !x.local && x.text === it.text && x.what === "file");
        todo.push({ job, it, dlKey: dl && `${job.id}|${dl.key}` });
      }
    }
    if (todo.length) {
      markStyle();
      const files = findTiles(todo.map((t) => t.it.text));
      for (const [tile, name] of files) {
        const t = todo.find((x) => x.it.text === name);
        if (t.dlKey && tick(t.dlKey)) changed = true;
        keep.add(tile);
        setMark(tile, "job", "JOB · DECRYPT", `${name}\nJob "${t.job.name || t.job.id}": decrypt this file`);
      }
      // The Downloads folder, while a downloaded file waits to be decrypted.
      const waiting = todo.filter((t) => !t.dlKey || state.checks[t.dlKey]);
      if (waiting.length) for (const [tile] of findTiles(["Downloads"])) {
        if (files.has(tile)) continue;
        keep.add(tile);
        setMark(tile, "job", "JOB", `Decrypt ${waiting.map((t) => t.it.text).join(", ")} in here`);
      }
    }
    for (const el of document.querySelectorAll("[data-cor3-jt-tile]")) if (!keep.has(el)) {
      el.removeAttribute("data-cor3-jt"); el.removeAttribute("data-cor3-jt-tag"); el.removeAttribute("data-cor3-jt-tile");
      if (el.dataset.cor3JtTitle != null) { el.title = el.dataset.cor3JtTitle; delete el.dataset.cor3JtTitle; }
    }
    if (changed) { save(); render(); window.__cor3.emit("jobs"); }
  }
  function setMark(el, act, tag, tip) {
    if (!el.hasAttribute("data-cor3-jt-tile")) el.setAttribute("data-cor3-jt-tile", "");
    if (el.getAttribute("data-cor3-jt") !== act) el.setAttribute("data-cor3-jt", act);
    if (el.getAttribute("data-cor3-jt-tag") !== tag) el.setAttribute("data-cor3-jt-tag", tag);
    if (el.dataset.cor3JtTitle == null) el.dataset.cor3JtTitle = el.title || "";
    if (el.title !== tip) el.title = tip;
  }

  // ---------- market and job servers on the network map ----------
  // Every server on the map has four corner brackets around its icon. We
  // colour them: purple for a server with a market, yellow for a server one
  // of your active jobs still needs, and top purple / bottom yellow when it's
  // both. A job that's done, or has every step ticked, drops its yellow.
  // Hovering the icon says which market (and when its jobs reset) and which
  // job. Only colours and a tooltip are added; the game's layout stays as is.
  const PURPLE = "#a58bff", YELLOW = "#ffc800";
  // The game draws its corners in its own way, so we lay our own coloured
  // bracket over each one (a small span inside the corner box). The corners
  // only slide out when you hover a server (or it's selected); on a marked
  // server we keep them out, at the spot the game's hover moves them to.
  const SIDES = { ctl: "top left", ctr: "top right", cbl: "bottom left", cbr: "bottom right" };
  const MAP_CSS = `
    .cor3-map-corner { position: absolute; inset: -1px; pointer-events: none; box-sizing: border-box;
      border: 0 solid var(--cor3-c); filter: drop-shadow(0 0 3px var(--cor3-c)); }
    .cor3-map-corner.top { border-top-width: 2px; } .cor3-map-corner.bottom { border-bottom-width: 2px; }
    .cor3-map-corner.left { border-left-width: 2px; } .cor3-map-corner.right { border-right-width: 2px; }
    .cor3-map-corner.market { --cor3-c: ${PURPLE}; } .cor3-map-corner.job { --cor3-c: ${YELLOW}; }
    [data-cor3-map] > .network-map-server-icon-ctl { transform: translate(-10px, -10px) !important; }
    [data-cor3-map] > .network-map-server-icon-ctr { transform: translate(10px, -10px) !important; }
    [data-cor3-map] > .network-map-server-icon-cbl { transform: translate(-10px, 10px) !important; }
    [data-cor3-map] > .network-map-server-icon-cbr { transform: translate(10px, 10px) !important; }
    [data-cor3-map] > [class^="network-map-server-icon-c"] { opacity: 1 !important; visibility: visible !important; }
    .cor3-map-corner.own { inset: auto; width: 14px; height: 14px; }
    .cor3-map-corner.own.ctl { top: -6px; left: -6px; } .cor3-map-corner.own.ctr { top: -6px; right: -6px; }
    .cor3-map-corner.own.cbl { bottom: -6px; left: -6px; } .cor3-map-corner.own.cbr { bottom: -6px; right: -6px; }`;
  const MAP_STYLE_ID = "cor3-jt-map-style";
  // Our bracket inside one corner box, or none.
  function setCorner(box, side, kind) {
    let c = box.querySelector(":scope > .cor3-map-corner");
    if (!kind) { if (c) c.remove(); return; }
    if (!c) {
      if (getComputedStyle(box).position === "static") box.style.position = "relative";
      c = document.createElement("span");
      box.appendChild(c);
    }
    const cls = `cor3-map-corner ${SIDES[side]} ${kind}`;
    if (c.className !== cls) c.className = cls;
  }

  // The icon above a server's name box on the map: the name box's previous
  // sibling, holding the icon's picture.
  function iconAbove(label) {
    let el = label;
    for (let i = 0; el && i < 3; i++, el = el.parentElement) {
      const prev = el.previousElementSibling;
      if (prev && prev.querySelector("svg, img") && !prev.textContent.includes(norm(label.textContent))) return prev;
    }
    return null;
  }

  function markMap() {
    const keep = new Set();
    const onMap = document.querySelector('[class*="network-map-server"]');
    // Servers your active jobs still need, and which jobs.
    const jobsOn = new Map();
    if (onMap) for (const j of Object.values(state.jobs)) {
      if (j.status !== "TAKEN" || serversDone(j)) continue;
      for (const rs of j.relatedServers || []) {
        const key = rs.serverIp || net.find(rs)?.serverIp || rs.serverName;
        if (key) jobsOn.set(key, [...(jobsOn.get(key) || []), j.name || String(j.id)]);
      }
    }
    // Market and job servers by the name written under their icon.
    const byName = new Map();
    if (onMap) for (const s of Object.values(net.servers)) {
      const m = marketOf(s);
      const jobs = jobsOn.get(s.serverIp) || jobsOn.get(s.serverName) || [];
      if ((!m && !jobs.length) || !s.serverName || s.serverName.includes("'")) continue;
      const lines = [];
      if (m) lines.push(`${marketName(m)} market: ${m.resetAt ? resetText(m) : "open it once to see when its jobs reset"}`);
      for (const n of jobs) lines.push(`Job: ${n}`);
      byName.set(s.serverName.toLowerCase(), { kind: m && jobs.length ? "both" : m ? "market" : "job", tip: lines.join("\n") });
    }
    if (byName.size) {
      if (!document.getElementById(MAP_STYLE_ID)) {
        const st = document.createElement("style");
        st.id = MAP_STYLE_ID; st.textContent = MAP_CSS;
        (document.head || document.documentElement).appendChild(st);
      }
      const lower = "translate(normalize-space(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz')";
      const test = [...byName.keys()].map((n) => `${lower}='${n}'`).join(" or ");
      const found = document.evaluate(`//body//text()[${test}]`, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      for (let i = 0; i < found.snapshotLength; i++) {
        const label = found.snapshotItem(i).parentElement;
        const hit = label && byName.get(norm(label.textContent).toLowerCase());
        if (!hit || label.closest('[id^="cor3-"]')) continue;
        const icon = iconAbove(label);
        if (!icon || keep.has(icon)) continue;
        keep.add(icon);
        const part = (i) => hit.kind === "both" ? (i < 2 ? "market" : "job") : hit.kind;
        // The selected server has the game's own corner boxes; colour those.
        // The others have none, so we draw four corners around the icon.
        const boxes = ["ctl", "ctr", "cbl", "cbr"].map((side) => icon.querySelector(`:scope > .network-map-server-icon-${side}`));
        const own = !boxes.some(Boolean);
        boxes.forEach((box, i) => box && setCorner(box, Object.keys(SIDES)[i], part(i)));
        for (const c of icon.querySelectorAll(":scope > .cor3-map-corner")) if (!own) c.remove();
        if (own) {
          if (getComputedStyle(icon).position === "static") icon.style.position = "relative";
          Object.keys(SIDES).forEach((side, i) => {
            let c = icon.querySelector(`:scope > .cor3-map-corner.${side}`);
            if (!c) { c = document.createElement("span"); icon.appendChild(c); }
            const cls = `cor3-map-corner own ${side} ${SIDES[side]} ${part(i)}`;
            if (c.className !== cls) c.className = cls;
          });
        }
        if (!icon.hasAttribute("data-cor3-map")) icon.dataset.cor3MapTitle = icon.title || "";
        if (icon.getAttribute("data-cor3-map") !== hit.kind) icon.setAttribute("data-cor3-map", hit.kind);
        if (icon.title !== hit.tip) icon.title = hit.tip;
      }
    }
    for (const el of document.querySelectorAll("[data-cor3-map]")) if (!keep.has(el)) {
      el.removeAttribute("data-cor3-map");
      for (const c of el.querySelectorAll(".cor3-map-corner")) c.remove();
      el.title = el.dataset.cor3MapTitle || "";
      delete el.dataset.cor3MapTitle;
    }
  }

  // Countdowns tick once a second; card marks follow the game's page.
  window.__cor3.every(1000, () => {
    if (state.panel.open && !state.panel.min && Object.keys(state.jobs).length) render();
  }, "job tracker");
  window.__cor3.onDom(annotateJobCards, 250);
  window.__cor3.onDom(markTerminal, 300);
  window.__cor3.onDom(markDownloads, 300);
  window.__cor3.onDom(markMap, 400);
  // Ticking a step or finishing a job changes no game page, so redraw now.
  window.__cor3.on("jobs", () => { markMap(); markDownloads(); });
  document.addEventListener("DOMContentLoaded", render);
  if (document.readyState !== "loading") render();
})();
