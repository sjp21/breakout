// Run: node tools/duplicates/review.mjs <base> <head>     prints the verdict as one line of JSON
import { fileURLToPath } from 'node:url';
import { gitIn } from './change.mjs';
import { askClaude } from './claude.mjs';
import { review } from './verdict.mjs';

const repo = fileURLToPath(new URL('../..', import.meta.url)),
	[base, head] = process.argv.slice(2);
console.log(
	JSON.stringify({
		head: gitIn(repo)('rev-parse', `${head}^{commit}`).trim(),
		...(await review(repo, base, head, askClaude)),
	}),
);
