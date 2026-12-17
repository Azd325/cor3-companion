const { test } = require("node:test");
const assert = require("node:assert/strict");

const { loadPage } = require("./page.js");

// The job tracker with a loadout whose one DECRYPT program has this power.
function loadJobs(decryptPower) {
  const { window, feed } = loadPage(["src/shared/network.js", "src/shared/markets.js",
    "src/helpers/jobs/jobs.js", "src/helpers/loadout/loadout.js"]);
  feed({ event: { name: "loadout", action: "get" }, data: {
    resources: { softwarePower: [{ moduleId: "sw1", abilities: [{ type: "DECRYPT", computedPower: decryptPower }] }] },
    equippedHardware: {},
    equippedSoftware: [{ id: "sw1", name: "Decryptor", specs: [{ type: "DECRYPT" }] }],
    ownedSoftware: [],
  } });
  return { tracker: window.__cor3JobTracker, onPacket: feed };
}

function fileAnalysis(name, cryptRate, decryptPower) {
  return {
    event: { name: "desktop", action: "get.file.analysis" },
    data: { fileId: `id-${name}`, name, type: "eb52x", isEncrypted: true, cryptRate, decryptPower,
      canDecrypt: decryptPower >= cryptRate, canSell: false },
  };
}

const decryptJob = (fileName) => ({
  id: "j1",
  status: "TAKEN",
  conditions: { items: [{ type: "DecryptFile", details: { fileName } }] },
});

test("a file's crypt rate above your DECRYPT power is not decryptable", () => {
  const { tracker, onPacket } = loadJobs(24);
  onPacket(fileAnalysis("export_5289.eb52x", 29, 24));
  const [file] = tracker.decryptFiles(decryptJob("export_5289.eb52x"));
  assert.equal(file.need, 29);
  const check = tracker.decryptCheck(file);
  assert.equal(check.ok, false);
  assert.equal(check.text, "DECRYPT 24/29 &#10007;");
});

test("a file's crypt rate below your DECRYPT power is decryptable", () => {
  const { tracker, onPacket } = loadJobs(24);
  onPacket(fileAnalysis("notes_1200.eb52x", 20, 24));
  const [file] = tracker.decryptFiles(decryptJob("notes_1200.eb52x"));
  assert.equal(file.need, 20);
  const check = tracker.decryptCheck(file);
  assert.equal(check.ok, true);
  assert.equal(check.text, "DECRYPT 24/20 &#10003;");
});

test("a job's file matches the server's file whatever its extension", () => {
  const { tracker, onPacket } = loadJobs(24);
  onPacket(fileAnalysis("log_6564.bin", 20, 24));
  const [file] = tracker.decryptFiles(decryptJob("log_6564.dat"));
  assert.equal(file.need, 20);
});

const downloadDecryptJob = (fileName) => ({
  id: "j2",
  status: "TAKEN",
  relatedServers: [{ serverName: "RM7-N2L3", serverIp: "855.529.4.3" }],
  conditions: { items: [{ type: "DecryptDownloadedFile", details: { fileNames: [fileName] } }] },
});

test("a download-and-decrypt step is two steps: download, then decrypt", () => {
  const { tracker } = loadJobs(24);
  const items = tracker.conditionItems(downloadDecryptJob("export_1585.txt"));
  assert.deepEqual(JSON.parse(JSON.stringify(items.map((it) => [it.kind, it.text, !!it.local]))),
    [["Download", "export_1585.txt", false], ["Decrypt", "export_1585.txt", true]]);
  assert.notEqual(items[0].key, items[1].key);
  // The DECRYPT power check still finds the file.
  assert.equal(tracker.decryptFiles(downloadDecryptJob("export_1585.txt"))[0].name, "export_1585.txt");
});

test("once the file is downloaded, the job no longer needs its server", () => {
  const { tracker } = loadJobs(24);
  const job = downloadDecryptJob("export_1585.txt");
  tracker.state.jobs[job.id] = job;
  assert.equal(tracker.serversDone(job), false);
  const [dl] = tracker.conditionItems(job);
  tracker.state.checks[`${job.id}|${dl.key}`] = true;
  assert.equal(tracker.serversDone(job), true);
});
