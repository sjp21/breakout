import { mergedTree } from '../git.mjs';
import { NotReviewed, addsCode, asText, readChange } from './change.mjs';
/** @import { Change } from './change.mjs' */
/** @import { Duplicate, Place } from './claude.mjs' */

// `error` means nobody judged the change. GitHub blocks a merge on it just like on a failure.
/** @typedef {{ state: 'success' | 'failure' | 'error', summary: string, duplicates: Place[][] }} Verdict */
/** @typedef {(code: string) => Promise<Duplicate[]>} Ask */

/** @param {Verdict['state']} state @param {string} summary @param {Verdict['duplicates']} [duplicates] @returns {Verdict} */
const verdict = (state, summary, duplicates = []) => ({ state, summary, duplicates });

/** @param {Change} change @param {Ask} ask */
export async function findDuplicates(change, ask) {
	const { files } = change,
		found = (await ask(asText(change))).map((d) => d.places);
	for (const { file, first, last } of found.flat())
		if (!(first >= 1 && first <= last && last <= (files.get(file)?.lines.length ?? 0)))
			throw new NotReviewed('Claude pointed at lines that do not exist');
	const isNew = (/** @type {Place} */ { file, first, last }) =>
		[...(files.get(file)?.added ?? [])].some((line) => line >= first && line <= last);
	return found.filter((places) => places.some(isNew));
}

/** @param {string} repo @param {string} base @param {string} head @param {Ask} ask @returns {Promise<Verdict>} */
export async function review(repo, base, head, ask) {
	try {
		const tree = mergedTree(repo, base, head);
		if (!tree) throw new NotReviewed('it conflicts with main');
		const change = readChange(repo, base, tree),
			duplicates = addsCode(change) ? await findDuplicates(change, ask) : [];
		if (duplicates.length)
			return verdict(
				'failure',
				`${duplicates.length} ${duplicates.length === 1 ? 'place does' : 'places do'} a job the code already does`,
				duplicates,
			);
		if (change.changesReviewer)
			return verdict('failure', 'No duplicates, but it changes this reviewer, so the owner has to accept it');
		return verdict(
			'success',
			addsCode(change) ? 'Nothing here does a job the code already does' : 'No added code to review',
		);
	} catch (error) {
		return verdict('error', `Not reviewed: ${error instanceof NotReviewed ? error.message : 'something broke'}`);
	}
}
