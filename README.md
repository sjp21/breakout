# Healing prison breakout (working title)

A single-player 3D escape puzzle in the browser. A space traveler is sealed inside an alien prison whose walls heal. Pick an item, click where to use it, and watch what happens.

Run it (it needs a local server because it uses JavaScript modules):

    python3 -m http.server 8123

Then open http://127.0.0.1:8123. Check the rules with `node verify.mjs cell` and `node verify.mjs clot`.

| File | What it does |
|---|---|
| `js/rules.js` | The whole game as pure logic, with no graphics. **Contains solutions.** |
| `js/stage.js` | The 3D scene, and an animation for every result |
| `js/kit.js` | Shared models, materials, noise and particles |
| `js/main.js` | Menus, item tray, captions, ship's computer, saving |
| `js/sound.js` | Synthesized sound effects |
| `verify.mjs` | Plays every possible move in 25 random layouts per chamber |
| `tools/look.js` | Plays scripted moves with Playwright and takes a screenshot |
| `tools/playthrough.js` | Plays the real page at high speed and reports errors |
| `tools/ui-check.js` | Checks hints, history, saving, restart, info icons, undo and the veins |
| `playtest-1/` | The two-player paper test, its referee rules and its log. **Contains solutions.** |
| `vendor/` | Three.js 0.170.0 (MIT) |

Read `HANDOFF.md` before continuing the work.
