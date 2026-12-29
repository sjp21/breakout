// Runs in the page. What one picture of the current situation costs, counted by the graphics library.
/** @param {import('../../js/stage.js').Stage['forTests']} stage */
export async function cost(stage) {
	const { info } = stage.renderer;
	info.autoReset = false;
	stage.drawing = true;
	await still();
	info.reset();
	await still();
	stage.drawing = false;
	info.autoReset = true;
	return {
		calls: info.render.calls,
		triangles: info.render.triangles,
		geometries: info.memory.geometries,
		textures: info.memory.textures,
		programs: info.programs?.length ?? NaN,
	};
}
// Milliseconds of our own work per frame, without drawing: the middle of many tries.
/** @param {import('../../js/stage.js').Stage['forTests']} stage */
export function work(stage) {
	const clock = Performance.prototype.now.bind(performance),
		took = [];
	for (let i = 0; i < 300; i++) {
		const t = clock();
		for (let k = 0; k < 10; k++) stage.frame(0.016);
		took.push((clock() - t) / 10);
	}
	return took.sort((a, b) => a - b)[150];
}
