// A file's patch as lines to draw: the places it changed, and the lines there without their signs. Pi's review writes
// the patch; this only takes it apart.
export type PatchLine =
	/** Where the lines under it stand in the file now, and what they are in (a function), as git found it. */
	| { readonly kind: "place"; readonly line: number; readonly text: string }
	| { readonly kind: "same" | "add" | "remove"; readonly text: string };

const SIGNS: Readonly<Record<string, "same" | "add" | "remove">> = { " ": "same", "+": "add", "-": "remove" };

export function linesOf(patch: string): PatchLine[] {
	const lines = patch.split("\n");
	if (lines.at(-1) === "") lines.pop();
	const first = lines.findIndex((line) => line.startsWith("@@"));
	if (first === -1) return [];
	return lines.slice(first).flatMap((line): PatchLine[] => {
		const place = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@ ?(.*)$/.exec(line);
		if (place !== null) return [{ kind: "place", line: Number(place[1]), text: place[2] ?? "" }];
		// `\ No newline at end of file` is about the line before it.
		if (line.startsWith("\\")) return [];
		const kind = SIGNS[line[0] ?? " "];
		return kind === undefined ? [] : [{ kind, text: line.slice(1) }];
	});
}
