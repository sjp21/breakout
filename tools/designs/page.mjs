import { posix } from 'node:path';

/** @typedef {'How it plays' | 'New modules' | 'Shared files that may change' | 'What enforces each rule' | 'What the independent review found'} Section */
/** @typedef {{ rule: string, kind: string, name: string, file: string }} Enforced */
/** @typedef {{ mayChange: string[], promises: Enforced[], problems: string[] }} Page */

/** @type {readonly Section[]} */
const SECTIONS = [
	'How it plays',
	'New modules',
	'Shared files that may change',
	'What enforces each rule',
	'What the independent review found',
];
const COMMENT = /<!/,
	TAG = /<[a-z/?]/i,
	INLINE_CODE = /(?<!\\)`[^`\n]*`/g,
	FILE = /^- `([^`]+)`: \S/,
	PROMISE = /^- (?<rule>.+): (?<kind>type|test|check) `(?<name>[^`]+)` in `(?<file>[^`]+)`$/;

/** @param {string} text @returns {Page} */
export function readPage(text) {
	/** @type {string[]} */ const problems = [];
	const [, ...parts] = `\n${text}`.split(/^## /m),
		bodies = new Map(
			parts.map((part) => {
				const [title, ...lines] = part.split('\n');
				return [title.trim(), lines.map((line) => line.trimEnd()).filter(Boolean)];
			}),
		);
	const titles = parts.map((part) => part.split('\n')[0].trim());
	if (titles.length !== bodies.size || titles.some((title) => !SECTIONS.some((section) => section === title)))
		problems.push(`It has other parts than these, each once: ${SECTIONS.join(', ')}`);
	if (COMMENT.test(text) || TAG.test(text.replaceAll(INLINE_CODE, '')))
		problems.push('HTML and comments can hide something from the owner');
	const linesOf = (/** @type {Section} */ section) => {
		const lines = bodies.get(section) ?? [];
		if (!lines.length) problems.push(`“${section}” is missing or empty`);
		return lines;
	};
	/** @param {Section} section @param {RegExp} form @param {string} example */
	const listOf = (section, form, example) =>
		linesOf(section).flatMap((line) => {
			const found = form.exec(line);
			if (!found && line !== 'None.') problems.push(`“${section}” has a line that isn’t like ${example}`);
			return found ? [found] : [];
		});
	linesOf('How it plays');
	const mayChange = [
		...listOf('New modules', FILE, '- `file`: its one job'),
		...listOf('Shared files that may change', FILE, '- `file`: why'),
	].map(([, file]) => file);
	const promises = listOf('What enforces each rule', PROMISE, '- the rule: type, test or check `name` in `file`').map(
		({ groups }) => /** @type {Enforced} */ ({ ...groups }),
	);
	if (!promises.length) problems.push('No rule says what enforces it');
	if (promises.some(({ kind, file }) => (kind === 'test') !== file.startsWith('test/') || file.startsWith('designs/')))
		problems.push('A test has to be in test/, a type or a check outside it, and nothing in designs/');
	linesOf('What the independent review found');
	if (mayChange.some((file) => file !== posix.normalize(file) || file.includes('*')))
		problems.push('Files have to be named one by one');
	return { mayChange, promises, problems };
}
