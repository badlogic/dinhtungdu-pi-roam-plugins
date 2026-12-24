// The learner's note as text: the open question a tutor left in it and what was written under it. Pure.

/** `text` without quote marks, emphasis and repeated spaces, to compare a question with how the note shows it. */
const plain = (text: string): string =>
	text
		.replace(/^\s*>\s?/gm, "")
		.replace(/^\s*\[![\w-]+\][+-]?/, "")
		.replace(/[*_`]/g, "")
		.replace(/\s+/g, " ")
		.trim()
		.toLowerCase();

const isQuote = (line: string) => /^\s*>/.test(line);
/** What ends an answer: a heading, a rule, or the next callout. */
const isEnd = (line: string) =>
	/^#{1,6}\s/.test(line) || /^\s*([-*_])(\s*\1){2,}\s*$/.test(line) || /^\s*>\s*\[!/.test(line);

/**
 * What stands under `question` in `note` (`""`: nothing yet), up to the next heading, rule or callout; `undefined` where
 * the note has no quote block holding the question. The last such block counts.
 */
export function answerUnder(note: string, question: string): string | undefined {
	const wanted = plain(question);
	if (wanted === "") return undefined;
	const lines = note.replace(/\r\n/g, "\n").split("\n");
	let answer: string | undefined;
	for (let at = 0; at < lines.length; ) {
		if (!isQuote(lines[at] ?? "")) {
			at++;
			continue;
		}
		let end = at + 1;
		while (end < lines.length && isQuote(lines[end] ?? "") && !isEnd(lines[end] ?? "")) end++;
		if (plain(lines.slice(at, end).join("\n")).includes(wanted)) {
			let stop = end;
			while (stop < lines.length && !isEnd(lines[stop] ?? "")) stop++;
			answer = lines.slice(end, stop).join("\n").trim();
		}
		at = end;
	}
	return answer;
}
