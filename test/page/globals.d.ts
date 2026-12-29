declare global {
	var run: (seconds: number, ms?: number) => Promise<void>,
		finish: () => Promise<void>,
		still: () => Promise<unknown>,
		evenDice: () => void;
	var tap: (id: string) => void;
	var heard: number;
	var hissing: number;
	var speaker: BaseAudioContext;
	var wokenBy: string;
}
export {};
