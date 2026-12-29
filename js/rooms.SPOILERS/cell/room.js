/** @import { Room } from '../../room.ts' */
/** @import { CellKind } from './cell.ts' */
import { props } from './props.js';
import { rules } from './rules.js';
import { build, setting } from './scene.js';
import { words } from './words.js';

/** @type {Room<CellKind>} */
export const cell = { rules, words, setting, props, build };
