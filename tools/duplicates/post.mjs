import { accept, report } from './report.mjs';

const {
		GITHUB_TOKEN,
		GITHUB_REPOSITORY = '',
		GITHUB_SERVER_URL,
		GITHUB_API_URL,
		GITHUB_RUN_ID,
		PULL,
		HEAD,
		VERDICT,
		ACCEPT,
	} = process.env,
	page = `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}`;
const call = async (
	/** @type {string} */ method,
	/** @type {string} */ path,
	/** @type {object | undefined} */ body = undefined,
) => {
	const answer = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}${path}`, {
		method,
		headers: { authorization: `Bearer ${GITHUB_TOKEN}`, accept: 'application/vnd.github+json' },
		body: body && JSON.stringify(body),
	});
	if (!answer.ok) throw Error(`${method} ${path}: ${answer.status}`);
	return answer;
};
/** @type {import('./report.mjs').GitHub} */
const github = {
	read: async (path) => (await call('GET', path)).json(),
	post: async (path, body) => {
		await call('POST', path, body);
	},
	remove: async (path) => {
		await call('DELETE', path);
	},
};
const where = {
	pull: Number(PULL),
	page,
	runPage: `${page}/actions/runs/${GITHUB_RUN_ID}`,
	acceptPage: `${page}/actions/workflows/duplicates.yml`,
};
if (ACCEPT) await accept(github, where, ACCEPT);
else await report(github, where, VERDICT ? JSON.parse(VERDICT) : null, HEAD);
