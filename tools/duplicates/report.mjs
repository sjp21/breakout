// Puts the verdict on the pull request: a status that a merge needs, and a comment when there is something to fix.
import { ownerApproved } from '../github.mjs';
/** @import { GitHub } from '../github.mjs' */
/** @import { Verdict } from './verdict.mjs' */

export const CHECK = 'no-duplicates',
	MARK = '<!-- no-duplicates -->';
const LONGEST_STATUS = 140;

/** @typedef {{ id: number, body: string, user: { login: string } }} Comment */
/** @typedef {{ pull: number, page: string, run: string, owner: string }} Where */

/** @param {Verdict} verdict @param {string} head @param {Where} where */
export function comment({ summary, duplicates }, head, { pull, page }) {
	const link = (/** @type {{ file: string, first: number, last: number }} */ { file, first, last }) =>
		`[${file}:${first}](${page}/blob/${head}/${file}#L${first}-L${last})`;
	return [
		MARK,
		`**${summary}.**`,
		...duplicates.map((places) => `- ${places.map(link).join(' and ')}`),
		'',
		...(duplicates.length
			? ['Keep one and let the others use it. Line numbers are those after merging into main.', '']
			: []),
		`To review it again: [Run workflow](${page}/actions/workflows/duplicates.yml) with pull request ${pull}. If it is fine as it is, also enter the commit \`${head.slice(0, 10)}\` there. The owner then has to approve.`,
	].join('\n');
}

/** @param {GitHub} github @param {Where} where */
const latest = async (github, { pull }) =>
	/** @type {{ head: { sha: string } }} */ (await github.read(`/pulls/${pull}`)).head.sha;

/** The owner accepts one commit, so anything pushed since still has to pass. @param {GitHub} github @param {Where} where @param {string} commit */
export async function accept(github, where, commit) {
	if (!(await ownerApproved(github, where.run, where.owner)))
		throw Error(
			'The owner did not approve this. Check that the environment owner-accepts has them as required reviewer',
		);
	const head = await latest(github, where);
	if (!/^[0-9a-f]{7,}$/.test(commit) || !head.startsWith(commit))
		throw Error('That is not the latest commit of the pull request');
	await report(github, where, { head, state: 'success', summary: 'Accepted by the owner', duplicates: [] });
}

/** @param {GitHub} github @param {Where} where @param {(Verdict & { head: string }) | null} verdict @param {string} [head] */
export async function report(github, where, verdict, head) {
	const { state, summary, duplicates } = verdict ?? {
		state: 'error',
		summary: 'Not reviewed: the review stopped before it finished',
		duplicates: [],
	};
	const sha = verdict?.head || head || (await latest(github, where));
	await github.post(`/statuses/${sha}`, {
		context: CHECK,
		state,
		description: summary.slice(0, LONGEST_STATUS),
		target_url: `${where.page}/actions/runs/${where.run}`,
	});
	/** @type {Comment[]} */ const old = [];
	for (
		let page = 1, some;
		(some = /** @type {Comment[]} */ (await github.read(`/issues/${where.pull}/comments?per_page=100&page=${page}`))),
			some.length;
		page++
	)
		old.push(...some);
	for (const { id, user, body } of old)
		if (user.login === 'github-actions[bot]' && body.startsWith(MARK)) await github.remove(`/issues/comments/${id}`);
	if (state !== 'success')
		await github.post(`/issues/${where.pull}/comments`, { body: comment({ state, summary, duplicates }, sha, where) });
}
