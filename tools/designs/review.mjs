// Run: node tools/designs/review.mjs <base> <head>     says why, and prints the verdict as one line of JSON
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gitIn } from '../duplicates/change.mjs';
import { judge } from './judge.mjs';

const repo = fileURLToPath(new URL('../..', import.meta.url)),
	[base, head] = process.argv.slice(2),
	{ state, summary, reasons, pages } = judge(repo, base, head),
	{ NOTES, PULL_PAGE } = process.env;
const why = [`## ${summary}`, ...reasons.map((reason) => `- ${reason}`)].join('\n');
console.error(why);
if (NOTES)
	appendFileSync(NOTES, [why, PULL_PAGE && `[The pull request](${PULL_PAGE})`, ...pages].filter(Boolean).join('\n\n'));
console.log(JSON.stringify({ head: gitIn(repo)('rev-parse', `${head}^{commit}`).trim(), state, summary }));
