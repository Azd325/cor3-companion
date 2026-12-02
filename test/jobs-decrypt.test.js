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
