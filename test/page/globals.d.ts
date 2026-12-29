// What test/page/page.mjs puts into the page.
declare global {
	var run: (seconds: number, ms?: number) => Promise<void>,
		finish: () => Promise<void>,
		still: () => Promise<unknown>,
		evenDice: () => void;
	/** Clicks the element with this id. */
	var tap: (id: string) => void;
}
export {};
