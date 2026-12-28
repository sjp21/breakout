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
- Rules done. `verify.mjs` passes for both chambers: 25/25 random layouts solvable, several winning item combinations each.
- 3D stage, interface and sound are written, but **barely tested**. One page load of the cell worked without script errors. Nobody has reviewed a screenshot, and no animation has been checked.
- `kit.js` was edited after that load (removed a redundant `toNonIndexed()` call).
- The hangar is not built. The game is not published anywhere.

## Next steps
1. Take screenshots of the start screen, both chambers and each key state. Fix how they look.
2. Play both chambers through to the end in a browser and check every animation.
3. Check phone size, frame rate on a real graphics card, saving and the hint menu.
4. Give the owner a playable link and ask what feels off.

Example: `OUT=/tmp node tools/look.js rig 1100 720 cell 'thread>ring,thread>hook,sack>end,water>sack'` (needs the local server and Playwright). Software rendering is slow: one page load took about 20 seconds.
