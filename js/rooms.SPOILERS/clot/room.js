/** @import { Room } from '../../room.ts' */
/** @import { ClotKind } from './clot.ts' */
import { props } from './props.js';
import { rules } from './rules.js';
import { build, setting } from './scene.js';
import { words } from './words.js';

/** @type {Room<ClotKind>} */
export const clot = { rules, words, setting, props, build };
