import { addsCode } from '../change.mjs';
import { PLACE } from '../place.mjs';
/** @import { Place } from '../place.mjs' */
/** @import { Question } from '../questions.mjs' */

/** @type {Question} */
export const duplicates = {
	check: 'no-duplicates',
	prompt: new URL('prompt.md', import.meta.url),
	samples: new URL('samples/', import.meta.url),
	answer: {
		type: 'object',
		required: ['job', 'change', 'places'],
		additionalProperties: false,
		properties: {
			job: { type: 'string', description: 'The job both places do' },
			change: { type: 'string', description: 'A change that would have to be made in both' },
			places: { type: 'array', items: PLACE, minItems: 2 },
		},
	},
	concerns: addsCode,
	publishable: (/** @type {{ job: string, change: string, places: Place[] }} */ { places }) => ({ places }),
	says: {
		found: (count) => `${count} ${count === 1 ? 'place does' : 'places do'} a job the code already does`,
		nothing: 'Nothing here does a job the code already does',
		notAsked: 'No added code to review',
		instead: 'Keep one and let the others use it.',
	},
};
