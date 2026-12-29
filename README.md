# Healing prison breakout (working title)

A single-player 3D escape puzzle in the browser. A space traveler is sealed inside an alien prison whose walls heal. Pick an item, click where to use it, and watch what happens.

Run it (it needs a local server because it uses JavaScript modules):

    python3 -m http.server 8123

Then open http://127.0.0.1:8123. The game has no build step. The checks need Node 22 and `npm ci`:

| Command | What it checks | Time |
|---|---|---|
| `npm run types`, `npm run lint` | Types, code rules, and which part of the game may use which other part. Comments can't switch them off. | 10 s |
| `npm run copies` | Copied code, also when every name in the copy was changed | 2 s |
| `npm run format:check` | One layout for all code. `npm run format` applies it. | 3 s |
| `npm test` | The rules: every move in every situation, and every caption and hint | 40 s |
| `npm run test:page` | The real page: picture against rules, buttons, sound, saving, layout, look, drawing cost | 90 s |
| `npm run mutate` | Breaks the rules and the game log in over 500 ways. At least 95% must be noticed in each file, so a room without tests fails. GitHub runs it in three parts at once. | 2 min |
| `npm run compare -- origin/main` | Plays this version and another side by side: rules, words, picture, photos, speed | 90 s |

`test:page`, `mutate` and `compare` use the whole computer, so they wait for each other, also across copies of this folder. One that waits says for which run.

All but the last run on every pull request. There, Claude also reads the change against the whole code and blocks it if it does a job the code already does (`tools/duplicates/`). A new room, a design, a change to what a shared module offers, to `index.html` or to `vendor/`, and a change to how these checks are set up also wait for the owner's approval (`tools/designs/`). Changes to the game's own tests and to `compare` don't. After changing a caption or hint on purpose, run `npm run words` and review the diff.

| File | What it does |
|---|---|
| `js/room.ts` | What every room provides: its rules, words, setting, item models and scene. Start here. The browser never loads the `.ts` files. |
| `js/rooms.SPOILERS/` | One folder per room, and `rooms.js`, which lists them. **Contains solutions.** |
| `js/turn.js`, `js/solver.js`, `js/game.js` | Refereeing a move, finding a way out, and one game with its log, undo and hints. No graphics. |
| `js/stage.js` | The only way from the page to the 3D scene. It uses `hands`, `traveler`, `cave`, `light`, `air`, `layout`, `motion`, `props`, `rock`, `shape` and `places` (where the floor and the bench are). |
| `js/main.js`, `js/table.js`, `js/computer.js`, `js/save.js` | Menus, item tray and spots, ship's computer, saving |
| `js/page.js`, `js/globals.ts` | Finding and making parts of the page, and the types of what the page keeps in `window` |
| `js/sound.js` | Synthesized sound effects |
| `js/lists.js` | Typed helpers for lists. They know nothing about the game, so rules, graphics and page can all use them. |
| `eslint.config.mjs` | The borders between these parts. A new shared file has to be added there. |
| `test/` | Tests of the rules. `*.SPOILERS.*` files **contain solutions.** |
| `test/page/` | Tests of the real page, with its clock and dice under control |
| `tools/look.mjs` | Takes a picture after some moves, or in the middle of one |
| `playtest-1/` | The two-player paper test, its referee rules and its log. **Contains solutions.** |
| `vendor/` | Three.js 0.170.0 (MIT) |

A new room starts with a design that the owner approves: `designs/README.md` says how. `npm run scrap -- <name>` makes a throwaway copy to sketch in. A branch made from that copy can't be merged.

To add the room after that:

1. Make its folder next to the others. Its rules go in `rules.js`, its words in `words.js`, and `room.js` puts everything together in the shape of `js/room.ts`.
2. Add it to `rooms.js`: its import, its types and its place in the order of play.
3. `npm run types` now names the lists in `test/` and `tools/` that miss the room. After that, `rooms`, `interface` and `speed` in `test/page/`, `look.mjs` and `compare` cover it by themselves. `meaning` and `moments` check what one room must make visible, so add what is special about yours.
4. The promises every room makes (`inEveryRoom` in `test/play.mjs`) are now tested for yours too. Add what is special about it to `promises` and `solver`. `npm run mutate` fails until the tests notice when its rules break.

Read `HANDOFF.md` before continuing the work.
