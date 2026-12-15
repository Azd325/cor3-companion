const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const { loadPage } = require("./page.js");

const STORE_KEY = "cor3-inventory-helper";

// A game tile with the React props the helper reads, and the few DOM calls it makes.
function tile(item) {
  const el = {
    style: {}, children: [], parentElement: null,
    attrs: new Map(),
    __reactFiber$t: { memoizedProps: { item }, return: null },
    closest: () => null,
    contains: (x) => x === el,
    getAttribute: (k) => el.attrs.get(k) ?? null,
    hasAttribute: (k) => el.attrs.has(k),
    setAttribute: (k, v) => el.attrs.set(k, v),
    removeAttribute: (k) => el.attrs.delete(k),
    appendChild: (c) => { c.remove = () => { el.children = el.children.filter((x) => x !== c); }; el.children.push(c); },
    querySelector: (sel) => el.children.find((c) => "." + c.className === sel.replace(":scope > ", "")) || null,
  };
  return el;
}
const tagsOf = (el) => el.children.map((c) => c.className.replace("cor3-inv-", "") + ":" + c.textContent);

function page(storage, tiles) {
  const all = () => tiles.flatMap((t) => t.children.filter((c) => c.className === "cor3-inv-drone"));
  const created = () => ({ style: {}, className: "", textContent: "", title: "" });
  return loadPage(["src/helpers/inventory/drone.js", "src/helpers/inventory/inventory.js"], {
    storage,
    document: { createElement: created, querySelectorAll: (sel) => (sel === "[data-component-name]" ? tiles : sel === ".cor3-inv-drone" ? all() : []) },
  });
}
// One Water vial (744 cr) in the stash: a drone part, 3 needed.
const VIAL = { id: 1, name: "Water vial", sellPrice: 744, canSell: true, quantity: 1 };
const stashPacket = { data: { items: [VIAL], maxCapacity: 10, currentUsage: 1 } };

test("a stashed drone part gets its tag and price with Drone parts on", () => {
  const t = tile(VIAL);
  const { feed } = page({}, [t]);
  feed(stashPacket);
  assert.deepEqual(tagsOf(t).sort(), ["drone:1/3", "price:744 cr"]);
});

test("with Drone parts off a stashed drone part keeps its price but gets no tag", () => {
  const t = tile(VIAL);
  const { feed } = page({ [STORE_KEY]: { enabled: true, drone: false } }, [t]);
  feed(stashPacket);
  assert.deepEqual(tagsOf(t), ["price:744 cr"]);
});

test("switching Drone parts off removes the tags and on draws them again", () => {
  const t = tile(VIAL);
  const { window, feed } = page({}, [t]);
  feed(stashPacket);
  window.__cor3Toggles.drone.set(false);
  assert.deepEqual(tagsOf(t), ["price:744 cr"]);
  window.__cor3Toggles.drone.set(true);
  assert.deepEqual(tagsOf(t).sort(), ["drone:1/3", "price:744 cr"]);
});

test("with Drone parts off, loot in an open expedition container gets no tag", () => {
  const lootItem = { id: 2, name: "Water vial", quantity: 1 };
  const on = tile(lootItem), off = tile(lootItem);
  const packet = { data: { containerData: [lootItem] } };
  page({}, [on]).feed(packet);
  page({ [STORE_KEY]: { drone: false } }, [off]).feed(packet);
  assert.deepEqual(tagsOf(on), ["drone:1/3"]);
  assert.deepEqual(tagsOf(off), []);
});

test("the Drone parts choice is remembered and defaults to on", () => {
  const first = page({}, []);
  assert.equal(first.window.__cor3Toggles.drone.get(), true);
  first.window.__cor3Toggles.drone.set(false);
  const saved = JSON.parse(first.store.get(STORE_KEY));
  assert.equal(saved.drone, false);
  const reloaded = page({ [STORE_KEY]: saved }, []);
  assert.equal(reloaded.window.__cor3Toggles.drone.get(), false);
  const older = page({ [STORE_KEY]: { enabled: true } }, []);
  assert.equal(older.window.__cor3Toggles.drone.get(), true);
});

test("switching Drone parts off removes a tag on a tile the helper no longer matches", () => {
  const t = tile(VIAL);
  const { window, feed } = page({}, [t]);
  feed(stashPacket);
  t.__reactFiber$t.memoizedProps = { item: { id: 999 } };
  window.__cor3Toggles.drone.set(false);
  assert.deepEqual(tagsOf(t), ["price:744 cr"]);
});

test("a rare drone part keeps its rarity border and the stash value line with Drone parts off", () => {
  const rare = { ...VIAL, tier: "rare" };
  const packet = { data: { items: [rare], maxCapacity: 10, currentUsage: 1 } };
  const shown = (storage) => {
    const t = tile(rare);
    const wrap = { sum: null, querySelector: () => wrap.sum, insertBefore: (n) => { wrap.sum = n; } };
    const grid = { parentElement: wrap, contains: (x) => x === t };
    t.parentElement = grid;
    page(storage, [t]).feed(packet);
    return { outline: t.style.outline, mark: t.attrs.get("data-cor3-inv-top"), sum: wrap.sum && wrap.sum.textContent };
  };
  const on = shown({}), off = shown({ [STORE_KEY]: { drone: false } });
  assert.deepEqual(on, { outline: "2px solid #4da3ff", mark: "#4da3ff", sum: "Stash value 744 cr \u00b7 1/10 slots" });
  assert.deepEqual(off, on);
});

test("each switch saves only its own field over what another tab stored", () => {
  const a = page({}, []);
  a.store.set(STORE_KEY, JSON.stringify({ enabled: false, drone: true }));
  a.window.__cor3Toggles.drone.set(false);
  assert.deepEqual(JSON.parse(a.store.get(STORE_KEY)), { enabled: false, drone: false });
  const b = page({}, []);
  b.store.set(STORE_KEY, JSON.stringify({ enabled: true, drone: false }));
  b.window.__cor3Toggles.inventory.set(false);
  assert.deepEqual(JSON.parse(b.store.get(STORE_KEY)), { enabled: false, drone: false });
});

test("Drone parts is the row right after Inventory, an option with no shortcut", () => {
  const ctx = vm.createContext({});
  vm.runInContext(readFileSync(join(__dirname, "../src/shared/helpers-list.js"), "utf8"), ctx);
  const list = vm.runInContext("__cor3Helpers", ctx);
  const at = list.findIndex((x) => x.id === "inventory");
  assert.equal(list[at + 1].id, "drone");
  assert.equal(list[at + 1].parent, "inventory");
  assert.equal(list[at + 1].key, undefined);
});
