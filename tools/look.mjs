// Takes a picture of the game after some moves, without needing a server.
import { namesIn } from '../js/lists.js';
import { open } from '../test/page/page.mjs';
import { after, games, layouts } from '../test/play.mjs';
/** @import { RoomName } from '../js/rooms.SPOILERS/rooms.js' */

const rooms = namesIn(games);
const [file, size = '900x640', room = rooms[0], moves = '', seconds] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
if (!file || !rooms.includes(room)) {
	throw Error(
		`usage: node tools/look.mjs <file.png> <width>x<height> <${rooms.join('|')}> ["item>spot item>spot"] [seconds into the last move]`,
	);
}
const list = moves.split(' ').filter(Boolean);
const last = seconds ? list.pop() : undefined;
const earlier = list.join(' ');
/** @template {RoomName} N @param {N} room */
const poseIn = (room) => ({ room, now: after(games[room], layouts[room][0], earlier) });
const { page, errors, close } = await open({ viewport: { width, height }, scale: 2 });
try {
	await page.evaluate(
		async ({ pose, last, seconds }) => {
			const { draw, show } = await import('/test/page/picture.js');
			await show(pose.room, pose.now);
			if (last) void game.use(last[0], last[1]);
			if (last) await run(seconds);
			await draw(game.stage);
		},
		{ pose: poseIn(room), last: last?.split('>'), seconds: Number(seconds) },
	);
	await page.screenshot({ path: file });
} finally {
	await close();
}
for (const e of errors) console.error(e);
if (errors.length) process.exitCode = 1;
