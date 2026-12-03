const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadPage } = require("./page.js");

// Just enough DOM for class selectors, descendants and comma lists.
function el(className, children = [], text = "") {
  const attrs = new Set();
  const node = {
    className, children, textContent: text, parent: null, style: {},
    setAttribute: (name) => attrs.add(name),
    hasAttribute: (name) => attrs.has(name),
    removeAttribute: (name) => attrs.delete(name),
    querySelectorAll: (selector) => children.flatMap((c) => [c, ...c.querySelectorAll("*")]).filter((c) => matches(c, selector)),
    querySelector: (selector) => node.querySelectorAll(selector)[0] || null,
  };
  for (const c of children) c.parent = node;
  return node;
}

function matches(node, selector) {
  return selector.split(",").some((part) => {
    const names = part.trim().split(/\s+/);
    const is = (n, name) => name === "*" || n.className.split(" ").includes(name.slice(1));
    if (!is(node, names.pop())) return false;
    for (let up = node.parent; up && names.length; up = up.parent) {
      if (is(up, names[names.length - 1])) names.pop();
    }
    return !names.length;
  });
}

const BUTTONS = ["Time format is incorrect", "Event type is incorrect", "Missing /sector parameter",
  "Missing /status parameter", "/sector parameter is incorrect", "/status parameter is incorrect"];

const errorBlock = (line) => el("error-analysis-block", [
  el("log-line-display", [], line),
  el("error-types", BUTTONS.map((label) => el("error-type-button", [], label))),
]);

test("the Format Revision step outlines the right error button for each line", () => {
  const blocks = [errorBlock("[20:13:57] SCAN /status=OK"), errorBlock("[05:18:28] PINGG /sector=116 /status=WARN")];
  const body = el("", [el("game-container", [el("analysis-container", blocks)])]);
  let game;
  loadPage(["src/helpers/minigames/dailyops.js"], {
    window: { __cor3Minigames: { add: (g) => { game = g; } } },
    document: { querySelector: body.querySelector, querySelectorAll: (s) => (s.startsWith(".") ? body.querySelectorAll(s) : []) },
  });

  assert.equal(game.open(), true);
  game.tick();

  const outlined = blocks.map((block) => block.querySelectorAll(".error-type-button")
    .filter((button) => button.style.outline).map((button) => button.textContent));
  assert.deepEqual(outlined, [["Missing /sector parameter"], ["Event type is incorrect"]]);
});
