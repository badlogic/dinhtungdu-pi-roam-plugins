// A message's words as the message field holds them (words and chips), as a send carries them, and back again. Pi has
// all three for itself and gives plugins none, so this says it once more, for messages that wait.
import type { JsonValue } from "@earendil-works/pi-roam/v1";
import { inputMentions, saidParts } from "@earendil-works/pi-roam/v1/harness";
import type { SendPart } from "@earendil-works/pi-roam/v1/sessions";

/** A chip in the field: something named by `@`, a long text pasted or quoted, a file on its way. */
export type Chip = {
	readonly id: string;
	readonly label: string;
	readonly kind?: string;
	readonly type?: string;
	readonly subject?: JsonValue;
	readonly text?: string;
};
/** What stands in the field, in order. */
export type Written = readonly (string | Chip)[];

type Content = string | readonly { readonly type: string; readonly text?: string }[];
type Entry = { readonly kind: string; readonly data?: unknown };

/** What a queued message says, as it was written: what it names is a chip again. */
export function writtenOf(content: Content, entry: Entry | undefined): Written {
	const parts = typeof content === "string" ? [{ type: "text", text: content }] : saidParts(content, entry);
	const text = parts.flatMap((part) => (part.type === "text" ? [part.text ?? ""] : [])).join("\n\n");
	const written: (string | Chip)[] = [];
	let from = 0;
	for (const { type, subject, label, at, end } of inputMentions(entry)) {
		// Its words may have moved since: then they are only words.
		if (at < from || text.slice(at, end) !== `@${label}`) continue;
		if (at > from) written.push(text.slice(from, at));
		// The subject went as JSON.
		written.push({ kind: "mention", id: crypto.randomUUID(), label, type, subject: subject as JsonValue });
		from = end;
	}
	if (from < text.length) written.push(text.slice(from));
	return written;
}

/** What `written` says, as text: to show it on a line, and to tell whether it was changed. */
export function wordsOf(written: Written): string {
	return partsOf(written)
		.map((part) => (typeof part === "string" ? part : `@${part.label}`))
		.join("");
}

/** What `written` sends. A quote stands in a paragraph of its own. */
export function partsOf(written: Written): SendPart[] {
	const parts: SendPart[] = [];
	let text = "";
	let quoted = false;
	for (const each of written) {
		if (typeof each === "string") {
			text += quoted ? each.trimStart() : each;
			quoted &&= each.trim() === "";
		} else if (each.kind === "mention") {
			if (text !== "") parts.push(text);
			text = "";
			parts.push({ kind: "mention", type: each.type, subject: each.subject, label: each.label } as SendPart);
			quoted = false;
		} else if (each.kind === "quote") {
			const before = text.trimEnd();
			const quote = (each.text ?? "").trim().replace(/^/gm, "> ").replace(/^> $/gm, ">");
			text = `${before}${before !== "" || parts.length > 0 ? "\n\n" : ""}${quote}\n\n`;
			quoted = true;
		} else {
			text += each.text ?? each.label;
			quoted = false;
		}
	}
	if (text !== "") parts.push(text);
	return parts;
}

/** Whether a file in it is still on its way: it can't be sent yet, nor put aside. */
export const holdsUpload = (written: Written) =>
	written.some((each) => typeof each !== "string" && each.kind === "upload");

export const isBlank = (written: Written) => written.every((each) => typeof each === "string" && each.trim() === "");
