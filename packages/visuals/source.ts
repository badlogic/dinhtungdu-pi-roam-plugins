// What a drawn block says and what comes back from it. Pure, so tests read it without a page.

/** How every drawing starts: the library's root component. */
const START = "root = Card(";

/** What a code block of an answer is: a drawing, perhaps one once more of it is written, or code. */
export function kindOf(code: string, writing: boolean): "drawing" | "maybe" | "code" {
	const text = code.trimStart();
	if (text.startsWith(START)) return "drawing";
	return writing && START.startsWith(text) ? "maybe" : "code";
}

/** The person's message for a press: the button's words, then each field of its form that has a value. */
export function saidBy(message: string, form: unknown): string {
	const lines: string[] = [];
	if (typeof form === "object" && form !== null)
		for (const [name, field] of Object.entries(form)) {
			const said = wordsOf(kept(field));
			if (said !== "") lines.push(`- ${name}: ${said}`);
		}
	return lines.length === 0 ? message : `${message}\n\n${lines.join("\n")}`;
}

/** A field's value, which OpenUI keeps beside its component's name. */
function kept(field: unknown): unknown {
	return typeof field === "object" && field !== null && "value" in field ? field.value : field;
}

function wordsOf(value: unknown): string {
	if (value === null || value === undefined || value === "" || value === false) return "";
	if (value instanceof Date) return value.toISOString().slice(0, 10);
	if (Array.isArray(value)) return value.map(wordsOf).filter(Boolean).join(", ");
	if (typeof value !== "object") return String(value).trim();
	const entries = Object.entries(value);
	// Ticks: the names of those that are on.
	if (entries.every(([, on]) => typeof on === "boolean"))
		return entries
			.filter(([, on]) => on)
			.map(([name]) => name)
			.join(", ");
	return entries
		.map(([name, one]) => [name, wordsOf(one)])
		.filter(([, one]) => one !== "")
		.map(([name, one]) => `${name} ${one}`)
		.join(", ");
}

/** The address a drawing may open: the web's only. */
export function webAddress(url: unknown): string | undefined {
	if (typeof url !== "string" || !URL.canParse(url)) return undefined;
	return /^https?:$/.test(new URL(url).protocol) ? url : undefined;
}
