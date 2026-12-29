// What the page keeps in window. The browser never loads this file.
import type { Facts } from './room.ts';
import type { Kinds, RoomName } from './rooms/rooms.js';
import type { Saved } from './save.js';
import type { Stage } from './stage.js';

declare global {
	/** The running game, for the page tests and the tools. */
	var game: {
		readonly stage: Stage;
		readonly busy: boolean;
		/** The game as it would be saved. */
		readonly saved: Saved<RoomName> | null;
		readonly now: Facts | null;
		readonly isOver: boolean;
		begin<N extends RoomName>(name: N, now: Kinds[N]['now']): void;
		use(item: string, spot: string): Promise<void>;
	};
	/** Present when the page is shown inside Claude, which can hand the game over to a newer version of the page. */
	var claude:
		| { hot?: { data?: unknown; ready?(start: (saved?: unknown) => void): void; snapshot(save: () => unknown): void } }
		| undefined;
}
