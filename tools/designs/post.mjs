import { github } from '../github.mjs';
import { approve, report } from './report.mjs';

const {
		GITHUB_REPOSITORY,
		GITHUB_REPOSITORY_OWNER = '',
		GITHUB_SERVER_URL,
		GITHUB_RUN_ID = '',
		HEAD = '',
		VERDICT,
		ANSWERED,
	} = process.env,
	where = {
		run: GITHUB_RUN_ID,
		runPage: `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`,
		owner: GITHUB_REPOSITORY_OWNER,
	},
	judged = VERDICT ? JSON.parse(VERDICT) : null;
if (ANSWERED) await approve(github, where, judged);
else await report(github, where, judged, HEAD);
