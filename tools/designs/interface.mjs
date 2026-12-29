import { execFileSync, spawnSync } from 'node:child_process';
import { globSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ours = (/** @type {string} */ path) => fileURLToPath(new URL(path, import.meta.url));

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
			globSync('js/**/*.d.ts', { cwd: out }).map((file) => [
				file.replace(/\.d\.ts$/, ''),
				readFileSync(join(out, file), 'utf8').replaceAll(/^\s*#private;\n/gm, ''),
			]),
		);
		if (!seen.size) throw Error('TypeScript described nothing');
		return seen;
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
}

/** The files in js/ whose outside changed: what they offer, or what they expect from others. @param {string} repo @param {string} base @param {string} tree */
export function changedInterfaces(repo, base, tree) {
	const [before, after] = [base, tree].map((version) => interfaces(repo, version));
	return new Set([...before.keys(), ...after.keys()].filter((file) => before.get(file) !== after.get(file)));
}
