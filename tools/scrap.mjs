// A throwaway copy of the game to sketch in. Its first commit marks it, and GitHub never lets that commit into the game.
// Run: npm run scrap -- <name>
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SCRAP } from './designs/judge.mjs';

const [name = ''] = process.argv.slice(2);
if (!/^[a-z0-9-]+$/.test(name)) throw Error('Give the sketch a name, like: npm run scrap -- ropes');
const folder = resolve('..', `scrap-${name}`);
const git = (/** @type {string[]} */ ...args) => execFileSync('git', args, { stdio: 'inherit' });
git('worktree', 'add', '-b', `scrap/${name}`, folder);
writeFileSync(join(folder, SCRAP), 'A sketch. It gets thrown away, and what works is written again.\n');
git('-C', folder, 'add', SCRAP);
git('-C', folder, 'commit', '-q', '-m', 'Start a sketch');
console.log(
	`Sketch in ${folder}. To throw it away: git worktree remove --force ${folder} && git branch -D scrap/${name}`,
);
