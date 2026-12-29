import { ownerApproved, setStatus } from '../github.mjs';
/** @import { GitHub } from '../github.mjs' */

export const CHECK = 'design-approved';

/** @typedef {{ head: string, state: 'success' | 'pending' | 'failure' | 'error', summary: string }} Judged */
/** @typedef {{ run: string, runPage: string, owner: string }} Where */

/** @param {GitHub} github @param {Where} where @param {Judged | null} judged @param {string} head */
export const report = (github, { runPage }, judged, head) =>
	setStatus(github, judged?.head ?? head, {
		check: CHECK,
		runPage,
		...(judged ?? { state: 'error', summary: 'Not checked: it stopped before it finished' }),
	});

/** @param {GitHub} github @param {Where} where @param {Judged} judged */
export async function approve(github, { run, runPage, owner }, { head, state }) {
	if (state !== 'pending') throw Error('There is nothing to approve');
	if (!(await ownerApproved(github, run, owner)))
		throw Error('The owner did not approve this. Check that owner-accepts has them as required reviewer');
	await setStatus(github, head, { check: CHECK, state: 'success', summary: 'Approved by the owner', runPage });
}
