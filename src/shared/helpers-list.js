// The helpers, in menu order. The one list the toolbar menu, the top bar's
// Helpers menu and the shortcuts are built from: id, name, Alt+key, and the
// line the toolbar menu shows under the name. net: true marks the helpers
// that read the game's data (they're flagged when the game's messages change).
// parent marks an option of another helper: shown under it, with no shortcut.
// Loaded in the page (before the helpers) and in the toolbar menu.
globalThis.__cor3Helpers = [
  { id: "minigames", name: "Minigame solvers", key: "H",
    desc: "ICE WALL Break, the protocol minigame and daily ops: shows the answer or best next move while one is open." },
  { id: "jobs", name: "Job tracker", key: "J", net: true,
    desc: "Panel with your taken jobs, to-dos, server access and routes; ✓ or ✗ on market jobs." },
  { id: "alerts", name: "Notify on reset", parent: "jobs",
    desc: "A browser notification when a market you've opened gets new jobs, even with the game in the background." },
  { id: "loadout", name: "Loadout & market", key: "L", net: true,
    desc: "Shows what programs and hardware do to your setup, and the best upgrade." },
  { id: "expeditions", name: "Expeditions", key: "E", net: true,
    desc: "Exact risk and rewards on choices, and mercenary odds." },
  { id: "inventory", name: "Inventory", key: "I", net: true,
    desc: "Sell price and rarity border on every item; drone parts marked keep or sell." },
  { id: "drone", name: "Drone parts", parent: "inventory",
    desc: "Keep or sell tags on drone parts. Switch off once your drone is built." },
  { id: "lighter", name: "Lite mode", key: "V",
    desc: "Turns off heavy effects (moving backgrounds, blur, endless animations). For slower computers or no hardware acceleration." },
  { id: "topbar", name: "Top bar", key: "B",
    desc: "Thin strip in the game: jobs ready, next deadline, open decisions, helper switches." },
];
