import { gitIn, mergedTree } from '../duplicates/change.mjs';
import { changedInterfaces } from './interface.mjs';
import { readPage } from './page.mjs';

// `pending` waits for the owner. `failure` is for what the owner shouldn't have to look at yet.
/** @typedef {{ state: 'success' | 'pending' | 'failure' | 'error', summary: string, reasons: string[], pages: string[] }} Verdict */

export const SCRAP = 'SCRAP.md';
const GATES = /^(\.github\/|tools\/(designs|duplicates)\/|tools\/(github|scrap)\.mjs$|designs\/README\.md$)/,
	DESIGN = /^designs\/(?!README\.md$)/,
	PAGE = /^designs\/([a-z0-9-]+)\.md$/,
	SPOILERS = /^designs\/[a-z0-9-]+\.SPOILERS\.md$/,
	ROOMS = 'js/rooms.SPOILERS/',
	IN_ROOM = /^js\/rooms\.SPOILERS\/([^/]+)\//,
	LIST_OF_ROOMS = `${ROOMS}rooms.js`,
	GAME = /^(js|vendor)\/|^(game\.css|index\.html)$/;

/** @param {string} repo @param {string} version */
function at(repo, version) {
	const git = gitIn(repo),
		files = new Set(git('ls-tree', '-r', '--name-only', '-z', version).split('\0').filter(Boolean));
	const read = (/** @type {string} */ path) => (files.has(path) ? git('cat-file', 'blob', `${version}:${path}`) : '');
	const listed = read(LIST_OF_ROOMS);
	return {
		read,
		hasRoom: (/** @type {string} */ room) => [...files].some((file) => file.startsWith(`${ROOMS}${room}/`)),
		isPlayable: (/** @type {string} */ room) => listed.includes(`./${room}/room.js`),
		designs: [...files].flatMap((file) => PAGE.exec(file)?.[1] ?? []),
		page: (/** @type {string} */ room) => read(`designs/${room}.md`),
	};
}

const named = (/** @type {string[]} */ files) => files.map((file) => `\`${file}\``).join(', ');

/** @param {string} repo @param {string} base @param {string} head @returns {Verdict} */
export function judge(repo, base, head) {
	const git = gitIn(repo),
		tree = mergedTree(repo, base, head);
	if (!tree) return { state: 'error', summary: 'It conflicts with main', reasons: [], pages: [] };
	const changed = git('diff', '--name-only', '--no-renames', '-z', base, tree).split('\0').filter(Boolean),
		before = at(repo, base),
		after = at(repo, tree);
	/** @type {string[]} */ const wrong = [];
	/** @type {string[]} */ const ask = [];

	if (git('log', '--format=%H', '--full-history', `${base}..${head}`, '--', SCRAP) || after.read(SCRAP))
		wrong.push('It contains a sketch. Sketches are thrown away: start a new branch from main and write it again');

	const designs = changed.filter((file) => DESIGN.test(file)),
		pages = designs.flatMap((file) => PAGE.exec(file)?.[1] ?? []);
	if (designs.length) {
		if (designs.length < changed.length)
			wrong.push('A design comes in a pull request of its own, before any code: move the other files out');
		const odd = designs.filter((file) => !PAGE.test(file) && !SPOILERS.test(file));
		if (odd.length) wrong.push(`designs/ holds only name.md and name.SPOILERS.md, not ${named(odd)}`);
		for (const room of pages)
			if (after.page(room))
				wrong.push(...readPage(after.page(room)).problems.map((problem) => `designs/${room}.md: ${problem}`));
		ask.push(`A design: ${named(designs)}`);
	}

	const rooms = [...new Set(changed.flatMap((file) => IN_ROOM.exec(file)?.[1] ?? []))],
		withoutDesign = rooms.filter((room) => !before.hasRoom(room) && !before.page(room));
	for (const room of withoutDesign)
		wrong.push(`The room \`${room}\` has no approved design. \`designs/${room}.md\` has to be on main first`);

	const unfinished = before.designs.filter((room) => !before.isPlayable(room)),
		allowed = new Set(unfinished.flatMap((room) => [...readPage(before.page(room)).shared])),
		shared = changed.filter((file) => GAME.test(file) && !IN_ROOM.test(file) && file !== LIST_OF_ROOMS),
		unlisted = shared.filter((file) => !allowed.has(file)),
		building = rooms.filter((room) => unfinished.includes(room));
	if (building.length && unlisted.length)
		wrong.push(`The approved design doesn’t list these shared files: ${named(unlisted)}`);
	else if (unlisted.some((file) => file.startsWith('js/'))) {
		const outside = changedInterfaces(repo, base, tree),
			connections = unlisted.filter((file) => outside.has(file.replace(/\.[jt]s$/, '')));
		if (connections.length) ask.push(`It changes how shared modules connect: ${named(connections)}`);
	}

	for (const room of after.designs.filter(after.isPlayable))
		for (const { rule, kind, name, file } of readPage(after.page(room)).promises)
			if (!after.read(file).includes(name) && (!before.isPlayable(room) || before.read(file).includes(name)))
				wrong.push(
					`designs/${room}.md promises a ${kind} \`${name}\` in \`${file}\` for “${rule}”, and it isn’t there`,
				);

	const gates = changed.filter((file) => GATES.test(file));
	if (gates.length) ask.push(`It changes the gates themselves: ${named(gates)}`);

	const result = (
		/** @type {Verdict['state']} */ state,
		/** @type {string} */ summary,
		/** @type {string[]} */ reasons,
	) => ({
		state,
		summary,
		reasons,
		pages: pages.map((room) => after.page(room)).filter(Boolean),
	});
	if (wrong.length) return result('failure', wrong.length === 1 ? wrong[0] : `${wrong.length} things to fix`, wrong);
	if (ask.length) return result('pending', 'Waits for the owner to approve', ask);
	return result('success', 'Nothing here needs the owner’s approval', []);
}
