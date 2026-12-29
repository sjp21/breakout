const TYPES = /\{(?:[^{}]|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*\}/g,
	IMPORT = /@import\b.*?\bfrom\s*['"][^'"]*['"]/gs,
	TAG = /@(?:param|typedef|template|property|callback)\s+(?:\[[^\]]*\]|[\w$.]+(?:,\s*[\w$.]+)*)|@[\w-]+/g;

/** The words in a comment that only a reader understands: what is left without the parts that TypeScript reads. @param {string} comment without its slashes and stars at both ends */
export const prose = (comment) =>
	comment
		.replace(/^[ \t]*\*+/gm, '')
		.replace(IMPORT, '')
		.replace(TYPES, '')
		.replace(TAG, '')
		.replace(/\s+/g, ' ')
		.replace(/^[^\p{L}`']+$/u, '')
		.trim();
