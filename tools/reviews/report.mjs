import { requireOwner, setStatus } from '../github.mjs';
import { QUESTIONS } from './questions.mjs';
/** @import { GitHub } from '../github.mjs' */
/** @import { Place } from './place.mjs' */
/** @import { Question } from './questions.mjs' */
/** @import { Verdict } from './verdict.mjs' */

/** @param {string} check */
export const markOf = (check) => `<!-- ${check} -->`;

/** @typedef {{ id: number, body: string, user: { login: string } }} Comment */
/** @typedef {{ pull: number, page: string, run: string, owner: string }} Where */

/** @type {Verdict} */
const BROKE_OFF = { state: 'error', summary: 'Not reviewed: the review stopped before it finished', findings: [] };

/** @param {Question} question @param {Verdict} verdict @param {string} head @param {Where} where */
function comment({ check, says }, { summary, findings }, head, { pull, page }) {
	const link = (/** @type {Place} */ { file, first, last }) =>
		`[${file}:${first}](${page}/blob/${head}/${file}#L${first}-L${last})`;
	return [
		markOf(check),
		`**${summary}.**`,
		...findings.map(({ places, instead }) => `- ${places.map(link).join(' and ')}${instead ? `: ${instead}.` : ''}`),
		'',
		...(findings.length ? [`${says.instead} Line numbers are those after merging into main.`, ''] : []),
		`To review it again: [Run workflow](${page}/actions/workflows/reviews.yml) with pull request ${pull}. If it is fine as it is, also enter the commit \`${head.slice(0, 10)}\` there. The owner then has to approve.`,
	].join('\n');
}

/** @param {GitHub} github @param {Where} where */
const latest = async (github, { pull }) =>
	/** @type {{ head: { sha: string } }} */ (await github.read(`/pulls/${pull}`)).head.sha;

/** The owner accepts one commit, so anything pushed since still has to pass. @param {GitHub} github @param {Where} where @param {string} commit */
export async function accept(github, where, commit) {
	await requireOwner(github, where.run, where.owner);
	const head = await latest(github, where);
	if (!/^[0-9a-f]{7,}$/.test(commit) || !head.startsWith(commit))
		throw Error('That is not the latest commit of the pull request');
	/** @type {Verdict} */ const accepted = { state: 'success', summary: 'Accepted by the owner', findings: [] };
	await report(github, where, { head, verdicts: Object.fromEntries(QUESTIONS.map(({ check }) => [check, accepted])) });
}

/** @param {GitHub} github @param {Where} where */
async function ownComments(github, { pull }) {
	/** @type {Comment[]} */ const all = [];
	for (let page = 1; ; page++) {
		const some = /** @type {Comment[]} */ (await github.read(`/issues/${pull}/comments?per_page=100&page=${page}`));
		if (!some.length) return all.filter(({ user }) => user.login === 'github-actions[bot]');
		all.push(...some);
	}
}

/** @param {GitHub} github @param {Where} where @param {{ head: string, verdicts: Record<string, Verdict> } | null} answer @param {string} [head] */
export async function report(github, where, answer, head) {
	const sha = answer?.head || head || (await latest(github, where)),
		runPage = `${where.page}/actions/runs/${where.run}`,
		verdictOn = (/** @type {string} */ check) => answer?.verdicts[check] ?? BROKE_OFF;
	for (const { check } of QUESTIONS) {
		const { state, summary } = verdictOn(check);
		await setStatus(github, sha, { check, state, summary, runPage });
	}
	const old = await ownComments(github, where);
	for (const question of QUESTIONS) {
		const { check } = question,
			verdict = verdictOn(check);
		for (const { id, body } of old) if (body.startsWith(markOf(check))) await github.remove(`/issues/comments/${id}`);
		if (verdict.state !== 'success')
			await github.post(`/issues/${where.pull}/comments`, { body: comment(question, verdict, sha, where) });
	}
}
