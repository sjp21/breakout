import { prose } from '../../prose.mjs';
import { PLACE } from '../place.mjs';
/** @import { Place } from '../place.mjs' */
/** @import { Question } from '../questions.mjs' */

const COMMENT = /(?:\/\/|\/\*|<!--|(?:^|\s)#|^\s*\*)(.*)/;

const INSTEAD = {
	'says what the code says': 'the code or its name already says it. Delete it',
	'code or history': 'old code and history are in git. Delete it',
	'our own surprise':
		'it explains something odd in our own code. Rename, split, type or check that code until nobody needs the comment, then delete it',
	'not true':
		'what it says about the browser, a library or a service isn’t so. Delete it, and mend the code that it excuses',
	'doesn’t matter here': 'it is true, but nothing at this place depends on it. Delete it',
};

/** @type {Question} */
export const comments = {
	check: 'no-needless-comments',
	prompt: new URL('prompt.md', import.meta.url),
	samples: new URL('samples/', import.meta.url),
	answer: {
		type: 'object',
		required: ['proof', 'why', 'place'],
		additionalProperties: false,
		properties: {
			proof: { type: 'string', description: 'What in the code or outside it shows that the comment has to go' },
			why: { enum: Object.keys(INSTEAD) },
			place: { ...PLACE, description: 'The lines of the comment itself' },
		},
	},
	concerns: ({ files }) =>
		[...files.values()].some(({ lines, added }) =>
			[...added].some((line) => prose(COMMENT.exec(lines[line - 1])?.[1].replace(/(\*\/|-->).*$/, '') ?? '')),
		),
	publishable: (/** @type {{ why: keyof typeof INSTEAD, proof: string, place: Place }} */ { why, place }) => ({
		places: [place],
		instead: INSTEAD[why],
	}),
	says: {
		found: (count) => `${count} ${count === 1 ? 'comment has' : 'comments have'} to go`,
		nothing: 'Every added comment is needed',
		notAsked: 'No added comments to review',
		instead: 'Say it with a name, a type or a check.',
	},
};
