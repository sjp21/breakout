// Every room, in the order they are played. A new room needs its own folder, and one line in each list here.
import { namesIn } from '../lists.js';
import { cell } from './cell/room.js';
import { clot } from './clot/room.js';
/** @import { Room } from '../room.ts' */
/** @import { CellKind } from './cell/cell.ts' */
/** @import { ClotKind } from './clot/clot.ts' */

/** @typedef {{ cell: CellKind, clot: ClotKind }} Kinds */
/** @typedef {keyof Kinds} RoomName */

/** @type {{ readonly [N in RoomName]: Room<Kinds[N]> }} */
export const ROOMS = { cell, clot };
export const ROOM_NAMES = namesIn(ROOMS);
