# Healing prison breakout (working title)

A single-player 3D escape puzzle in the browser. A space traveler is sealed inside an alien prison whose walls heal. Pick an item, click where to use it, and watch what happens.

Run it (it needs a local server because it uses JavaScript modules):

    python3 -m http.server 8123

Then open http://127.0.0.1:8123. The game has no build step. The checks need Node 22 and `npm ci`:

| Command | What it checks | Time |
|---|---|---|
| `npm run types`, `npm run lint` | Types, code rules, which part of the game may use which other part, and that a comment is of a kind that may stay. Comments can't switch them off. | 10 s |
| `npm run copies` | Copied code, also when every name in the copy was changed | 2 s |
| `npm run format:check` | One layout for all code. `npm run format` applies it. | 3 s |
| `npm test` | The rules: every move in every situation, and every caption and hint | 10 s |
| `npm run test:page` | The real page: picture against rules, buttons, sound, saving, layout, look, drawing cost | 90 s |
| `npm run mutate` | Breaks the rules in about 540 ways. At least 95% must be noticed. | 1 min |
| `npm run compare -- origin/main` | Plays this version and another side by side: rules, words, picture, photos, speed | 90 s |

All but the last run on every pull request. There, Claude also reads the change against the whole code and says which code does a job the code already does, and which comments have to go (`tools/reviews/`). A new room, a design, a change to how shared modules connect and a change to these checks also wait for the owner's approval (`tools/designs/`). After changing a caption or hint on purpose, run `npm run words` and review the diff.

| File | What it does |
|---|---|
| `js/room.ts` | What every room provides: its rules, words, setting, item models and scene. Start here. The browser never loads the `.ts` files. |
| `js/rooms.SPOILERS/` | One folder per room, and `rooms.js`, which lists them. **Contains solutions.** |
| `js/turn.js`, `js/solver.js`, `js/game.js` | Refereeing a move, finding a way out, and one game with its log, undo and hints. No graphics. |
| `js/stage.js` | The only way from the page to the 3D scene. It uses `hands`, `traveler`, `cave`, `light`, `air`, `layout`, `motion`, `props`, `rock` and `shape`. |
| `js/main.js`, `js/table.js`, `js/computer.js`, `js/save.js` | Menus, item tray and spots, ship's computer, saving |
| `js/sound.js` | Synthesized sound effects |
| `eslint.config.mjs` | The borders between these parts. A new shared file has to be added there. |
| `test/` | Tests of the rules. `*.SPOILERS.*` files **contain solutions.** |
| `test/page/` | Tests of the real page, with its clock and dice under control |
| `tools/look.mjs` | Takes a picture after some moves, or in the middle of one |
| `playtest-1/` | The two-player paper test, its referee rules and its log. **Contains solutions.** |
| `vendor/` | Three.js 0.170.0 (MIT) |

A new room starts with a design that the owner approves: `designs/README.md` says how. `npm run scrap -- <name>` makes a throwaway copy to sketch in, which can never be merged.

To add the room after that, make its folder next to the others, give its `room.js` the shape in `js/room.ts`, and add it to `rooms.js`.

Read `HANDOFF.md` before continuing the work.
