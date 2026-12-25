// A conversation as Pi has it, told the way Claude's API takes it: the system prompt, the tools, and every message with
// a key that says whether it is still the one Claude Code was told before.
import { createHash } from "node:crypto";
import {
	type AssistantMessage,
	getCurrentTools,
	getInitialSystemMessage,
	getSystemMessageText,
	type ImageContent,
	type Message,
	renderSystemMessageUpdate,
	type TextContent,
	type Tool,
	type ToolResultMessage,
	withoutInitialSystemMessage,
} from "@earendil-works/pi-roam/v1/worker";
import { API } from "./program.ts";

type Text = { readonly type: "text"; readonly text: string };
type Picture = {
	readonly type: "image";
	readonly source: { readonly type: "base64"; readonly media_type: string; readonly data: string };
};
export type Said = Text | Picture;
export type Result = {
	readonly type: "tool_result";
	readonly tool_use_id: string;
	readonly content: readonly Said[];
	readonly is_error?: true;
};
export type Answered =
	| Text
	| { readonly type: "thinking"; readonly thinking: string; readonly signature: string }
	| { readonly type: "redacted_thinking"; readonly data: string }
	| { readonly type: "tool_use"; readonly id: string; readonly name: string; readonly input: object };

/** One message. `note`: Pi changed its instructions there. */
export type Item =
	| { readonly role: "user"; readonly key: string; readonly note: boolean; readonly content: readonly Said[] }
	| { readonly role: "result"; readonly key: string; readonly content: Result }
	| { readonly role: "assistant"; readonly key: string; readonly content: readonly Answered[] };

export type Conversation = {
	readonly system: string;
	readonly tools: readonly Tool[];
	readonly items: readonly Item[];
};

/** Whose thinking a Claude model takes back: its own, also when Pi asked it without this plugin. */
const CLAUDE = [API, "anthropic-messages"];

/** What nothing came back for: a call Pi was stopped in. */
const NONE = "No result: the call was stopped.";

const keyOf = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("base64url").slice(0, 16);

/** The API takes only some characters in a call's id; other makers' have more. */
const idOf = (id: string) => (/^[a-zA-Z0-9_-]{1,64}$/.test(id) ? id : `call_${keyOf(id)}`);

const said = (content: string | readonly (TextContent | ImageContent)[]): readonly Said[] =>
	(typeof content === "string" ? [{ type: "text" as const, text: content }] : content).flatMap((part): Said[] => {
		if (part.type === "image")
			return [{ type: "image", source: { type: "base64", media_type: part.mimeType, data: part.data } }];
		return part.text.trim() === "" ? [] : [{ type: "text", text: part.text }];
	});

function resultOf(message: Pick<ToolResultMessage, "toolCallId" | "content" | "isError">): Item {
	const content = said(message.content);
	// A failed call with a picture is refused by the API: it is told in words that it failed.
	const pictured = message.isError && content.some(({ type }) => type === "image");
	const told: readonly Said[] = pictured ? [{ type: "text", text: "The call failed." }, ...content] : content;
	const result: Result = {
		type: "tool_result",
		tool_use_id: idOf(message.toolCallId),
		content: told.length === 0 ? [{ type: "text", text: "(no output)" }] : told,
		...(message.isError && !pictured ? { is_error: true as const } : {}),
	};
	return { role: "result", key: keyOf(result), content: result };
}

/** An answer as Claude is told it again; `model` takes back only its own thinking. */
export function answerOf(message: AssistantMessage, model: string): Extract<Item, { role: "assistant" }> {
	const own = message.model === model && CLAUDE.includes(message.api);
	const content = message.content.flatMap((part): Answered[] => {
		if (part.type === "text") return part.text.trim() === "" ? [] : [{ type: "text", text: part.text }];
		if (part.type === "toolCall")
			return [{ type: "tool_use", id: idOf(part.id), name: part.name, input: part.arguments }];
		if (!own || part.thinkingSignature === undefined || part.thinkingSignature === "") return [];
		return part.redacted
			? [{ type: "redacted_thinking", data: part.thinkingSignature }]
			: [{ type: "thinking", thinking: part.thinking, signature: part.thinkingSignature }];
	});
	// Thinking is left out of the key: whether it is told again depends on the model asked.
	const shown = content.filter(({ type }) => type === "text" || type === "tool_use");
	return { role: "assistant", key: keyOf(["assistant", shown]), content };
}

export const callsOf = (content: readonly Answered[]): string[] =>
	content.flatMap((part) => (part.type === "tool_use" ? [part.id] : []));

/** What `messages` say, for `model`. */
export function conversationOf(messages: readonly Message[], model: string): Conversation {
	const first = getInitialSystemMessage(messages);
	const items: Item[] = [];
	/** Calls of the last answer that nothing came back for yet, and what Pi said meanwhile: it follows the results. */
	let open: string[] = [];
	let held: Item[] = [];
	const settle = () => {
		for (const id of open)
			items.push(resultOf({ toolCallId: id, content: [{ type: "text", text: NONE }], isError: true }));
		items.push(...held);
		open = [];
		held = [];
	};
	for (const message of withoutInitialSystemMessage([...messages])) {
		if (message.role === "toolResult") {
			const item = resultOf(message);
			if (item.role !== "result" || !open.includes(item.content.tool_use_id)) continue;
			open = open.filter((id) => id !== item.content.tool_use_id);
			items.push(item);
			if (open.length === 0) settle();
		} else if (message.role === "assistant") {
			settle();
			// What was cut off is no answer: Pi leaves it out for every model.
			if (message.stopReason === "error" || message.stopReason === "aborted") continue;
			const item = answerOf(message, model);
			if (item.content.length === 0) continue;
			items.push(item);
			open = callsOf(item.content);
		} else if (message.role === "system") {
			const text = renderSystemMessageUpdate(message);
			if (text === "") continue;
			const content = [{ type: "text" as const, text: `<system-reminder>\n${text}\n</system-reminder>` }];
			held.push({ role: "user", note: true, key: keyOf(content), content });
			if (open.length === 0) settle();
		} else {
			const content = said(message.content);
			if (content.length === 0) continue;
			// A person who writes on has seen the calls end.
			settle();
			items.push({ role: "user", note: false, key: keyOf(content), content });
		}
	}
	settle();
	return {
		system: first === undefined ? "" : getSystemMessageText(first),
		tools: getCurrentTools(messages),
		items,
	};
}

/**
 * Where Claude's turn begins: what is history by then, and what is said to it now. Results at the very end are history
 * too, with nothing left to say.
 */
export function turnOf(items: readonly Item[]): number {
	let at = items.length;
	while (at > 0 && items[at - 1]?.role === "user") at--;
	return at;
}
