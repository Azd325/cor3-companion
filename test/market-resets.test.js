const { test } = require("node:test");
const assert = require("node:assert/strict");

const { loadPage } = require("./page.js");

// Network map, market resets and the job tracker in a stubbed page.
function loadJobs(storage) {
  const { window, feed } = loadPage(["src/shared/network.js", "src/shared/markets.js", "src/helpers/jobs/jobs.js"], { storage });
  return { feed, jt: window.__cor3Markets, net: window.__cor3Net };
}

const iso = (ms) => new Date(Date.now() + ms).toISOString();
const ev = (action, data) => ({ data: ["market", { event: { name: "market", action }, data }] });

test("each market keeps its own job reset", () => {
  const { feed, jt } = loadJobs();
  feed(ev("get.options", { market: { id: "m1", marketName: "SOYUZ" } }));
  feed(ev("get.jobs", { jobs: [], nextJobsResetAt: iso(3600e3) }));
  feed(ev("get.options", { market: { id: "m2", marketName: "HOME" } }));
  feed(ev("get.jobs", { jobs: [], nextJobsResetAt: iso(600e3) }));
  const rs = jt.resets();
  assert.deepEqual([...rs.map((r) => r.name)], ["HOME", "SOYUZ"]);
  assert.ok(rs.every((r) => !r.fresh));
});

test("a job list that arrives before the market's info still lands on it", () => {
  const { feed, jt } = loadJobs();
  feed(ev("get.jobs", { jobs: [], nextJobsResetAt: iso(600e3) }));
  feed(ev("get.options", { market: { id: "m3", marketName: "USOL" } }));
  assert.equal(jt.resets()[0].name, "USOL");
});

test("a passed reset shows as new jobs, first", () => {
  const { feed, jt } = loadJobs();
  feed(ev("get.options", { market: { id: "a", marketName: "D4RK" } }));
  feed(ev("get.jobs", { jobs: [], nextJobsResetAt: iso(600e3) }));
  feed(ev("get.options", { market: { id: "b", marketName: "HOME" } }));
  feed(ev("get.jobs", { jobs: [], nextJobsResetAt: iso(-1000) }));
  const rs = jt.resets();
  assert.equal(rs[0].name, "HOME");
  assert.equal(rs[0].fresh, true);
});

test("map servers link to their market by marketId", () => {
  const { feed, jt, net } = loadJobs();
  feed({ data: ["map", { event: { action: "get.map" }, data: { servers: [
    { id: "s1", serverIp: "10.0.0.9", serverName: "SRM7-M", isAccessible: true, marketId: "m1" },
  ], connections: [] } }] });
  feed(ev("get.options", { market: { id: "m1" } }));
  feed(ev("get.jobs", { jobs: [], nextJobsResetAt: iso(600e3) }));
  const [r] = jt.resets();
  assert.equal(r.name, "SRM7-M"); // no market name yet: falls back to the server's name
  assert.equal(net.servers["10.0.0.9"].marketId, "m1");
});

test("a passed reset is counted forward by the market's cycle", () => {
  const { feed, jt } = loadJobs();
  feed(ev("get.options", { market: { id: "h", marketName: "HOME" } }));
  // Last seen reset was 7h ago; HOME resets every 6h, so the next is in 5h.
  feed(ev("get.jobs", { jobs: [], nextJobsResetAt: iso(-7 * 3600e3) }));
  const [r] = jt.resets();
  assert.equal(r.fresh, true);
  assert.ok(Math.abs(r.ms - 5 * 3600e3) < 5000);
});

test("the cycle is learned from two reset times", () => {
  const { feed, jt } = loadJobs();
  feed(ev("get.options", { market: { id: "x", marketName: "NEWMARKET" } }));
  feed(ev("get.jobs", { jobs: [], nextJobsResetAt: iso(-9 * 3600e3) }));
  feed(ev("get.options", { market: { id: "x", marketName: "NEWMARKET" } }));
  feed(ev("get.jobs", { jobs: [], nextJobsResetAt: iso(-2 * 3600e3) }));
  const [r] = jt.resets();
  assert.ok(Math.abs(r.ms - 5 * 3600e3) < 5000); // 7h cycle: -2h + 7h
});

test("markets and servers saved by the old job tracker carry over", () => {
  const { jt, net } = loadJobs({
    "cor3-job-tracker": { jobs: {}, servers: { "10.0.0.9": { id: "s1", serverIp: "10.0.0.9", serverName: "SRM7-M", marketId: "m1" } },
      markets: { m1: { id: "m1", name: "SOYUZ", resetAt: iso(600e3) } } },
  });
  assert.equal(net.servers["10.0.0.9"].serverName, "SRM7-M");
  assert.equal(jt.resets()[0].name, "SOYUZ");
});

test("the reset alerts get every market's next reset and cycle", () => {
  const { feed, jt } = loadJobs();
  feed(ev("get.options", { market: { id: "h", marketName: "HOME" } }));
  feed(ev("get.jobs", { jobs: [], nextJobsResetAt: iso(600e3) }));
  const [s] = jt.schedule();
  assert.equal(s.name, "HOME");
  assert.equal(s.cycle, 6 * 3600e3);
});
