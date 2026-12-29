import { changedFiles, filesIn, gitIn, mergedTree } from '../git.mjs';
import { changedInterface } from './interface.mjs';
import { readPage } from './page.mjs';

/** @import { Enforced } from './page.mjs' */

// `pending` waits for the owner. `failure` is for what the owner shouldn't have to look at yet.
/** @typedef {{ state: 'success' | 'pending' | 'failure' | 'error', summary: string, reasons: string[], pages: string[] }} Verdict */

export const SCRAP = 'SCRAP.md';
const GATES =
		/^(\.github\/|tools\/(designs|duplicates)\/|tools\/(git|github|scrap|copies|mutate)\.mjs$|test\/(checks|designs|designs-rooms|duplicates)\.test\.mjs$|designs\/README\.md$|(eslint\.config\.mjs|tsconfig\.json|package\.json|package-lock\.json|npm-shrinkwrap\.json|\.[^/]+)$)/,
	DESIGN = /^designs\/(?!README\.md$)/,
	PAGE = /^designs\/([a-z][a-z0-9]*)\.md$/,
	SPOILERS = /^designs\/[a-z][a-z0-9]*\.SPOILERS\.md$/,
	ROOMS = 'js/rooms.SPOILERS/',
	IN_ROOM = /^js\/rooms\.SPOILERS\/([^/]+)\//,
	LIST_OF_ROOMS = `${ROOMS}rooms.js`,
	GAME = /^(js|vendor)\/|^(game\.css|index\.html)$/,
	STYLE = 'game.css';

/** The list of rooms as it would be without some of them, whatever its layout. @param {string} list @param {string[]} rooms */
const listWithout = (list, rooms) =>
	rooms
		.reduce(
			(rest, room) =>
				rest
					.replaceAll(new RegExp(`^import \\{ ${room} \\} from '\\./${room}/room\\.js';$`, 'gm'), '')
					.replaceAll(new RegExp(`^/\\*\\* @import \\{ \\w+ \\} from '\\./${room}/[\\w-]+\\.ts' \\*/$`, 'gm'), '')
					.replaceAll(new RegExp(`(?<=[{,]\\s*)${room}(: [A-Z]\\w*)?\\s*(?=[,}])`, 'g'), ''),
			list,
		)
		.replaceAll(/[\s,]/g, '');

/** @param {string} repo @param {string} version */
function at(repo, version) {
	const git = gitIn(repo),
		files = new Set(filesIn(repo, version));
	const read = (/** @type {string} */ path) => (files.has(path) ? git('cat-file', 'blob', `${version}:${path}`) : '');
	const listed = read(LIST_OF_ROOMS);
	return {
		read,
		listed,
		has: (/** @type {string} */ file) => files.has(file),
		hasRoom: (/** @type {string} */ room) => [...files].some((file) => file.startsWith(`${ROOMS}${room}/`)),
		isPlayable: (/** @type {string} */ room) => listed.includes(`./${room}/room.js`),
		designs: [...files].flatMap((file) => PAGE.exec(file)?.[1] ?? []),
		page: (/** @type {string} */ room) => read(`designs/${room}.md`),
	};
}

/** @param {Enforced} promise @param {{ read(file: string): string }} version */
const isKept = ({ kind, name, file }, { read }) => {
	const text = read(file);
	if (kind === 'test') return ['"', "'", '`'].some((quote) => text.includes(`test(${quote}${name}${quote}`));
	if (kind === 'type') return ['type ', 'interface ', 'class ', '} '].some((word) => text.includes(`${word}${name} `));
	return text.includes(name);
};

const named = (/** @type {string[]} */ files) => files.map((file) => `\`${file}\``).join(', ');

/** @param {string} repo @param {string} base @param {string} head @returns {Verdict} */
export function judge(repo, base, head) {
	const git = gitIn(repo),
		tree = mergedTree(repo, base, head);
	if (!tree) return { state: 'error', summary: 'It conflicts with main', reasons: [], pages: [] };
	const changed = changedFiles(repo, base, tree),
		before = at(repo, base),
		after = at(repo, tree);
	/** @type {string[]} */ const wrong = [];
	/** @type {string[]} */ const ask = [];

	if (git('log', '--format=%H', '--full-history', `${base}..${head}`, '--', SCRAP))
		wrong.push('It contains a sketch. Sketches are thrown away: start a new branch from main and write it again');

	const designs = changed.filter((file) => DESIGN.test(file)),
		pages = designs.flatMap((file) => PAGE.exec(file)?.[1] ?? []);
	if (designs.length) {
		if (designs.length < changed.length)
			wrong.push('A design comes in a pull request of its own, before any code: move the other files out');
		const odd = designs.filter((file) => !PAGE.test(file) && !SPOILERS.test(file));
		if (odd.length)
			wrong.push(`designs/ holds only name.md and name.SPOILERS.md, with a name of one word, not ${named(odd)}`);
		for (const room of pages)
			if (after.page(room))
				wrong.push(...readPage(after.page(room)).problems.map((problem) => `designs/${room}.md: ${problem}`));
		ask.push(`A design: ${named(designs)}`);
	}

	const rooms = [...new Set(changed.flatMap((file) => IN_ROOM.exec(file)?.[1] ?? []))],
		withoutDesign = rooms.filter((room) => !before.hasRoom(room) && !before.designs.includes(room));
	for (const room of withoutDesign)
		wrong.push(`The room \`${room}\` has no approved design. \`designs/${room}.md\` has to be on main first`);

	const unfinished = before.designs.filter((room) => !before.isPlayable(room)),
		building = rooms.filter((room) => unfinished.includes(room)),
		allowed = new Set(
			(building.length ? building : unfinished).flatMap((room) => readPage(before.page(room)).mayChange),
		),
		shared = changed.filter((file) => GAME.test(file) && !IN_ROOM.test(file) && file !== LIST_OF_ROOMS),
		unlisted = shared.filter((file) => !allowed.has(file));
	if (building.length && unlisted.length)
		wrong.push(`The approved design doesn’t list these shared files: ${named(unlisted)}`);
	else if (unlisted.length) {
		const isNewOrGone = (/** @type {string} */ file) => before.has(file) !== after.has(file),
			changedOutside = changedInterface(repo, base, tree),
			connections = unlisted.filter((file) => isNewOrGone(file) || (file !== STYLE && changedOutside(file)));
		if (connections.length) ask.push(`It changes how shared modules connect: ${named(connections)}`);
	}

	const opened = unfinished.filter(after.isPlayable);
	if (listWithout(after.listed, opened) !== listWithout(before.listed, opened))
		ask.push(`It changes the list of rooms: ${named([LIST_OF_ROOMS])}`);

	for (const room of after.designs.filter(after.isPlayable))
		for (const promise of readPage(after.page(room)).promises)
			if (!isKept(promise, after) && (opened.includes(room) || rooms.includes(room) || isKept(promise, before)))
				wrong.push(
					`designs/${room}.md promises a ${promise.kind} \`${promise.name}\` in \`${promise.file}\` for “${promise.rule}”, and it isn’t there`,
				);

	const gates = changed.filter((file) => GATES.test(file) && !allowed.has(file));
	if (gates.length) ask.push(`It changes the checks themselves: ${named(gates)}`);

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
