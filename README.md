# <img src="src/icons/icon-128.png" alt="" width="40" align="center"> COR3 Companion

**Play cor3.gg with a sharper edge.** COR3 Companion solves the puzzles with you, keeps track of your jobs and
the route to every server, tells you which upgrade is worth buying, and shows the real odds on expeditions.
All of it right inside the game.

[![Install for Firefox](https://img.shields.io/badge/Firefox-Install-FF7139?style=for-the-badge&logo=firefoxbrowser&logoColor=white)](#firefox)
[![Install for Chrome](https://img.shields.io/badge/Chrome%2C%20Edge%2C%20Brave-Install-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](#chrome-edge-brave)
[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/nvanderwaal)

Free, no account, no tracking. Works in Firefox, Chrome, Edge and Brave.

<img src="store/screenshots/1-job-tracker.png" alt="Job tracker: every taken job with its to-do list, server access and the route to each server" width="800">

## What you get

| Helper | What it does for you | Key |
|---|---|---|
| [Job tracker](#job-tracker) | Your jobs, what's left to do, and the route to every server; optional [notification on market reset](#notify-on-reset) | Alt+J |
| [Expeditions](#expeditions) | Clear risk and reward numbers on every decision, and real death odds | Alt+E |
| [Loadout & market](#loadout--market) | Whether a part or program is an upgrade before you buy it | Alt+L |
| [Minigame solvers](#minigame-solvers) | ICE WALL Break, the protocol minigame and daily ops: the answer or best next move | Alt+H |
| [Inventory](#inventory) | Sell prices, rarity colours, your stash's total value and drone parts to keep | Alt+I |
| [Top bar](#top-bar) | What needs you now, at a glance | Alt+B |
| [Lite mode](#lite-mode) | Turns off heavy effects for slower computers (off until you want it) | Alt+V |

Every helper can be switched on or off with its key, from the extension's icon in the toolbar, or from the
**Helpers** menu in the top bar. It remembers your choices.

## Install

### Chrome, Edge, Brave

Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/cor3-companion/klgheffipeaecholkjggmklgbmbnbfbi):
click **Add to Chrome**, then **Add extension**. It **updates itself**. Edge users: allow extensions from other
stores when Edge asks.

### Firefox

Install it from [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/cor3-companion/): click
**Add to Firefox**, then **Add**. It **updates itself**.

### Manual install on Chrome (no store)

If you'd rather not use the store:

1. Download [`cor3-companion-chrome.zip`](https://github.com/nvanderwaal/cor3-companion/releases/latest/download/cor3-companion-chrome.zip) and unzip it into a folder
   you keep, e.g. `Documents\cor3-companion`. Chrome loads the extension from there, so don't delete it.
2. Open `chrome://extensions` (Edge: `edge://extensions`) and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick that folder.

This copy can't update itself: for a new version, unzip the new zip over the same folder and click the reload icon
on the extension's card. The toolbar menu tells you when there is one.

Then open or reload [cor3.gg](https://cor3.gg). Nothing showing up? Click the puzzle-piece icon in your browser's
toolbar and allow COR3 Companion on cor3.gg.

See what's new in [CHANGELOG.md](CHANGELOG.md).

## Job tracker

A small panel you can drag anywhere, minimise or hide. For every job you've taken:

- **Time left**, and a green **READY** once you can hand it in.
- A **to-do list** with the IPs, files and logs to handle, with checkboxes and a **copy** button on every IP.
- **Your access** to each server: admin, access, no access, via 1 hack, no route, no HACK tool (when
  no hacking program is installed in your system), maintenance, or **? open map** until the tracker has seen your
  network map.
- **The route from Home** you can walk right now, e.g. Home → RM7-S4L2 → 10.0.0.7, with the servers you still
  have to hack in orange. It skips servers in maintenance and servers your HACK power can't beat.
- **Maintenance** times, and each server's defence against your HACK power (**DEF 50 · HACK 42 ✗**). Only
  programs whose HACK works on that type of server count.
- **Your DECRYPT power** next to every file you have to decrypt, from your installed DECRYPT programs
  (**DECRYPT 18.4/25 ✗**). The power a file needs shows once you've analysed it in the game.

In a server's terminal, the IPs, files and log lines your jobs need get an outline (red to delete, blue to
download) with the full name on hover, and their tab gets a dot. Files to download or decrypt match by name,
whatever their extension (the job's **log_6564.dat** is the server's **log_6564.bin**). IPs to add show next to
the tabs with a **copy** button. Do a step and the tracker ticks it off for you and shows **2/3 done**:

- **Delete** ticks once the row is gone from the list. A misclick or a failed delete doesn't count.
- **Add or upload** ticks once the new row shows up in the list.
- **Download** ticks when you click the download button on an outlined row, since a download doesn't change the
  list. If the game refuses the download, untick it by hand.
- **Download and decrypt** jobs get two steps: **Download** on the server, then **Decrypt** in your downloads.
  Once the file is downloaded, the server is no longer outlined: the **Downloads** folder on your desktop and the
  file inside it get the outline instead, until you decrypt it.

Ticks marked **✓ auto** were done by the tracker; you can still tick or untick any step yourself. The job turns
green with **READY** once the game says you can hand it in.

Open each market once and the tracker knows its job resets from then on, since every market resets on a fixed
cycle. The panel
lists them all, servers with a market get a **SOYUZ market** tag. On the network map, the corners around a server's icon turn
purple when it has a market and yellow when one of your active jobs needs it. The yellow goes away once that job is
ready to hand in or you've ticked every step it needs on that server. Hover the icon to see when that
market's jobs reset and which job needs the server.

On the market, every job card gets a green ✓ when you can do the job now or a red ✗ with the reason, such as a
server your HACK can't beat or a file to decrypt with no DECRYPT program installed.

*Tip:* open the network map and your Loadout once, so the tracker knows the routes and your program strengths.

### Notify on reset

An option of the job tracker, off until you want it: a browser notification the moment a market's jobs reset,
**SOYUZ market: new jobs. Next reset in 10h.** It works with the game in a background tab, and even with the game
closed, as long as your browser is running. Click the notification to jump back to the game.

It uses the job resets the tracker already knows, so open each market once. Switch on **Notify on reset** under
Job tracker from the extension's icon in the toolbar, and your browser asks once to allow notifications. After
that, the top bar's **Helpers** menu switches it on and off too. If your computer sleeps through a reset, the
notification comes when it wakes up. After a browser restart, open the game once to set the alerts again.

## Expeditions

<img src="store/screenshots/2-expeditions.png" alt="Expedition decision popup with exact risk and reward numbers" width="640">

The game's risk/rewards popup only shows arrows, and colours "risk up" green. The helper puts the real change in
place of the arrows, **Risk +15 · Rewards +50** (or HIGHER / LOWER / SAME), coloured the right way round. Under
the choice buttons, each choice gets one line of decision help: **★ Take it: no downside**,
**Trade-off: more loot, riskier (risk 20→35)** or **✕ Skip: riskier, no gain**, so you can compare them without
hovering.

You also see a mission's exact risk score, e.g. **MODERATE (52)**, and each mercenary's odds, e.g.
**Death 4% · Fail, survives 12%**.

## Loadout & market

<img src="store/screenshots/3-loadout.png" alt="Market GPU card showing the comparison with the current GPU, boot check and program power change" width="640">

Know whether something is worth it before you spend your credits:

- **Hardware:** how it compares to the part you have, whether your setup still boots, and what it does to each
  program's power.
- **Programs:** whether it fits next to your installed programs or in place of one, what it does to your best
  power per ability, and what you're short of if it doesn't fit.
- **★** marks the best upgrade among the cards on screen.

*Tip:* open your Loadout once before you shop. Power for a setup you don't have yet is an estimate (marked ≈).

## Minigame solvers

One switch (**Alt+H**) for the three minigames. Each solver only runs while its minigame is on screen.

### ICE WALL Break

<img src="store/screenshots/4-ice-wall.png" alt="ICE WALL Break board with possible spots outlined" width="640">

Yellow outlines show where the target pattern can still fit, with the most likely spots first. As glyphs get
revealed the options shrink, until one turns green with **MATCH**: that's the answer. If more than one spot
matches every glyph, they all turn green and any of them works.

### Protocol solver

In the cleaner-bot protocol minigame, one line at the bottom of the log tells you the best move to play next
(**NEXT v1.0 · PUT · Fiber · RSA**), with the fields you still have to change outlined, how many combinations are
still possible, and the **ANSWER** in green once only one is left. With 6 attempts it always wins.

### Daily ops

- **System Log Integrity:** every bad log line gets a red outline with the reason, e.g. `time: minute 61`, and in
  the fix step the right error buttons are outlined. You tick and press them yourself.
- **Signal Decode:** it reads the pulses, shows the code (**CODE 4821 · Binary**), outlines the right encoding and
  types the code in. You press Confirm yourself.

## Inventory

<img src="store/screenshots/5-inventory.png" alt="Inventory with sell prices, rarity borders and the stash value" width="640">

Every item gets its sell price in the corner (**12k cr**) and a border in its rarity colour. A line on top shows
your stash's total value and the slots used. Prices stay short (**1.1k cr**) so the game's stack count stays
visible; hover one for the exact price and a stack's whole value.

Items you can hand in for the personal drone (Expeditions > Personal drone assembling) get a small tag above the
price that counts them: with 4 Circuit components needed, they say **1/4**, **2/4**, **3/4**, **4/4** (green),
and any after that say **SELL** (grey). The same tags show on the loot when you open an expedition's container,
counting on from what's already in your stash: have 2 of 3 milk and the next one says **3/3**, the one after
**SPARE**. Hover a tag for
the drone stages and how many you need. The list of parts comes from the community guide, since the game doesn't
send it; every option of a stage counts, so you may need fewer if you pay credits or pick another option.

Built your drone already? Switch off **Drone parts** (under Inventory, in the toolbar menu or the top bar's Helpers
menu) and all the tags go, in the stash and on loot; prices and rarity borders stay. It's on by default and your
choice is remembered.

## Top bar

A thin strip at the top of the game that only shows what needs you: **Jobs 2 · 1 READY · next 42m**, a
**Decision 2m 10s** waiting on an expedition, **New jobs SOYUZ** when a market's jobs reset since you last
opened it, or **Expedition back** with loot waiting. With no jobs taken it shows the next reset
(**Jobs reset HOME 42m**); hover for every market's reset. Click a part to jump
there. **Helpers ▾** has all the switches. Click **◆ COR3** to shrink it to a single diamond.

Your jobs, an open decision and expeditions on their way back show as soon as the game opens, from what the
helpers saw last time, until the game sends fresh data.

## Lite mode

For slower computers, or a browser with hardware acceleration turned off, where every effect costs processor time.
Lite mode hides the moving background videos and the network map fog, makes the frosted-glass windows solid, and
stops decoration that animates forever (glitches, flicker, glows). Minigames, timers and progress bars are left
alone. Off until you switch it on; switching it off puts everything back.

When your browser is drawing the game without the graphics card, the top bar offers it once:
**Game slow? Lite mode**. Click it to switch on, or **×** to hide the offer.

## Player ID

A small copy button next to your FREEL ID on the profile card copies the whole ID, even the part the card
cuts off with "…". It's always there and needs no switch.

## Fair play and privacy

- It only reads what the game already sends to your browser, and it **never sends anything to the game**.
- It never clicks or plays for you. The one thing it fills in is the Signal Decode code box, which you confirm.
- No account, no tracking, no data collection. It only runs on cor3.gg. The one extra permission, notifications,
  is only asked for when you switch on Notify on reset. See the [privacy policy](PRIVACY.md).

## Questions

**Installed the unzipped Chrome copy earlier?** Add COR3 Companion from the
[Chrome Web Store](https://chromewebstore.google.com/detail/cor3-companion/klgheffipeaecholkjggmklgbmbnbfbi), then
remove the old copy in `chrome://extensions` and delete its folder, so you get updates automatically. Installed
the Firefox `.xpi` from GitHub? There's nothing to do: it moves to the Firefox Add-ons version by itself. Your settings stay either way.

**A helper shows ⚠?** The game changed the data that helper reads, so it may show wrong or no info until
COR3 Companion is updated. You'll see it on **Helpers ▾** in the top bar and in the toolbar menu. The other
helpers keep working. [Open an issue](https://github.com/nvanderwaal/cor3-companion/issues) if there isn't one yet.

**Found a bug or have an idea?** [Open an issue](https://github.com/nvanderwaal/cor3-companion/issues).

**Like it?** [Buy me a coffee ☕](https://buymeacoffee.com/nvanderwaal)

---

COR3 Companion is a fan-made tool. It is not affiliated with, endorsed by or connected to cor3.gg or its
developers. Every release's files are on the [releases page](https://github.com/nvanderwaal/cor3-companion/releases).
Building and releasing: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md). Open source under the [MIT License](LICENSE).
