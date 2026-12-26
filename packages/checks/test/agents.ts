// Sessions whose agents say points and prove them, for the tests.
import { mkdtemp, readFile } from "node:fs/promises";
import { join } from "node:path";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { callAnswer, type PagePerson, type TestServer } from "@earendil-works/pi-roam/v1/testing";
import { sessionIn } from "./shop.ts";

export type Call = readonly [tool: "points" | "prove", args: object];
type Answer = Record<string, unknown> & { readonly next: string };
/** A session whose agent makes one call for each message it gets, and what each answered. */
export async function agentIn(
	t: TestServer,
	owner: PagePerson,
	folder: string,
	/** Where its answers are written. */
	into: string,
	calls: readonly Call[],
	name?: string,
) {
	const answers = await mkdtemp(join(into, "answers-"));
	const file = (nth: number) => join(answers, `${nth}.json`);
	const session = await sessionIn(
		t,
		owner,
		folder,
		calls.flatMap(([tool, args], nth) => [
			callAnswer("codemode", {
				code: `const answer = await tools.tung__checks__${tool}(${JSON.stringify(args)}).catch((e) => ({ next: String(e) }));
await tools.write({ path: ${JSON.stringify(file(nth))}, content: JSON.stringify(answer) });`,
			}),
			"Done.",
		]),
		name,
	);
	let sent = 0;
	const next = async (): Promise<Answer> => {
		const nth = sent++;
		await t.host.root(async (ctx) => {
			const control = await ctx.get(SessionControl, { session });
			const author = { kind: "person", person: owner.person, name: "Ann" } as const;
			await control.send({ text: "Go on", author, requestId: crypto.randomUUID() }, ctx);
			for (;;) {
				const { answers, state } = await control.answer({ entries: 100 }, ctx);
				if (state !== "working" && answers.length >= sent) return;
				await new Promise((resolve) => setTimeout(resolve, 50));
			}
		}, context);
		return JSON.parse(await readFile(file(nth), "utf8"));
	};
	return { session, next };
}
