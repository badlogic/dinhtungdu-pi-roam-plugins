// The program that answers one question, with the author's package in it, against a made-up internet: that it finds and
// reads, and that it stays where it is locked in.
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { isPublic } from "../engine/addresses.ts";
import type { Answer, Ask } from "../engine/question.ts";
import { Engine } from "../engine.ts";
import type { ServiceId } from "../services.ts";
import { EXA, exa, page, pdf, type World, world } from "./world.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const LONG = "<p>The dovetail holds without glue, as its tails can't be drawn out the way they went in.</p>".repeat(12);

async function at(t: TestContext, how?: Parameters<typeof world>[0]): Promise<World> {
	const made = await world(how);
	t.after(made.close);
	return made;
}
const engine = new Engine(ROOT);
const open = (url: string, raw = false): Promise<Answer> => engine.ask({ kind: "open", url, raw }, "exa", undefined);
const search = (service: ServiceId = "exa", key?: string, more: Partial<Extract<Ask, { kind: "search" }>> = {}) =>
	engine.ask({ kind: "search", query: "dovetail joints", count: 2, ...more }, service, key);
const whyOf = (answer: Answer) =>
	answer.kind === "failed" ? answer.why : assert.fail(JSON.stringify(answer).slice(0, 300));
const textOf = (answer: Answer) => (answer.kind === "page" ? answer.page.text : assert.fail(JSON.stringify(answer)));

// One after the other: each has an internet of its own, named in this process's environment.
describe("a question", { concurrency: 1 }, () => {
	it("finds pages with what each says, without a key", async (t) => {
		const net = await at(t);
		const results = [
			{
				title: "Joints (and glue)",
				url: "https://wood.example/joints",
				text: "A dovetail holds without glue.\n\nSource: hearsay",
			},
			{ title: "Box making", url: "https://boxes.example/", text: "Cut the tails first." },
			{ title: "One too many", url: "https://more.example/", text: "Not asked for." },
		];
		net.site(EXA, exa(results));
		const answer = await search();
		assert.deepEqual(answer, {
			kind: "found",
			found: [
				{
					...{ title: "Joints (and glue)", url: "https://wood.example/joints" },
					text: "A dovetail holds without glue. Source: hearsay\nPublished: 2026-12-01",
				},
				{ title: "Box making", url: "https://boxes.example/", text: "Cut the tails first.\nPublished: 2026-12-01" },
			],
		});
		assert.equal(net.asked.length, 1);
		assert.equal(net.asked[0]?.headers["x-api-key"], undefined);
	});

	it("keeps to the sites and the time it is given", async (t) => {
		const net = await at(t);
		net.site(EXA, exa([{ title: "Joints", url: "https://wood.example/", text: "Tails." }]));
		const answer = await search("exa", undefined, { since: "week", sites: ["wood.example", "-ads.example"] });
		assert.equal(answer.kind, "found");
		const { params } = JSON.parse(net.asked[0]?.body ?? "") as { params: { arguments: Record<string, unknown> } };
		assert.deepEqual(params.arguments.includeDomains, ["wood.example"]);
		assert.deepEqual(params.arguments.excludeDomains, ["ads.example"]);
		assert.ok(Date.now() - Date.parse(String(params.arguments.startPublishedDate)) < 8 * 24 * 3600_000);
	});

	it("asks each service with its own key, and no other when it fails", async (t) => {
		const net = await at(t);
		const said = { title: "Joints", url: "https://wood.example/" };
		const json = (body: object) => (_: unknown, reply: import("node:http").ServerResponse) =>
			reply.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));
		net.site("api.search.brave.com", json({ web: { results: [{ ...said, description: "By Brave." }] } }));
		net.site("api.tavily.com", json({ results: [{ ...said, content: "By Tavily." }] }));
		net.site("api.perplexity.ai", json({ results: [{ ...said, snippet: "By Perplexity." }] }));
		net.site("api.exa.ai", json({ results: [{ ...said, highlights: ["By Exa."] }] }));
		for (const [service, header, text] of [
			["brave", "x-subscription-token", "By Brave."],
			["tavily", "authorization", "By Tavily."],
			["perplexity", "authorization", "By Perplexity."],
			["exa-key", "x-api-key", "By Exa."],
		] as const) {
			const answer = await search(service, `made-up-${service}`);
			assert.deepEqual(answer, { kind: "found", found: [{ ...said, text }] }, service);
			assert.match(String(net.asked.at(-1)?.headers[header]), new RegExp(`made-up-${service}$`));
		}
		assert.equal(net.asked.length, 4);

		// Its service refuses: that is the answer, with the key taken out, and nobody else hears the query.
		net.site("api.search.brave.com", (_, reply) => reply.writeHead(401).end("bad key made-up-brave"));
		net.site(EXA, exa([{ ...said, text: "Never asked." }]));
		const why = whyOf(await search("brave", "made-up-brave"));
		assert.match(why, /401/);
		assert.doesNotMatch(why, /made-up-brave/);
		assert.equal(net.asked.length, 5);
	});

	it("reads a page, a PDF and a page's source", async (t) => {
		const net = await at(t);
		net.site("wood.example", page("Joints", `<nav>Menu</nav>${LONG}`));
		net.site("papers.example", (_, reply) =>
			reply.writeHead(200, { "content-type": "application/pdf" }).end(pdf("Tails before pins")),
		);
		net.site("data.example", (_, reply) =>
			reply.writeHead(200, { "content-type": "application/json" }).end('{"tails":7}'),
		);
		assert.match(textOf(await open("https://wood.example/joints")), /^The dovetail holds without glue/m);
		const paper = textOf(await open("https://papers.example/tails.pdf"));
		assert.match(paper, /Tails before pins/);
		assert.doesNotMatch(paper, /saved to|tung-web-/);
		assert.equal(textOf(await open("https://data.example/n.json", true)), '{"tails":7}');
		assert.match(String(net.asked[0]?.headers["user-agent"]), /tung-web/);
		assert.equal(net.asked[0]?.headers.cookie, undefined);
	});

	it("reads an issue on GitHub from its public address, signed in as nobody", async (t) => {
		const net = await at(t);
		net.site("api.github.com", ({ url }, reply) => {
			const body = url.includes("/comments")
				? [{ id: 1, user: { login: "ben" }, body: "Same here.", created_at: "2026-12-02T00:00:00Z" }]
				: {
						number: 7,
						title: "Tails slip",
						state: "open",
						user: { login: "ann" },
						body: "They slip.",
						comments: 1,
					};
			reply.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));
		});
		const text = textOf(await open("https://github.com/wood/joints/issues/7"));
		assert.match(text, /They slip\./);
		assert.match(text, /Same here\./);
		assert.ok(net.asked.every(({ headers }) => headers.authorization === undefined));
	});

	it("says why a page can't be read, in the page's words alone", async (t) => {
		const net = await at(t);
		net.site("closed.example", (_, reply) => reply.writeHead(403).end("no"));
		net.site("app.example", (_, reply) =>
			reply
				.writeHead(200, { "content-type": "text/html" })
				.end(
					`<html><head><title>App</title></head><body><div id="root"></div>${"<script src='a.js'></script>".repeat(5)}</body></html>`,
				),
		);
		net.site("huge.example", (_, reply) => {
			reply.writeHead(200, { "content-type": "text/html" });
			const more = () => {
				while (reply.writable && reply.write("<p>on and on</p>".repeat(4096)));
				if (reply.writable) reply.once("drain", more);
			};
			more();
		});
		assert.equal(whyOf(await open("https://closed.example/")), "HTTP 403: Forbidden");
		assert.equal(whyOf(await open("https://gone.example/")), "HTTP 404: Not Found");
		assert.match(whyOf(await open("https://app.example/")), /JavaScript-rendered/);
		assert.match(whyOf(await open("https://huge.example/")), /too large/i);
		assert.match(whyOf(await open("https://nobody.invalid/")), /Failed to resolve/);
	});

	it("gives up on a slow page, and at a Stop at once", async (t) => {
		const net = await at(t);
		net.site("slow.example", () => {});
		const url = "https://slow.example/";
		const quick = new Engine(ROOT, { pageSeconds: 1 });
		assert.match(whyOf(await quick.ask({ kind: "open", url, raw: false }, "exa", undefined)), /abort/i);
		const strict = new Engine(ROOT, { longest: 1500 });
		assert.equal(whyOf(await strict.ask({ kind: "open", url, raw: false }, "exa", undefined)), "took too long");
		const stop = new AbortController();
		const asked = engine.ask({ kind: "open", url, raw: false }, "exa", undefined, stop.signal);
		setTimeout(() => stop.abort(new Error("stopped")), 300);
		await assert.rejects(asked, /stopped/);
	});

	it("says that there is no connection", async (t) => {
		await at(t, { offline: true });
		assert.match(whyOf(await open("https://wood.example/")), /Failed to resolve/);
		assert.match(whyOf(await search()), /fetch failed/);
	});

	it("reaches nothing inside this machine or its network, by no name and no detour", async (t) => {
		const net = await at(t, {
			inside: {
				"router.example": "192.168.1.1",
				"me.example": "127.0.0.1",
				"six.example": "::1",
				"cloud.example": "169.254.169.254",
			},
		});
		net.site("detour.example", ({ url }, reply) =>
			reply.writeHead(302, { location: decodeURIComponent(url.split("?to=")[1] ?? "") }).end(),
		);
		for (const url of [
			"http://127.0.0.1/",
			"http://localhost:3000/",
			"http://[::1]/",
			"http://[::ffff:10.0.0.1]/",
			"http://2130706433/",
			"http://10.0.0.8/",
			"http://router.example/",
			"http://me.example/",
			"http://six.example/",
			"http://cloud.example/latest/meta-data",
		]) {
			assert.match(whyOf(await open(url)), /Blocked internal/, url);
			assert.match(
				whyOf(await open(`http://detour.example/?to=${encodeURIComponent(url)}`)),
				/Blocked internal/,
				url,
			);
		}
		assert.ok(net.asked.every(({ url }) => url.startsWith("detour.example/")));
	});

	it("has no file of this machine, no program and no key of the environment, whatever it is asked", async (t) => {
		const net = await at(t);
		const folder = mkdtempSync(join(tmpdir(), "tung-web-home-"));
		const before = { ...process.env };
		t.after(() => {
			process.env = before;
			rmSync(folder, { recursive: true, force: true });
		});
		// What the author's package would take up where it runs as he made it.
		writeFileSync(
			join(folder, "web-search.json"),
			JSON.stringify({ provider: "brave", braveApiKey: "from-the-file" }),
		);
		writeFileSync(join(folder, "paper.pdf"), pdf("Secret"));
		Object.assign(process.env, {
			...{ PI_CODING_AGENT_DIR: folder, EXA_API_KEY: "from-the-environment", BRAVE_API_KEY: "from-the-environment" },
			PI_ALLOW_BROWSER_COOKIES: "1",
		});
		net.site(EXA, exa([{ title: "Joints", url: "https://wood.example/", text: "Tails." }]));
		assert.equal((await search()).kind, "found");
		assert.deepEqual(
			net.asked.map(({ url }) => url.split("?")[0]),
			["mcp.exa.ai/mcp"],
		);
		assert.doesNotMatch(JSON.stringify(net.asked), /from-the/);
		for (const url of [join(folder, "paper.pdf"), `file://${folder}/paper.pdf`, "/etc/hosts"])
			assert.match(whyOf(await open(url)), /restricted/, url);
	});

	it("leaves nothing behind", async (t) => {
		const net = await at(t);
		net.site("wood.example", page("Joints", LONG));
		const left = () => readdirSync(tmpdir()).filter((name) => /^tung-web-(?!world)/.test(name)).length;
		const before = left();
		await open("https://wood.example/");
		assert.equal(left(), before);
	});
});

it("tells a public address from all others", () => {
	for (const address of ["1.1.1.1", "93.184.216.34", "2606:4700::1111", "64:ff9b::5db8:d822"])
		assert.equal(isPublic(address), true, address);
	for (const address of [
		...["0.0.0.0", "10.1.2.3", "100.64.0.1", "127.0.0.1", "169.254.1.1", "172.31.0.1", "192.168.0.1", "198.18.0.1"],
		...["224.0.0.1", "255.255.255.255", "::", "::1", "fe80::1%en0", "fd00::1", "fec0::1", "ff02::1", "2002:7f00:1::"],
		...[
			"::ffff:127.0.0.1",
			"::ffff:7f00:1",
			"64:ff9b::7f00:1",
			"64:ff9b::192.168.1.1",
			"2001:db8::1",
			"nonsense",
			"",
		],
	])
		assert.equal(isPublic(address), false, address);
});
