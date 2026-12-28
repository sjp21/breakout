// Mistakes the type check must catch. `npm run types` fails if one of these lines ever becomes correct. Nothing runs this file.
import { act, look, newState, pulling } from '../js/rules.js';
const cell = newState('cell'), clot = newState('clot'), result = act(cell, 'wrench', 'ring');

export const mistakes = () => [
  // @ts-expect-error there is no such item
  act(cell, 'hammer', 'ring'),
  // @ts-expect-error there is no such spot
  look(cell, 'ceiling'),
  // @ts-expect-error only the cell has a door to pull on
  pulling(clot),
  // @ts-expect-error a thing from the other room
  cell.scrap,
  // @ts-expect-error there is no such result
  result.fx === 'explode',
  // @ts-expect-error a move in the cell leaves you in the cell
  result.state.ch === 'clot',
  // @ts-expect-error the sack is never half full
  { ...cell, sack: 'half' }.sack === cell.sack && pulling({ ...cell, sack: 'half' }),
];
