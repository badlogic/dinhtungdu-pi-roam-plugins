// The internet of these tests: a server on this machine that stands for every site. A question's program reaches it by a
// file that runs before the program's locks: names are found at made-up public addresses, or at the inside ones a test
// wants, the locks judge those, and only a connection they let through ends here. Nothing leaves this machine.
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

export type Asked = { readonly url: string; readonly headers: IncomingMessage["headers"]; readonly body: string };
export type Site = (asked: Asked, reply: ServerResponse) => void;

const before = (port: number, inside: Readonly<Record<string, string>>, offline: boolean) => `
import dns from "node:dns";
import net from "node:net";
import { syncBuiltinESMExports } from "node:module";
const inside = ${JSON.stringify(inside)};
const find = (name) => {
	if (${offline} || name.endsWith(".invalid")) throw Object.assign(new Error("getaddrinfo ENOTFOUND " + name), { code: "ENOTFOUND" });
	return [{ address: inside[name] ?? "93.184.216.34", family: (inside[name] ?? "").includes(":") ? 6 : 4 }];
};
dns.lookup = (name, options, answer) => {
	try {
		const found = find(name);
		queueMicrotask(() => (options.all ? answer(null, found) : answer(null, found[0].address, found[0].family)));
	} catch (error) {
		queueMicrotask(() => answer(error));
	}
};
dns.promises.lookup = async (name) => find(name);
const { connect } = net.Socket.prototype;
net.Socket.prototype.connect = function (options, answer) {
	const go = (error) => (error ? this.destroy(error) : Reflect.apply(connect, this, [{ host: "127.0.0.1", port: ${port} }]));
	if (typeof answer === "function") this.once("connect", answer);
	if (net.isIP(options.host)) go();
	else options.lookup(options.host, { all: true }, go);
	return this;
};
syncBuiltinESMExports();
const { fetch } = globalThis;
globalThis.fetch = (to, how) => fetch(String(to.url ?? to).replace(/^https:/, "http:"), how);
`;

export type World = {
	readonly asked: Asked[];
	/** Another site, by its name. */
	readonly site: (host: string, site: Site) => void;
	readonly close: () => void;
};

/** `inside`: names that stand for an address inside this machine or its network. */
export async function world({
	inside = {},
	offline = false,
}: {
	readonly inside?: Readonly<Record<string, string>>;
	readonly offline?: boolean;
} = {}): Promise<World> {
	const sites = new Map<string, Site>();
	const asked: Asked[] = [];
	const server = createServer(async (request, reply) => {
		const parts: Buffer[] = [];
		for await (const part of request) parts.push(part as Buffer);
		const host = request.headers.host?.replace(/:\d+$/, "") ?? "";
		const one = {
			url: `${host}${request.url}`,
			headers: request.headers,
			body: Buffer.concat(parts).toString("utf8"),
		};
		asked.push(one);
		const site = sites.get(host);
		if (site === undefined) reply.writeHead(404).end();
		else site(one, reply);
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const folder = realpathSync(mkdtempSync(join(tmpdir(), "tung-web-world-")));
	const file = join(folder, "before.mjs");
	writeFileSync(file, before((server.address() as AddressInfo).port, inside, offline));
	process.env.TUNG_WEB_TEST_WORLD = file;
	return {
		asked,
		site: (host, site) => sites.set(host, site),
		close: () => {
			delete process.env.TUNG_WEB_TEST_WORLD;
			server.closeAllConnections();
			server.close();
			rmSync(folder, { recursive: true, force: true });
		},
	};
}

export const html = (title: string, body: string): string =>
	`<!doctype html><html><head><title>${title}</title></head><body><article><h1>${title}</h1>${body}</article></body></html>`;

export const page =
	(title: string, body: string): Site =>
	(_asked, reply) =>
		reply.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(html(title, body));

/** Exa's free search, as it answers: results as one text. Says no more than `count` of them. */
export const exa =
	(results: readonly { readonly title: string; readonly url: string; readonly text: string }[]): Site =>
	({ body }, reply) => {
		const { params } = JSON.parse(body) as { params: { name: string; arguments: { numResults: number } } };
		const some = results.slice(0, params.arguments.numResults);
		const text =
			params.name === "web_search_exa"
				? some
						.map(
							({ title, url, text }) =>
								`Title: ${title}\nURL: ${url}\nPublished: 2026-12-01T00:00:00.000Z\nAuthor: N/A\nHighlights:\n${text}\n---`,
						)
						.join("\n\n")
				: JSON.stringify({ results: some.map(({ title, url, text }) => ({ title, url, highlights: [text] })) });
		const answer = { jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text }] } };
		reply
			.writeHead(200, { "content-type": "text/event-stream" })
			.end(`event: message\ndata: ${JSON.stringify(answer)}\n\n`);
	};
export const EXA = "mcp.exa.ai";

/** A PDF of one page that says `words`. */
export function pdf(words: string): Buffer {
	const drawn = `BT /F1 24 Tf 72 700 Td (${words}) Tj ET`;
	const objects = [
		"<< /Type /Catalog /Pages 2 0 R >>",
		"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
		`<< /Length ${drawn.length} >>\nstream\n${drawn}\nendstream`,
		"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
	];
	let text = "%PDF-1.4\n";
	const at = objects.map((object, nth) => {
		const from = text.length;
		text += `${nth + 1} 0 obj\n${object}\nendobj\n`;
		return `${String(from).padStart(10, "0")} 00000 n \n`;
	});
	const table = text.length;
	text += `xref\n0 6\n0000000000 65535 f \n${at.join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`;
	return Buffer.from(text, "latin1");
}
