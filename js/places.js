import { vec } from './shape.js';

export const MIDDLE_Y = -0.1;
export const FLOOR_Y = -2.3;

export const BENCH = vec(-1.55, -1.72, 2.7);
export const ABOVE_BENCH = BENCH.clone().add(vec(0, 0.12, 0.3));
