// Takes a picture of the game after some moves, without needing a server.
import { open } from '../test/page/page.mjs';
import { after, games, layouts } from '../test/play.mjs';
/** @import { Cell } from '../js/rooms.SPOILERS/cell/cell.ts' */
/** @import { Clot } from '../js/rooms.SPOILERS/clot/clot.ts' */

const [file, size = '900x640', room = 'cell', moves = '', seconds] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
if (!file || (room !== 'cell' && room !== 'clot')) {
	throw Error(
		'usage: node tools/look.mjs <file.png> <width>x<height> <cell|clot> ["item>spot item>spot"] [seconds into the last move]',
	);
}
const list = moves.split(' ').filter(Boolean);
const last = seconds ? list.pop() : undefined;
const earlier = list.join(' ');
/** @type {{ room: 'cell', now: Cell } | { room: 'clot', now: Clot }} */
const pose =
	room === 'cell'
		? { room, now: after(games.cell, layouts.cell[0], earlier) }
		: { room, now: after(games.clot, layouts.clot[0], earlier) };
const { page, errors, close } = await open({ viewport: { width, height }, scale: 2 });
try {
	await page.evaluate(
		async ({ pose, last, seconds }) => {
			const { show } = await import('/test/page/picture.js');
			await show(pose.room, pose.now);
			if (last) void game.use(last[0], last[1]);
			if (last) await run(seconds);
			game.stage.drawing = true;
			await still();
		},
		{ pose, last: last?.split('>'), seconds: Number(seconds) },
	);
	await page.screenshot({ path: file });
} finally {
	await close();
}
for (const e of errors) console.error(e);
if (errors.length) process.exitCode = 1;
