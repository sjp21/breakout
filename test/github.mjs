/** @import { GitHub } from '../tools/github.mjs' */

/** @typedef {{ id: number, user: { login: string }, body: string }} Comment */

export const RUN = { run: '5', owner: 'owner' };
export const APPROVED = {
	state: 'approved',
	user: { login: RUN.owner },
	environments: [{ name: 'owner-accepts' }],
};
/** What GitHub may say about a run that the owner did not approve. */
export const NOT_APPROVED = [
	[],
	[{ ...APPROVED, state: 'rejected' }],
	[{ ...APPROVED, user: { login: 'someone' } }],
	[{ ...APPROVED, environments: [{ name: 'other' }] }],
];

/** A GitHub that only remembers. @param {{ latest?: string, comments?: Comment[], approvals?: object[] }} [holds] `latest` is the last commit of every pull request */
export function pretendGitHub({ latest = '', comments = [], approvals = [APPROVED] } = {}) {
	/** @type {Record<string, Record<string, string>>} */ const statuses = {};
	const kept = [...comments];
	/** @type {GitHub} */
	const github = {
		read: async (path) => {
			if (path === `/actions/runs/${RUN.run}/approvals`) return approvals;
			if (/^\/pulls\/\d+$/.test(path)) return { head: { sha: latest } };
			return kept.slice((Number(path.split('&page=')[1]) - 1) * 100).slice(0, 100);
		},
		post: async (path, body) => {
			if (path.startsWith('/statuses/')) (statuses[path.slice('/statuses/'.length)] ??= {})[body.context] = body.state;
			else kept.push({ id: 1000 + kept.length, user: { login: 'github-actions[bot]' }, body: body.body });
		},
		remove: async (path) => {
			kept.splice(
				kept.findIndex(({ id }) => path === `/issues/comments/${id}`),
				1,
			);
		},
	};
	return { github, statuses, comments: kept };
}
