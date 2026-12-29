import { mergedTree } from '../git.mjs';
import { NotReviewed, asText, readChange } from './change.mjs';
import { QUESTIONS } from './questions.mjs';
/** @import { Change } from './change.mjs' */
/** @import { Place } from './place.mjs' */
/** @import { Finding, Question } from './questions.mjs' */

/** `error` means nobody judged the change. GitHub blocks a merge on it just like on a failure. @typedef {{ state: 'success' | 'failure' | 'error', summary: string, findings: Finding[] }} Verdict */
/** @typedef {(question: Question, code: string) => Promise<never[]>} Ask */

/** @param {Verdict['state']} state @param {string} summary @param {Finding[]} [findings] @returns {Verdict} */
const verdict = (state, summary, findings = []) => ({ state, summary, findings });

/** @param {unknown} error */
const notReviewed = (error) =>
	verdict('error', `Not reviewed: ${error instanceof NotReviewed ? error.message : 'something broke'}`);

/** @param {Question} question @param {Change} change @param {Ask} ask */
export async function findingsIn(question, change, ask) {
	const { files } = change,
		found = (await ask(question, asText(change))).map(question.publishable);
	for (const { file, first, last } of found.flatMap(({ places }) => places))
		if (!(first >= 1 && first <= last && last <= (files.get(file)?.lines.length ?? 0)))
			throw new NotReviewed('Claude pointed at lines that do not exist');
	const isNew = (/** @type {Place} */ { file, first, last }) =>
		[...(files.get(file)?.added ?? [])].some((line) => line >= first && line <= last);
	return found.filter(({ places }) => places.some(isNew));
}

/** @param {Question} question @param {Change} change @param {Ask} ask */
async function judge(question, change, ask) {
	const { concerns, says } = question,
		isAsked = concerns(change),
		findings = isAsked ? await findingsIn(question, change, ask) : [];
	if (findings.length) return verdict('failure', says.found(findings.length), findings);
	const summary = isAsked ? says.nothing : says.notAsked;
	return change.changesReviewer
		? verdict('failure', `${summary}, but it changes this reviewer, so the owner has to accept it`)
		: verdict('success', summary);
}

/** @param {string} repo @param {string} base @param {string} head @param {Ask} ask @returns {Promise<Record<string, Verdict>>} by the name of the check */
export async function review(repo, base, head, ask) {
	const change = (async () => {
		const tree = mergedTree(repo, base, head);
		if (!tree) throw new NotReviewed('it conflicts with main');
		return readChange(repo, base, tree);
	})();
	return Object.fromEntries(
		await Promise.all(
			QUESTIONS.map(async (question) => [
				question.check,
				await change.then((change) => judge(question, change, ask)).catch(notReviewed),
			]),
		),
	);
}
