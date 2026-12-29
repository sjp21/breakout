# Designs of game rounds

The design of a room called `ropes` is `designs/ropes.md`, with the same name as its folder in `js/rooms.SPOILERS/`, one word in small letters. The owner reads it, so it never says how a puzzle is solved. What gives something away goes into `designs/ropes.SPOILERS.md`.

It has these parts, in this form:

```markdown
# Ropes

## How it plays

What the player sees and does, in plain English, without solutions.

## New modules

- `js/rooms.SPOILERS/ropes/rules.js`: the one job it hides

## Shared files that may change

- `js/hands.js`: why, and why no existing part of it will do

## What enforces each rule

- The room can always still be won or restarted: test `ropes: never stuck` in `test/ropes.test.mjs`
- A rope is tied or loose, never both: type `Rope` in `js/rooms.SPOILERS/ropes/ropes.ts`

## What the independent review found

What a reviewer who took no part tried to break, and what changed because of it.
```

`None.` is allowed where a part has nothing. Every rule names a `type`, a `test` or a `check`. A rule that only a comment or an instruction would hold can't be written down here.

A design comes in a pull request of its own and reaches `main` only when the owner approves it. After that, the room may be built, in as many pull requests as it takes. They may change only the shared files listed, and `eslint.config.mjs` too if it is on the list. The room can be added to `rooms.js` once everything the page promises exists. A design that has to change goes the same way again.

`npm run designs -- origin/main HEAD` says whether a branch needs approval. `npm run scrap -- ropes` makes a throwaway copy to sketch in.
