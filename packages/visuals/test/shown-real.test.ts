// The same with a real model that is simply asked to show something, on the sign-in of whoever runs it: skipped unless
// VISUALS_REAL=1, as it uses their plan. VISUALS_MODEL names another than the smallest, VISUALS_SHOTS keeps screenshots.
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, withTicks } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, ids, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { make } from "../../claude-agent/test/pi.ts";
import { shop } from "./shown-world.ts";

const MODEL = process.env.VISUALS_MODEL ?? "claude-haiku-4-5";
const ASKED = [
	"Show me a screenshot of the cart as it is now, it's after.png.",
	"And how was it before? Show me both.",
	`Write a small page hello.html: a greeting in large letters on a coloured ground. Take a screenshot of it at phone size with ${process.env.CHROMIUM_BIN} (it is headless; --screenshot=<file> --window-size=390,844) and show me what you built, with a sentence before and after the picture. The screenshot shouldn't stay in my project.`,
	"There is a film of paying, pay.mp4. Can I see it?",
];

it(
	"is shown by a model that is only asked",
	{ skip: BROWSER_SKIP || process.env.VISUALS_REAL !== "1", timeout: 280_000 },
	async ({ signal }) => {
		const w = await shop(PHONE, () => ["-"], signal, ["claude-agent"]);
		const left = new Set<string>();
		try {
			const provider = await make(w.server, w.opened.as);
			await w.server.host.root(async (ctx) => {
				const agent = withTicks(await w.agent(ctx), "configure");
				const model = { provider: provider as never, model: ids.model(MODEL), thinking: "low" } as const;
				await agent?.setModel({ model }, ctx);
			}, context);
			await w.show();
			for (const [nth, text] of ASKED.entries()) {
				// Every place a paragraph stood at in its answer, each in turn.
				await w.browser.evaluate(`(() => {
					cancelAnimationFrame(window.looking);
					window.stood = {};
					const look = () => {
						const answer = [...document.querySelectorAll("[data-transcript-answer]")].at(-1);
						for (const one of answer?.querySelectorAll("p") ?? []) {
							const all = (window.stood[one.textContent.slice(0, 24)] ??= []);
							const top = Math.round(one.getBoundingClientRect().top - answer.getBoundingClientRect().top);
							if (all.at(-1) !== top) all.push(top);
						}
						window.looking = requestAnimationFrame(look);
					};
					look();
				})()`);
				await w.say(text);
				await new Promise((next) => setTimeout(next, 1_500));
				const last = await w.answer();
				// What it keeps in Pi's uploads on this machine goes with the test.
				const kept = last.match(new RegExp(`\`(/[^\`]*/${w.session})/`))?.[1];
				if (kept !== undefined) left.add(kept);
				console.log(`\n> ${text}\n${last}`);
				await w.shot(`real-${nth}`);
				const kinds = await w.browser.evaluate(
					`[...document.querySelectorAll("[data-tung-shown]")].map((one) => [one.dataset.tungShown, one.innerText, one.querySelectorAll('[data-tung-shot=""]').length])`,
				);
				console.log(JSON.stringify(kinds), await w.files());
				console.log(JSON.stringify(await w.browser.evaluate("window.stood")));
			}
			const shown = `[...document.querySelectorAll("[data-tung-shown=there]")].length`;
			assert.equal(await w.browser.evaluate(shown), ASKED.length, "one for each thing asked");
			assert.deepEqual(w.browser.errors, []);
		} finally {
			await w.close();
			for (const folder of left) await rm(folder, { recursive: true, force: true });
		}
	},
);
