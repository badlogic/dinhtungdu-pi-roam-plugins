// A stand-in for Anthropic's server on this machine. The tests run the real Claude Code against it, unmodified, with a
// made-up key and a folder of its own: nothing leaves the machine, nobody's sign-in is used, and what Claude would have
// been told is there to read.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export type Block =
	| { readonly type: "text"; readonly text: string }
	| { readonly type: "thinking"; readonly thinking: string; readonly signature: string }
	| { readonly type: "tool_use"; readonly id: string; readonly name: string; readonly input: object }
	| { readonly type: "wait"; readonly ms: number };
export type Reply =
	| { readonly blocks: readonly Block[]; readonly stop?: string }
	| { readonly status: number; readonly headers?: Record<string, string>; readonly body: object };
// biome-ignore lint/suspicious/noExplicitAny: a request's body, read by the tests.
export type Body = any;

export const text = (words: string): Block => ({ type: "text", text: words });
export const call = (id: string, name: string, input: object = {}): Block => ({ type: "tool_use", id, name, input });
export const failing = (status: number, type: string, message: string, headers?: Record<string, string>): Reply => ({
	status,
	...(headers === undefined ? {} : { headers }),
	body: { type: "error", error: { type, message } },
});

export async function anthropic(reply: (body: Body, nth: number) => Reply) {
	const asked: Body[] = [];
	const server = createServer((request, response) => {
		let read = "";
		request.on("data", (some) => {
			read += some;
		});
		request.on("end", async () => {
			if (request.url?.startsWith("/v1/messages") !== true || request.url.includes("count_tokens")) {
				response.writeHead(404, { "content-type": "application/json" });
				response.end('{"type":"error","error":{"type":"not_found_error","message":"not here"}}');
				return;
			}
			const body = JSON.parse(read);
			asked.push(body);
			const answer = reply(body, asked.length);
			if ("status" in answer) {
				response.writeHead(answer.status, { "content-type": "application/json", ...answer.headers });
				response.end(JSON.stringify(answer.body));
				return;
			}
			response.writeHead(200, { "content-type": "text/event-stream" });
			const tell = (type: string, data: object) =>
				response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
			const id = `msg_${asked.length}`;
			const usage = {
				input_tokens: 10,
				cache_read_input_tokens: 100,
				cache_creation_input_tokens: 5,
				output_tokens: 1,
			};
			const message = {
				id,
				type: "message",
				role: "assistant",
				model: body.model,
				content: [],
				stop_reason: null,
				usage,
			};
			tell("message_start", { message });
			let index = 0;
			for (const block of answer.blocks) {
				if (block.type === "wait") {
					await new Promise((resolve) => setTimeout(resolve, block.ms));
					continue;
				}
				const part = (delta: object) => tell("content_block_delta", { index, delta });
				if (block.type === "text") {
					tell("content_block_start", { index, content_block: { type: "text", text: "" } });
					for (const word of block.text.split(/(?<= )/)) part({ type: "text_delta", text: word });
				} else if (block.type === "thinking") {
					tell("content_block_start", { index, content_block: { type: "thinking", thinking: "", signature: "" } });
					part({ type: "thinking_delta", thinking: block.thinking });
					part({ type: "signature_delta", signature: block.signature });
				} else {
					tell("content_block_start", { index, content_block: { ...block, input: {} } });
					part({ type: "input_json_delta", partial_json: JSON.stringify(block.input) });
				}
				tell("content_block_stop", { index });
				index++;
			}
			const calls = answer.blocks.some(({ type }) => type === "tool_use");
			const delta = { stop_reason: answer.stop ?? (calls ? "tool_use" : "end_turn"), stop_sequence: null };
			tell("message_delta", { delta, usage: { output_tokens: 42 } });
			tell("message_stop", {});
			response.end();
		});
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	return {
		url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
		asked,
		close: () => {
			server.closeAllConnections();
			server.close();
		},
	};
}

/** What was told in a request, without Claude Code's own notes and where it asks for the cache. */
export function told(body: Body): string[] {
	const part = (block: Body): string[] => {
		if (block.type === "text")
			return block.text.startsWith("<system-reminder>") && !block.text.includes("NOTE") ? [] : [block.text.trim()];
		if (block.type === "tool_use") return [`${block.name}#${block.id}(${JSON.stringify(block.input)})`];
		if (block.type === "tool_result") {
			const content = typeof block.content === "string" ? [{ type: "text", text: block.content }] : block.content;
			return [`${block.tool_use_id}${block.is_error ? "!" : ""} -> ${content.flatMap(part).join(" + ")}`];
		}
		return [block.type === "thinking" ? `(${block.thinking})` : `[${block.type}]`];
	};
	return body.messages
		.filter(({ role }: Body) => role !== "system")
		.map(({ role, content }: Body) => {
			const blocks = typeof content === "string" ? [{ type: "text", text: content }] : content;
			return `${role}: ${blocks.flatMap(part).join(" | ")}`;
		});
}

/** The request's messages as Claude's cache compares them. */
export const cached = (body: Body): string =>
	JSON.stringify([
		body.system.slice(1),
		body.tools,
		body.messages.map(({ content, role }: Body) => [
			role,
			typeof content === "string"
				? [{ type: "text", text: content }]
				: content.map(({ cache_control: _, ...rest }: Body) => rest),
		]),
	]).slice(0, -3);
