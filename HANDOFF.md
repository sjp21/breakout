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
The aliens (working name: Menders) believe the universe is solid rock and that empty space is a wound. Sealing the traveler in is kindness. The ship's computer is a secondhand freight system, so its files used to read like cargo warnings (dropped after playtest 2 as too cryptic). The owner has since pitched a living-planet version of the lore, which is being worked on separately. Planned acts: cell, tunnels, hangar. Escaping opens the biggest wound in their world.

## Status
- Two chambers are playable from start to finish: the cell and the clot. The hangar is not built.
- `verify.mjs` passes for both: 25/25 random layouts solvable, several winning item combinations each.
- `tools/playthrough.js` plays every kind of result (26 in the cell, 27 in the clot) in the real page with no script errors.
- `tools/ui-check.js` passes: hints, history, files, saving, restart, phone width, info icons, undo, taking things back, and rules against picture on every vein.
- Looked at in screenshots: both chambers, the rigged thread, the torch, both clot endings, the cell ending, phone size. Other animations have run but nobody has looked at them.
- **Not tested:** frame rate on a real graphics card, sound, Safari and Firefox. The game lowers its own resolution if it runs slowly.
- The layout is shuffled each time: the holding root in the cell, vein roles in the clot.

## Playtest 2: all nine points are built, waiting for the owner to replay
1. **Water** lands on its target. The flask now turns around its mouth.
2. **Cell door:** a flat, uneven grey slab with an off-center iron bar, held by five stone roots. The owner approved mockups of this.
3. **Weak point:** the spirals and survey drawing are gone. The owner chose "pull to find it": all five roots look alike until something pulls on the door, then the one holding it goes straight, glows and sheds dust. It moves every game.
4. **Visible physics:** a cut root parts into two ends that grow back together, stay apart, or get pulled apart. The captions say which happened and why.
5. **Info icons** on every supply. The text is `INFO` in `js/rules.js`, and the ship's files show the same text.
6. **Ship's computer** text is plain now. The old cargo-warning voice is gone from the files.
7. **Test captions** name what is on the scrap or the loose piece of root. Tests now behave like the real thing (clay stays on when heated, for example).
8. **Undo** steps back one move at a time, with no limit, and gives used supplies back. With nothing selected, one click takes back an unlit lump, unhit clay, the dry sack or a tied thread.
9. **Moss and lumps:** no state bug. Rules, picture and caption agreed in 36 tries across restarts. The veins now show why they recover or don't. One inconsistency was fixed: heating a frozen vein did nothing, and now it thaws.

The new checks were tried against seven deliberately broken copies. Six were caught. The other still poured in the right place, so it wasn't really broken.

The owner doesn't want the game to say outright that the prison is healing or alive. The files and captions touched here avoid it, but the title and opening still say it. The new opening comes from the lore work.

After replaying it, the owner asked for three more changes, all done:
- **Room in view:** the caption and supplies share one slim strip, and the camera fits the whole room between it and the top buttons. "Nothing used up" is no longer shown, only what was used. `tools/ui-check.js` fails if a clickable spot is covered or off screen at three window sizes.
- **Helmet lamp:** less than half as bright, with a fainter beam.
- **No bubbles from the seams:** stone cracking now drops small dark grit.

Open question for the owner: does unlimited undo make it too easy?

## After that
The hangar (power up a ship, first sight of the sky), and maybe a daily puzzle.

## Tools
All need the local server (`python3 -m http.server 8123` in the repo root) and Playwright.
- `OUT=/tmp node tools/look.js rig 1100 720 cell 'thread>ring,thread>hook'` takes a screenshot after those moves. Add `mid1300` to stop 1.3 seconds into the last move.
- `node tools/playthrough.js every-cell` (or `every-clot`, `win-cell`, `win-clot`, `random-cell`, `random-clot`).
- Drawing is very slow without a graphics card, so the tools skip it except for the picture itself.
