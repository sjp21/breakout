# Handoff

## Goal
A side project for practice at building with AI agents: small scope, strong visuals, automatic checks. No long-term plan. **Do not reveal solutions to the owner**: they playtest it. The clot chamber is still unseen by them.

## Decisions the owner made
- Single-player. The two-player version was dropped after playtest 1.
- The ship's computer gathers intel and gives hints. All its files sit in a menu the player can open at any time.
- Click an item, then a spot, then watch an animation. No walking or looking around in the first version.
- The scene must show the current situation (thread, sack and so on). Text alone was too hard to picture.
- Short captions say what was tried, what it did and what was used up, with only subtle hints.
- The blowtorch stays unlimited. The puzzle was already tough; the owner is on the fence about making it harder.
- The hero is a space traveler, not a robot. Avoid well-known sci-fi tropes.
- Mix real, invented and tool items. Other planets are for later, not the prototype.

## Lore (proposed by Claude, not yet confirmed by the owner)
The aliens (working name: Menders) believe the universe is solid rock and that empty space is a wound. Sealing the traveler in is kindness. The ship's computer is a secondhand freight system, so its files read like cargo warnings. Planned acts: cell, tunnels, hangar. Escaping opens the biggest wound in their world.

## Status
- Two chambers are playable from start to finish: the cell and the clot. The hangar is not built.
- `verify.mjs` passes for both: 25/25 random layouts solvable, several winning item combinations each.
- `tools/playthrough.js` plays every kind of result (25 in the cell, 23 in the clot) in the real page with no script errors.
- `tools/ui-check.js` passes: hints, history, files, saving, restart, phone width.
- Looked at in screenshots: both chambers, the rigged thread, the torch, both clot endings, the cell ending, phone size. Other animations have run but nobody has looked at them.
- **Not tested:** frame rate on a real graphics card, sound, Safari and Firefox. The game lowers its own resolution if it runs slowly.
- The layout is shuffled each time: spirals and root in the cell, vein roles in the clot.

## Playtest 2: owner feedback to do next (nothing here is started)
Overall: "definitely really cool". The owner chose to improve these two chambers before building the hangar.
1. **Water misses its target.** The stream falls to the right of the object. Likely cause: `pour` in `js/stage.js` tips the flask around its middle, so the mouth swings about 0.33 to the right of the spot. Move the flask so the mouth ends up above the target.
2. **Redesign the cell door.** A pale dome with a ring in the middle looks like a pierced breast. Change the shape, color and ring together, so nothing reads as anatomy.
3. **The spirals are confusing.** Neither the differences between them nor the survey drawing is clear. Replace them with a clearer way to find the weak point.
4. **The cell solution isn't physically obvious.** The owner thought it came down to burning a spiral without sealant. Show what holds the door, why the pull matters, and why it gives way.
5. **Info icon on every material.** Clicking it shows that material's properties, so nobody has to match files to items.
6. **Rewrite the ship's computer text.** It is too cryptic. Say things plainly.
7. **Scrap captions must name what is on the scrap**, for example "Blowtorch on the red clay, on the scrap of clot". Applies to both chambers.
8. **Easy undo.** Anything placed must be quick to take back, such as a black lump on a vein.
9. **Moss and lumps seem to work on veins only sometimes.** The owner suspects a state bug. By the rules, only the supply vein stays frozen or drained; the other two recover, and the supply moves on every restart. Check for a real bug first (rules against picture, and after restart). Either way, the reason must be visible.

## After that
The hangar (power up a ship, first sight of the sky), and maybe a daily puzzle.

## Tools
All need the local server (`python3 -m http.server 8123` in the repo root) and Playwright.
- `OUT=/tmp node tools/look.js rig 1100 720 cell 'thread>ring,thread>hook'` takes a screenshot after those moves. Add `mid1300` to stop 1.3 seconds into the last move.
- `node tools/playthrough.js every-cell` (or `every-clot`, `win-cell`, `win-clot`, `random-cell`, `random-clot`).
- Drawing is very slow without a graphics card, so the tools skip it except for the picture itself.
