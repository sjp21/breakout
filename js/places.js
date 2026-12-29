// Where things are in every cave, so that rooms line up with the stone around them.
import { vec } from './shape.js';

/** The height of the middle of the doorway. The door, the clot and the wind through the opening share it. */
export const MIDDLE = -0.1;
/** Where the floor is flattened. Things that lie on it add their own thickness. */
export const FLOOR = -2.3;

/** The low stone in front of the traveler, where test pieces lie. */
export const BENCH = vec(-1.55, -1.72, 2.7);
/** Where the player points at a test piece. */
export const ABOVE_BENCH = BENCH.clone().add(vec(0, 0.12, 0.3));
