import { comments } from './comments/question.mjs';
import { duplicates } from './duplicates/question.mjs';
/** @import { Change } from './change.mjs' */
/** @import { Place } from './place.mjs' */

/** @typedef {{ places: Place[], instead?: string }} Finding */
/**
 * @typedef {{
 *   check: string, prompt: URL, samples: URL, answer: object,
 *   concerns(change: Change): boolean, publishable(answer: never): Finding,
 *   says: { found(count: number): string, nothing: string, notAsked: string, instead: string },
 * }} Question
 */

/** @type {readonly Question[]} */
export const QUESTIONS = [duplicates, comments];
