// The pages a call of the web tools came to, read from what is kept of it. Rules alone, tested on their own.
import type { JsonValue } from "@earendil-works/pi-roam/v1";
import type { CardCall } from "@earendil-works/pi-roam/v1/web/transcript";
import { hostOf } from "./material.ts";

export type Source = { readonly title: string; readonly url: string };

/** The pages in `rows`, as far as they are pages: an answer kept, or a script's own list, is nobody's promise. */
function pagesOf(rows: JsonValue | undefined): readonly Source[] {
	return (Array.isArray(rows) ? rows : []).flatMap((row) => {
		if (row === null || typeof row !== "object" || Array.isArray(row)) return [];
		const { title, url } = row;
		return typeof url === "string" && /^https?:\/\//.test(url)
			? [{ url, title: typeof title === "string" && title !== "" ? title : hostOf(url) }]
			: [];
	});
}

export type Seen = CardCall & { readonly output?: string };

/** The pages a call came to: from what its script kept of it, else from its answer. */
export function sourcesOf(call: Seen): readonly Source[] {
	if (call.subject) return pagesOf(call.subject.sources);
	if (!call.output) return [];
	try {
		const answer = JSON.parse(call.output) as JsonValue;
		if (answer === null || typeof answer !== "object" || Array.isArray(answer)) return [];
		return pagesOf(answer.results ?? answer.sources ?? [answer]);
	} catch {
		return [];
	}
}
