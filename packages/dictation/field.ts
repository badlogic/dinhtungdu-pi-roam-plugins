// The message field a recording is said into: what stands in it is taken out with the place of the words marked, given
// back where it wasn't sent, or sent by Pi's own Send. Pi has this for itself and gives plugins the field's own actions.
import { Composer } from "@earendil-works/elanor-react";
import type { JsonValue } from "@earendil-works/pi-roam/v1";
import type { SendPart } from "@earendil-works/pi-roam/v1/sessions";
import { useMemo } from "react";
import type { Returned } from "./route.ts";

/** A chip in the field: something named by `@`, a long text pasted or quoted, a file on its way. */
type Chip = {
	readonly id: string;
	readonly label: string;
	readonly kind?: string;
	readonly type?: string;
	readonly subject?: JsonValue;
	readonly text?: string;
};
type Written = readonly (string | Chip)[];

/** What a message is without the words that are still to come: they belong where `words` stands. */
export type Around = NonNullable<Returned["order"]>;

export type Field = {
	/** Whether only the page can send what stands here: a file on its way to Pi, or a command of the field's own. */
	readonly holds: () => boolean;
	/** Puts what was said after all that is written, wherever the cursor was left: nobody sees where that is as they speak. */
	readonly add: (text: string) => void;
	/** Puts `text` after all that is written, on a line of its own; how it went in. */
	readonly quote: (text: string) => string;
	/** Takes out what `quote` put in; `false` where it was changed since. */
	readonly unquote: (put: string) => boolean;
	/** Empties it, as Send does. */
	readonly take: () => Around;
	/** Puts it back, over what was written since. */
	readonly put: (around: Around) => void;
	/** A press on Pi's own Send. */
	readonly send: () => void;
};

export function useField(): Field {
	const actions = Composer.useActions();
	return useMemo(() => {
		const read = () => actions.getValue() as Written;
		const write = (written: Written, at: { readonly start: number; readonly end: number }) =>
			actions.insert([...written] as Parameters<typeof actions.insert>[0], { at });
		return {
			holds: () => {
				const written = read();
				const [first] = written;
				return (
					written.some((each) => typeof each !== "string" && each.kind === "upload") ||
					(typeof first === "string" && /^\/compact\b/.test(first))
				);
			},
			add: (text) => void actions.insert(text, { at: "end", space: true }),
			quote: (text) => {
				const before = lengthOf(read());
				actions.insert(text.replace(/^\n/, ""), { at: "end", startLine: true });
				return flat(read()).slice(before);
			},
			unquote: (put) => {
				const start = flat(read()).lastIndexOf(put);
				if (put === "" || start < 0) return false;
				write([], { start, end: start + put.length });
				return true;
			},
			take: () => {
				const words = `words${crypto.randomUUID()}`;
				actions.insert(words, { at: "end", space: true });
				const parts = partsOf(read());
				write([], { start: 0, end: lengthOf(read()) });
				actions.clearHistory();
				return { parts, words };
			},
			put: (around) => {
				const typed = writtenOf(around);
				if (typed.length > 0) write(lengthOf(read()) > 0 ? [...typed, "\n"] : typed, { start: 0, end: 0 });
			},
			send: () => actions.submit(),
		};
	}, [actions]);
}

/** A chip is as long as a letter. */
const flat = (written: Written) => written.map((each) => (typeof each === "string" ? each : "\ufffc")).join("");
const lengthOf = (written: Written) => flat(written).length;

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

/** What was typed, without the place of the words and the room made for them. */
export function writtenOf({ parts, words }: Around): Written {
	const written = parts.flatMap((part, at): (string | Chip)[] => {
		if (typeof part !== "string") return [{ ...part, id: crypto.randomUUID(), subject: part.subject as JsonValue }];
		const left = part.replace(at === 0 && part.startsWith(words) ? `${words} ` : ` ${words}`, "").replace(words, "");
		return left === "" ? [] : [left];
	});
	return written.every((each) => typeof each === "string" && each.trim() === "") ? [] : written;
}
