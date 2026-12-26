// A long page in parts, and the places in it where words stand. Rules alone, tested on their own.

/** As much of a page as an agent gets at once. */
export const PART = 20_000;
const AROUND = 300;
const PLACES = 12;

/** The part of `text` that begins at `from`, ending with a line where one ends near its end. */
export function partOf(text: string, from: number, size = PART): { readonly text: string; readonly next?: number } {
	if (from + size >= text.length) return { text: text.slice(from) };
	const line = text.lastIndexOf("\n", from + size);
	let next = line > from + size * 0.8 ? line + 1 : from + size;
	// Never between the two halves of one sign.
	if (/[\uD800-\uDBFF]/.test(text[next - 1] ?? "")) next++;
	return { text: text.slice(from, next), next };
}

/** The places in `text` around `words`, each with where it begins, and how many there are in all. */
export function placesOf(text: string, words: string): { readonly text: string; readonly places: number } {
	const [all, wanted] = [text.toLowerCase(), words.trim().toLowerCase()];
	const found: { from: number; to: number }[] = [];
	let places = 0;
	if (wanted !== "")
		for (let at = all.indexOf(wanted); at !== -1; at = all.indexOf(wanted, at + wanted.length)) {
			places++;
			const [from, to] = [Math.max(0, at - AROUND), Math.min(text.length, at + wanted.length + AROUND)];
			const last = found.at(-1);
			if (last !== undefined && from <= last.to) last.to = to;
			else if (found.length < PLACES) found.push({ from, to });
		}
	return { text: found.map(({ from, to }) => `[from ${from}]\n${text.slice(from, to).trim()}`).join("\n\n"), places };
}
