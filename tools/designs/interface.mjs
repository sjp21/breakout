import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ours = (/** @type {string} */ path) => fileURLToPath(new URL(path, import.meta.url));

const kindOf = (/** @type {string} */ literal) =>
	literal.startsWith('"') ? 'string' : /^(true|false)$/.test(literal) ? 'boolean' : 'number';

/** What a declaration file tells others, whatever its order and the value of its constants. @param {string} declarations */
const outsideOf = (declarations) =>
	declarations
		.replaceAll(/^\s*#private;\n/gm, '')
		.replaceAll(
			/^(export declare const \w+) = ("(?:[^"\\]|\\.)*"|-?[\w.]+);$/gm,
			(_, name, value) => `${name}: ${kindOf(value)};`,
		)
		.split(/^(?=\w)/m)
		.sort()
		.join('');

/** What other files can see of each file in js/, as TypeScript describes it. TypeScript reads the code and never runs it. @param {string} repo @param {string} tree */
function interfaces(repo, tree) {
	const folder = mkdtempSync(join(tmpdir(), 'interface-')),
		out = join(folder, 'out');
	try {
		const code = execFileSync('git', ['-C', repo, 'archive', tree, 'js'], { maxBuffer: 1 << 28 });
		execFileSync('tar', ['-x', '-C', folder], { input: code });
		symlinkSync(ours('../../node_modules'), join(folder, 'node_modules'));
		writeFileSync(
			join(folder, 'tsconfig.json'),
			JSON.stringify({
				extends: ours('../../tsconfig.json'),
				compilerOptions: {
					noEmit: false,
					declaration: true,
					emitDeclarationOnly: true,
					removeComments: true,
					rootDir: '.',
					outDir: 'out',
				},
				include: ['js'],
			}),
		);
		spawnSync(ours('../../node_modules/.bin/tsc'), { cwd: folder });
		const seen = new Map(
			globSync('js/**/*.d.ts', { cwd: out }).map((file) => {
				const source = file.replace(/\.d\.ts$/, '');
				return [
					existsSync(join(folder, `${source}.ts`)) ? `${source}.ts` : `${source}.js`,
					outsideOf(readFileSync(join(out, file), 'utf8')),
				];
			}),
		);
		if (!seen.size) throw Error('TypeScript described nothing');
		return seen;
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
}

/** Finds the files whose outside changed: what they offer, or what they expect from others. A file TypeScript can't describe counts as changed. @param {string} repo @param {string} base @param {string} tree */
export function changedInterface(repo, base, tree) {
	const [before, after] = [base, tree].map((version) => interfaces(repo, version));
	return (/** @type {string} */ file) => !after.has(file) || before.get(file) !== after.get(file);
}
