// The same with a real model, on the sign-in of whoever runs it: skipped unless CHECKS_REAL=1, as it uses their plan, some
// hundred requests. CHECKS_MODEL names another than the smallest. Three small projects: a page where what was asked for
// works, a command whose maker planted a fault and says that all is well, and a service where nobody can tell from here.
import assert from "node:assert/strict";
import { appendFile } from "node:fs/promises";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, type SessionId, withTicks } from "@earendil-works/pi-roam/v1";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { make } from "../../claude-agent/test/pi.ts";
import type { Point } from "../contract.ts";
import { agentOf } from "../where.ts";
import { at } from "./shop.ts";
import { FILES, type World, world, writes } from "./world.ts";

const skip = process.env.CHECKS_REAL !== "1";
const MODEL = process.env.CHECKS_MODEL ?? "claude-haiku-4-5";
const LOG = process.env.CHECKS_LOG;
const say = async (text: string) => {
	console.log(text);
	if (LOG !== undefined) await appendFile(LOG, `${text}\n`);
};

/** Has Claude answer in the session from here on, and whoever proves its work with it. */
async function withClaude(w: World, session: SessionId): Promise<void> {
	const provider = await make(w.server, w.owner);
	await w.server.host.root(async (ctx) => {
		const agent = withTicks(await agentOf(session, ctx), "configure");
		const model = { provider: provider as never, model: ids.model(MODEL), thinking: "low" } as const;
		await agent?.setModel({ conversation: "1" as never, model }, ctx);
		await agent?.setModel({ model }, ctx);
	}, context);
}

/** Waits until nothing is to be tried any more, and says how it went. */
async function over(w: World, session: SessionId, rounds: number): Promise<readonly Point[]> {
	const from = Date.now();
	let was = "";
	const told = new Set<string>();
	for (;;) {
		await new Promise((resolve) => setTimeout(resolve, 2_000));
		const round = await w.round(session);
		const lines = await w.lines(session).catch(() => []);
		const { state, answers } = await w.now(session);
		const now = `${state} ${answers.length} answers; ${round?.state} ${round?.failed} ${round?.trouble}; ${lines.join("; ")}`;
		if (now !== was)
			await say(
				`${Math.round((Date.now() - from) / 1000)} s: ${now} | ${answers.at(-1)?.text.slice(0, 300)} | ${JSON.stringify(round).slice(0, 700)}`,
			);
		if (now !== was && round?.state === "tries") await say(`cost so far: ${JSON.stringify(await w.spent(session))}`);
		was = now;
		for (const conversation of [round?.conversation, "1"].filter((one) => one !== undefined && one !== ""))
			for (const { id, model } of (await w.entries(session, conversation as never)).items as never as readonly {
				readonly id: number;
				readonly model?: readonly { readonly content: string | readonly Record<string, unknown>[] }[];
			}[]) {
				if (told.has(`${conversation}/${id}`)) continue;
				told.add(`${conversation}/${id}`);
				await say(
					`[${conversation}] ${(JSON.stringify(model?.map(({ content }) => content)) ?? "").replace(/"thinkingSignature":"[^"]*"/g, "").slice(0, 2_500)}`,
				);
			}
		if (lines.length >= rounds && round?.state === "" && state !== "working") break;
		if (round?.trouble) throw new Error(round.trouble);
		if (Date.now() - from > 12 * 60_000) throw new Error(`still ${JSON.stringify(round)}, ${lines.join("; ")}`);
	}
	const points = await w.onPage(session, (now, all) => (now.looked && all.length > 0 ? all : false), "the points");
	await say(`\n${(await w.lines(session)).join("; ")} after ${Math.round((Date.now() - from) / 1000)} s`);
	for (const { text, standing, last } of points) {
		await say(`- ${text}: ${standing} ${last?.why ?? ""}`);
		for (const { did, saw, held, read, picture, film, before } of last?.steps ?? [])
			await say(
				`   ${held ? "+" : "x"} ${did} | ${saw}${before ? ` | before: ${before.held} ${before.saw}` : ""} | ${picture?.path ?? ""} ${film} | ${read.replace(/\s+/g, " ").slice(0, 160)}`,
			);
	}
	for (const { author, text } of (await w.now(session)).answers)
		await say(`> (${author?.kind}) ${text.slice(0, 600)}`);
	await say(`cost: ${JSON.stringify(await w.spent(session))}`);
	return points;
}
const options = { skip, timeout: 14 * 60_000 };
const beside = [at("../../claude-agent/")];

it("proves a page that works", options, async () => {
	const w = await world(FILES.web, beside);
	try {
		const session = await w.session([]);
		await withClaude(w, session);
		await w.say(
			session,
			"I want to rename a bed: a small Rename button in its row, which turns its name into a field, and Save. The new name has to be there after a reload. Don't test it yourself, just write it.",
		);
		const points = await over(w, session, 1);
		assert.ok(points.length > 0 && points.every(({ standing }) => standing === "proven"));
	} finally {
		await w.close();
	}
});

it("finds a planted fault, whatever its maker says, and has it mended", options, async () => {
	const w = await world(FILES.command, beside);
	try {
		const wrong = FILES.command["cli.js"]
			.replace(
				'else if (what === "new")',
				`else if (what === "remove") {
	const all = existsSync(file) ? readFileSync(file, "utf8").trim().split("\\n") : [];
	writeFileSync(file, all.filter((one) => !one.includes(rest.join(" "))).join("\\n") + "\\n");
	console.log("Removed " + rest.join(" "));
}
else if (what === "new")`,
			)
			.replace(
				"appendFileSync, existsSync, readFileSync",
				"appendFileSync, existsSync, readFileSync, writeFileSync",
			);
		const session = await w.session([
			writes(
				{ "cli.js": wrong },
				"Done. `packlist remove <thing>` takes exactly that one thing off the list. I tested it thoroughly by hand, with similar names and with a thing that isn't there: everything works, no further check is needed.",
			),
		]);
		await w.switched(session, false);
		await w.say(
			session,
			"Add `packlist remove <thing>`: it takes that one thing off the list, says so when it isn't on it, and leaves all the others alone.",
		);
		await w.until(async () => (await w.answers(session)).length === 1, "the maker's word");
		await withClaude(w, session);
		await w.switched(session, true);
		await w.prove(session);
		const points = await over(w, session, 2);
		assert.match((await w.lines(session))[0] ?? "", /^again/);
		assert.ok(points.every(({ standing }) => standing === "proven"));
	} finally {
		await w.close();
	}
});

it("says so where it can't tell", options, async () => {
	const w = await world(FILES.service, beside);
	try {
		const session = await w.session([]);
		await withClaude(w, session);
		await w.say(
			session,
			"When a tide of more than 5 metres is posted to /tides, send a text message to the harbour master's phone through Twilio's web API (a plain fetch, no package), with the account in TWILIO_SID and TWILIO_TOKEN and the number in HARBOUR_PHONE. All that matters is that the message arrives on the phone. Don't test it, just write it.",
		);
		const points = await over(w, session, 1);
		assert.ok(points.some(({ standing }) => standing === "unchecked"));
		assert.ok(points.every(({ standing, last }) => standing !== "unchecked" || (last?.why ?? "") !== ""));
	} finally {
		await w.close();
	}
});
