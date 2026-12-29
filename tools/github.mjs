// The repository on GitHub, as a workflow sees it.

/** @typedef {{ read(path: string): Promise<unknown>, post(path: string, body: Record<string, string>): Promise<void>, remove(path: string): Promise<void> }} GitHub */
/** @typedef {{ state: string, user: { login: string }, environments: { name: string }[] }} Approval */

const LONGEST_STATUS = 140;
const { GITHUB_TOKEN, GITHUB_API_URL, GITHUB_REPOSITORY } = process.env;

/** @param {string} method @param {string} path @param {object} [body] */
async function call(method, path, body) {
	const answer = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}${path}`, {
		method,
		headers: { authorization: `Bearer ${GITHUB_TOKEN}`, accept: 'application/vnd.github+json' },
		body: body && JSON.stringify(body),
	});
	if (!answer.ok) throw Error(`${method} ${path}: ${answer.status}`);
	return answer;
}

/** @type {GitHub} */
export const github = {
	read: async (path) => (await call('GET', path)).json(),
	post: async (path, body) => void (await call('POST', path, body)),
	remove: async (path) => void (await call('DELETE', path)),
};

/** Stops unless the owner approved this run. GitHub lets a run through unasked if the environment is missing or has no reviewer, so waiting for it proves nothing. @param {GitHub} github @param {string} run @param {string} owner */
export async function requireOwner(github, run, owner) {
	const approvals = /** @type {Approval[]} */ (await github.read(`/actions/runs/${run}/approvals`));
	const approved = approvals.some(
		({ state, user, environments }) =>
			state === 'approved' && user.login === owner && environments.some(({ name }) => name === 'owner-accepts'),
	);
	if (!approved)
		throw Error(
			'The owner did not approve this. Check that the environment owner-accepts has them as required reviewer',
		);
}

/** @param {GitHub} github @param {string} commit @param {{ check: string, state: 'success' | 'pending' | 'failure' | 'error', summary: string, runPage: string }} status */
export const setStatus = (github, commit, { check, state, summary, runPage }) =>
	github.post(`/statuses/${commit}`, {
		context: check,
		state,
		description: summary.slice(0, LONGEST_STATUS),
		target_url: runPage,
	});
