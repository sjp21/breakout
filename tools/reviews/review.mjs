// Run: node tools/reviews/review.mjs <base> <head>     prints the verdicts as one line of JSON
import { fileURLToPath } from 'node:url';
import { gitIn } from '../git.mjs';
import { askClaude } from './claude.mjs';
import { review } from './verdict.mjs';

const repo = fileURLToPath(new URL('../..', import.meta.url)),
	[base, head] = process.argv.slice(2);
console.log(
	JSON.stringify({
		head: gitIn(repo)('rev-parse', `${head}^{commit}`).trim(),
		verdicts: await review(repo, base, head, askClaude),
	}),
);
