# Working on this game

The checks in `README.md` say what must hold, so this file holds only what no check can judge.

- **Never tell the owner how a puzzle is solved**, in chat, pull requests, commit messages, test names or logs. They playtest the game. Anything that contains solutions has `SPOILERS` in its file name.
- A change that should not alter the game must show `same` on every line of `npm run compare -- origin/main`.
- A bug gets a test that fails before the fix. Test what the player sees, not how the code does it.
- Say things through a type, a check or a better name before a comment.
