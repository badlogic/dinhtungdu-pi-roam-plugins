// A topic kept in the learner's own notes: the tutor writes the note with the real `markup` command in a notes folder of
// the test's, the learner answers in the file, and the lesson goes on from it. Skipped as browser.test.ts, and without
// `markup`.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";

// Read as the plugin loads: a test doesn't wait as long as a person thinks.
process.env.TUTOR_NOTE_LOOK_MS = "300";
process.env.TUTOR_NOTE_QUIET_MS = "1500";

import { BACKGROUND_CONTEXT as context, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	callAnswer,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import { TutorApp } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const REPLIES = fileURLToPath(new URL("../../replies/", import.meta.url));
const MARKUP = join(homedir(), ".local/bin/markup");

const press = (text: string) =>
	`(() => { const b = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled); b?.click(); return b !== undefined; })()`;
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;

const FIRST = "Your payment API calls a slow email service. What breaks first?";
const NEXT = "The queue is full. Now what?";

function hasMarkup(): boolean {
	try {
		execFileSync(MARKUP, ["--help"], { stdio: "ignore" });
		return true;
	} catch {
		return false;
	}
}

it(
	"keeps a topic in the learner's notes and goes on from an answer written there",
	{
		skip: BROWSER_SKIP || (!hasMarkup() && "no markup command"),
	},
	async () => {
		const vault = await realpath(await mkdtemp(join(tmpdir(), "tutor-notes-")));
		await mkdir(join(vault, ".markup"));
		const file = join(vault, "System design.md");
		const page = await openPage(
			{
				plugins: [ROOT, REPLIES, TEST_MODEL_PROVIDER],
				leaveOut: ["onboarding"],
				as: owner,
				viewport: PHONE,
				colorScheme: "dark",
			},
			context,
		);
		const { browser, server } = page;
		const shot = async (name: string) => {
			await new Promise((resolve) => setTimeout(resolve, 1_200));
			if (process.env.TUTOR_SHOTS !== undefined)
				await browser.screenshot(join(process.env.TUTOR_SHOTS, `${name}.png`));
		};
		try {
			await page.open(`/?app=${TutorApp}`);
			await browser.wait(press("Set up Tutor"));
			await browser.wait(press("New topic"));
			await browser.type('input[aria-label="What do you want to learn?"]', "System design");
			await browser.wait(press("Start"));
			await browser.wait(says("The tutor splits the topic"));
			const [, space, topic] =
				/\/w\/(?:[^/]+\/)*([^/?]+)\/t\/([^/?]+)/.exec(await browser.evaluate<string>("location.pathname")) ?? [];
			const workspace = space as WorkspaceId;

			// The tutor's part, scripted: what a model does with the instructions it gets.
			const head = `const topic = ${JSON.stringify(topic)}; const T = "tung__tutor__topic__"; const file = ${JSON.stringify(file)};
			const markup = async (args, text) => {
				const command = ${JSON.stringify(`"${MARKUP}" `)} + args + ${JSON.stringify(` --vault "${vault}"`)} + (text === undefined ? "" : " --text - <<'EOF'\\n" + text + "\\nEOF");
				const { exitCode, output } = await tools.bash({ command });
				if (exitCode !== 0) throw new Error(command + output);
			};`;
			const body = `Goal: design things that don't fall over.\n\n## Slow work\nPut it in a queue, answer first.\n\n> [!question] ${FIRST}\n`;
			const keep = `${head}
			await tools[T + "plan"]({ topic, skills: ["Queues", "Caches"] });
			const answer = { skill: "Queues", purpose: "diagnostic", tests: 2, question: "Q", answer: "Put it in a queue", grade: "correct", help: "none", why: "W" };
			for (let i = 0; i < 3; i++) await tools[T + "record"]({ topic, answer });
			await tools[T + "place"]({ topic });
			let early = ""; try { await tools[T + "ask"]({ topic, note: file, question: ${JSON.stringify(FIRST)} }); } catch (error) { early = String(error); }
			if (!early.includes("There is no note")) throw new Error("asked too early: " + early);
			await markup('create "System design"', ${JSON.stringify(body)});
			await tools[T + "ask"]({ topic, note: file, question: ${JSON.stringify(FIRST)} });
			const read = await tools[T + "read"]({ topic });
			if (!read.keeping.includes('"System design"')) throw new Error("no keeping");`;
			const goOn = `${head}
			await tools[T + "record"]({ topic, answer: { skill: "Queues", purpose: "practice", tests: 4, question: ${JSON.stringify(FIRST)}, answer: "The API waits", grade: "correct", help: "none", why: "Saw the coupling." } });
			await markup(${JSON.stringify(`edit "System design" --find '${FIRST}' --replace '${NEXT}'`)});
			await tools[T + "ask"]({ topic, note: file, question: ${JSON.stringify(NEXT)} });`;
			const script = [
				callAnswer("codemode", { code: keep }),
				"It's in your notes.",
				callAnswer("codemode", { code: goOn }),
				"Exactly. The next one is in your note.",
			];
			const provider = await testModelProvider(server, { workspace, by: page.as, script }, context);
			await server.host.root(async (ctx) => {
				const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
				const input = { defaults: { model, location: null, shared: true, opensWith: null } };
				const by = { kind: "person", person: page.as.person } as const;
				await makeThing(
					await ctx.get(Things, {}),
					SessionDefaultsKind,
					{ workspace, name: "Session defaults", input, by },
					ctx,
				);
			}, context);

			await browser.wait(press("Keep in my notes"));
			await browser.wait(says("It's in your notes."));
			await shot("note-kept");
			const made = await readFile(file, "utf8");
			assert.ok(made.includes(FIRST) && made.includes("## Slow work"), made);

			// Away from Pi: the learner writes under the question, in two goes.
			await writeFile(file, `${made.trimEnd()}\n\nThe API waits for the email`);
			await new Promise((resolve) => setTimeout(resolve, 900));
			assert.equal(await browser.evaluate(says("Answered in your note")), false, "still writing");
			await writeFile(file, `${made.trimEnd()}\n\nThe API waits for the email, so every checkout is slow.\n`);
			await browser.wait(`document.querySelectorAll("[data-tutor-from-note]").length === 1`);
			await browser.wait(says("The API waits for the email, so every checkout is slow."));
			await browser.wait(says("The next one is in your note."));
			await shot("note-answered");
			const after = await readFile(file, "utf8");
			assert.ok(after.includes(NEXT) && after.includes("every checkout is slow"), "the learner's words stay");

			// The learning record is beside the notes, and the same answer isn't told twice.
			const record = JSON.parse(await readFile(join(vault, ".agents/learning/System design.json"), "utf8"));
			assert.equal(record.answers.length, 4);
			assert.equal(record.answers[3].why, "Saw the coupling.");
			await new Promise((resolve) => setTimeout(resolve, 3_000));
			assert.equal(await browser.evaluate(`document.querySelectorAll("[data-tutor-from-note]").length`), 1);

			await browser.click("[data-tutor-bar] span a");
			await browser.wait(says("In your notes: System design"));
			await shot("note-topic");
			assert.deepEqual(browser.errors, []);
		} finally {
			await page.close(context);
			await rm(vault, { recursive: true, force: true });
		}
	},
);
