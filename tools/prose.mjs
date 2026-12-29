const NAMED =
		/@(?:param|arg|argument|property|prop|typedef|template|callback)\b(?:\s+(?:const\s+)?(?:\[[^\]]*\]|[\w$.]+(?:,\s*[\w$.]+)*))?/g,
	UNNAMED =
		/@(?:type|returns?|satisfies|this|extends|implements|enum|throws|overload|override|readonly|private|ts-[a-z-]+)\b/g,
	IMPORT = /@import\b.*?\bfrom\s*['"][^'"]*['"]/gs;

/** @param {string} text @returns {string} */
function withoutTypes(text) {
	const start = /(@[\w-]+)\s*\{/.exec(text);
	if (!start) return text;
	let end = start.index + start[0].length;
	for (let depth = 1; depth && end < text.length; end++) depth += { '{': 1, '}': -1 }[text[end]] ?? 0;
	return `${text.slice(0, start.index)}${start[1]} ${withoutTypes(text.slice(end))}`;
}

/** The words in a comment that only a reader understands: what is left without the parts that TypeScript reads. @param {string} comment without its slashes and stars at both ends */
export const prose = (comment) =>
	withoutTypes(comment.replace(/^[ \t]*\*+/gm, '').replace(IMPORT, ''))
		.replace(NAMED, '')
		.replace(UNNAMED, '')
		.replace(/\s+/g, ' ')
		.replace(/^[^\p{L}`']+$/u, '')
		.trim();
