# Healing prison breakout (working title)

A single-player 3D escape puzzle in the browser. A space traveler is sealed inside an alien prison whose walls heal. Pick an item, click where to use it, and watch what happens.

Run it (it needs a local server because it uses JavaScript modules):

    python3 -m http.server 8123

Then open http://127.0.0.1:8123. The game has no build step. The checks need Node 22 and `npm ci`:

| Command | What it checks | Time |
|---|---|---|
| `npm run types`, `npm run lint` | Types and code rules. Comments can't switch them off. | 5 s |
| `npm test` | The rules: every move in every situation, and every caption and hint | 10 s |
| `npm run test:page` | The real page: picture against rules, buttons, saving, layout, look, drawing cost | 90 s |
| `npm run mutate` | Breaks the rules in about 540 ways. At least 95% must be noticed. | 1 min |
| `npm run compare -- origin/main` | Plays this version and another side by side: rules, words, picture, photos, speed | 90 s |

All but the last run on every pull request. There, Claude also reads the change against the whole code and blocks it if it does a job the code already does (`tools/duplicates/`). After changing a caption or hint on purpose, run `npm run words` and review the diff.

| File | What it does |
|---|---|
| `js/rules.js` | The whole game as pure logic, with no graphics. **Contains solutions.** |
| `js/stage.js` | The 3D scene, and an animation for every result |
| `js/kit.js` | Shared models, materials, noise and particles |
| `js/main.js` | Menus, item tray, captions, ship's computer, saving |
| `js/sound.js` | Synthesized sound effects |
| `js/types.ts` | The types of a situation, a move and its result. The browser never loads it. |
| `test/` | Tests of the rules. `*.SPOILERS.*` files **contain solutions.** |
| `test/page/` | Tests of the real page, with its clock and dice under control |
| `tools/look.mjs` | Takes a picture after some moves, or in the middle of one |
| `playtest-1/` | The two-player paper test, its referee rules and its log. **Contains solutions.** |
| `vendor/` | Three.js 0.170.0 (MIT) |

Read `HANDOFF.md` before continuing the work.
