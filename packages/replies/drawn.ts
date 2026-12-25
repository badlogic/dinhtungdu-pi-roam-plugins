// What an answer that is drawn (`tung.visuals`, a fenced `openui-lang` block) already offers the person. Read from its
// text alone, so each plugin works without the other.

export type Offered = {
	/** The next steps the agent wrote itself. */
	readonly steps: readonly string[];
	/** It waits for the person: a form to fill in, or a choice to make. */
	readonly asks: boolean;
};

const TEXT = String.raw`"(?:[^"\\\n]|\\.)*"`;
const LIST = String.raw`\[\s*((?:${TEXT}\s*,?\s*)*)\]`;

/** What `answer` offers; `undefined` when it draws nothing. */
export function offeredIn(answer: string): Offered | undefined {
	const code = [...answer.matchAll(/^```openui-lang[^\S\n]*\n([\s\S]*?)^```/gm)].map(([, block]) => block).join("\n");
	if (code === "") return undefined;
	// The texts of the drawing are no calls.
	const calls = code.replace(new RegExp(TEXT, "g"), '""');
	const steps: string[] = [];
	for (const [, list, name] of code.matchAll(new RegExp(String.raw`\bAsk\(\s*(?:${LIST}|(\w+))`, "g"))) {
		const given = list ?? new RegExp(String.raw`^${name}\s*=\s*${LIST}`, "m").exec(code)?.[1] ?? "";
		for (const [text] of given.matchAll(new RegExp(TEXT, "g"))) {
			try {
				steps.push(String(JSON.parse(text)).trim());
			} catch {
				// No text a button could send.
			}
		}
	}
	return { steps: [...new Set(steps)].filter((step) => step !== ""), asks: /\b(?:Form|Choices)\(/.test(calls) };
}
