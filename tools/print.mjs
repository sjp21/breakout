/** One line of a comparison. @param {string} what @param {number} different @param {number} total */
export const print = (what, different, total) =>
	console.log(`${different ? `DIFFERENT ${what}: ${different} of` : `same      ${what}:`} ${total}`);
