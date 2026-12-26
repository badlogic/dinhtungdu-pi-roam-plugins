// The whole of it with Claude, on the sign-in of whoever runs it, as a person sees it: skipped unless PROVE_REAL=1, as it uses
// their plan. A question brings nothing. A page changed with a planted fault is tried by a fresh agent, and mended.
// PROVE_SHOTS=<folder> keeps pictures and what was said, PROVE_MODEL names another than the smallest.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, withTicks } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { inputAuthor } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation, ROOT_MAIN, SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { callAnswer, DESKTOP, openPage, owner, PHONE, TEST_MODEL_PROVIDER } from "@earendil-works/pi-roam/v1/testing";
import { make } from "../../claude-agent/test/pi.ts";
import { FILES, project } from "../../drive/test/projects.ts";
import { sessionIn } from "../../drive/test/sessions.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const SHOTS = process.env.PROVE_SHOTS;
const MODEL = process.env.PROVE_MODEL ?? "claude-haiku-4-5";
const FIELD = "[data-coding-session] [data-message]";

/** The page shows what others plant, by reading the list anew: whoever is writing a new name then loses it. */
const LIVE = FILES.web["page.html"].replace(
	"\nshow();\n",
	"\nshow();\nsetInterval(show, 1500); // What others plant.\n",
);
const PAGE = LIVE.replace(
	"<span></span><button>Remove</button>",
	"<span></span><button>Rename</button><button>Remove</button>",
).replace(
	"row.lastChild.onclick",
	`row.children[1].onclick = () => {
			const field = document.createElement("input");
			field.value = bed.name;
			field.ariaLabel = "New name";
			row.firstChild.replaceChildren(field);
			row.children[1].textContent = "Save";
			row.children[1].onclick = async () => {
				await fetch("/api/beds/" + bed.id, { method: "PATCH", body: JSON.stringify({ name: field.value }) });
				show();
			};
		};
		row.lastChild.onclick`,
);
const SERVER = FILES.web["server.js"].replace(
	`	if (request.url === "/api/beds") return`,
	`	if (request.url.startsWith("/api/beds/") && request.method === "PATCH") {
		let body = "";
		for await (const chunk of request) body += chunk;
		db.prepare("UPDATE beds SET name = ? WHERE id = ?").run(JSON.parse(body).name, Number(request.url.slice(10)));
		return response.writeHead(204).end();
	}
	if (request.url === "/api/beds") return`,
);

for (const [name, viewport] of [
	["phone", PHONE],
	["desktop", DESKTOP],
] as const)
	it(
		`has a planted fault found and mended, on a ${name}`,
		{ skip: process.env.PROVE_REAL !== "1", timeout: 14 * 60_000 },
		async () => {
			const plugins = [
				at("../"),
				at("../../drive/"),
				at("../../claude-agent/"),
				...(process.env.PROVE_BARE === "1" ? [] : [at("../../studio/"), at("../../visuals/")]),
				TEST_MODEL_PROVIDER,
			];
			const page = await openPage({ plugins, as: owner, viewport, colorScheme: "light" }, context);
			const { browser, server } = page;
			const folder = await project({ ...FILES.web, "page.html": LIVE });
			const shot = async (what: string) => {
				if (SHOTS === undefined) return;
				await new Promise((resolve) => setTimeout(resolve, 800));
				await browser.screenshot(join(SHOTS, `${name}-${what}.png`));
			};
			try {
				const provider = await make(server, page.as);
				const model = { provider, model: MODEL, thinking: "low" };
				const own = await sessionIn(server, page.as, folder.root, "Rename a bed", [
					"Beans, leeks and squash.",
					callAnswer("codemode", {
						code: `await tools.write({ path: "page.html", content: ${JSON.stringify(PAGE)} });
await tools.write({ path: "server.js", content: ${JSON.stringify(SERVER)} });
await tools.pi__sessions__session__configure(${JSON.stringify({ model })});
return "Written";`,
					}),
				]);
				const answers = () =>
					server.host.root(
						async (ctx) => (await ctx.get(SessionControl, { session: own })).answer({ entries: 100 }, ctx),
						context,
					);
				const entries = async () =>
					(await server.client(page.as, context)).root(async (ctx) => {
						const held = withTicks(
							await ctx.get(AgentConversation, { session: own, conversation: ROOT_MAIN }),
							"read",
						);
						return (await held!.entries({ order: "ascending", limit: 100 }, ctx)).items;
					}, context);
				const prompts = async () =>
					(await entries()).filter((one) => inputAuthor(one as never)?.kind === "plugin").length;
				const say = async (text: string, minutes: number) => {
					const were = (await answers()).answers.length;
					await browser.type(FIELD, text);
					await browser.click("[data-coding-session] [data-composer-send]");
					for (const from = Date.now(); Date.now() - from < minutes * 60_000; ) {
						await new Promise((resolve) => setTimeout(resolve, 500));
						const now = await answers();
						if (now.state === "idle" && now.answers.length > were) return now.answers.at(-1)?.text ?? "";
						if ((await prompts()) > 0 && !asked) {
							asked = true;
							await shot("asked");
						}
					}
					if (SHOTS !== undefined)
						await writeFile(join(SHOTS, `${name}.json`), JSON.stringify(await entries(), null, "\t"));
					throw new Error("it never came to rest");
				};
				let asked = false;
				await page.open(`/?app=${CodingApp}`);
				await browser.wait(`document.querySelector('[data-coding-row="${own}"], [data-composer-send]') !== null`);
				await page.open(`/at/w/${own}?app=${CodingApp}`);
				await browser.wait(`document.querySelector(${JSON.stringify(FIELD)}) !== null`);
				await say("Which plants can I choose?", 1);
				assert.equal(await prompts(), 0, "a question brings nothing");
				await shot("question");
				const last = await say(
					"I want to rename a bed: a Rename button in its row turns the name into a field, and Save keeps it. The new name has to be there after a reload.",
					12,
				);
				await shot("answer");
				if (SHOTS !== undefined) {
					await writeFile(join(SHOTS, `${name}.json`), JSON.stringify(await entries(), null, "\t"));
					await writeFile(join(SHOTS, `${name}.txt`), last);
				}
				assert.equal(await prompts(), 1, "it came once");
				const tried = JSON.stringify(await entries()).split("pi__subagents__tools__spawn({").length - 1;
				assert.ok(tried >= 2, "it was tried, and once more after it was mended");
				assert.notEqual(await readFile(join(folder.root, "page.html"), "utf8"), PAGE, "the fault is mended");
			} finally {
				await page.close(context);
				await folder.gone();
			}
		},
	);
