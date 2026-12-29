/** @typedef {{ file: string, first: number, last: number }} Place */

export const PLACE = {
	type: 'object',
	properties: { file: { type: 'string' }, first: { type: 'integer' }, last: { type: 'integer' } },
	required: ['file', 'first', 'last'],
	additionalProperties: false,
};
