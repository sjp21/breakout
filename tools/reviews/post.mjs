import { github } from '../github.mjs';
import { accept, report } from './report.mjs';

const {
		GITHUB_REPOSITORY,
		GITHUB_REPOSITORY_OWNER = '',
		GITHUB_SERVER_URL,
		GITHUB_RUN_ID = '',
		PULL,
		HEAD,
		VERDICTS,
		ACCEPT,
	} = process.env,
	where = {
		pull: Number(PULL),
		page: `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}`,
		run: GITHUB_RUN_ID,
		owner: GITHUB_REPOSITORY_OWNER,
	};
if (ACCEPT) await accept(github, where, ACCEPT);
else await report(github, where, VERDICTS ? JSON.parse(VERDICTS) : null, HEAD);
