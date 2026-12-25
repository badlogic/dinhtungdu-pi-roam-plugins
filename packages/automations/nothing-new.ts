// How a quiet run ends when it has nothing to say: its agent calls a tool, and the run is over after that step, without an
// answer (`hush.ts`). Refused, so that it answers as usual, where the turn isn't a quiet automation's alone: a person
// wrote meanwhile, say.
import { invalid, lit, obj, sessionOf } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { type ConversationId, type Cursor, chord, type EntryId, type Tx } from "@earendil-works/pi-roam/v1/worker";
import { answered, defineTool, type SessionObjects } from "@earendil-works/pi-roam/v1/worker/harness";
import { type AutomationId, Beside } from "./contract.ts";
import { hushOf } from "./hush.ts";
import { automationsPlugin } from "./plugin.ts";
import { quietOnes } from "./quiet.ts";
import { NOTHING_NEW } from "./said.ts";

export const hush = hushOf(automationsPlugin);

export function nothingNew(here: SessionObjects["here"]) {
	return defineTool({
		name: NOTHING_NEW,
		description:
			"Ends a quiet automation's run that found nothing new for the person: no answer is written, and nobody is told of the run. Only where the run's message says it is quiet, as the last step, and never when something went wrong.",
		parameters: obj({}),
		structuredOutputSchema: obj({ ends: lit("after this step") }),
		scope: "main",
		// The same run says the same thing again.
		replay: "safe",
		execute: async (_args, api, context) => {
			const asked = await hush.asked(api, quietOnes, context);
			if (asked === undefined)
				throw invalid("args", "automations: this turn is not a quiet automation's alone: answer as usual");
			const { run, says: runs } = asked;
			const after = await api.commit((tx) => answerBefore(run, api.conversationId, tx), context);
			const session = sessionOf(here.info.value.workspace);
			const place = { conversation: conversationKey(api.conversationId), entry: run, after };
			const noted = await chord(async (ctx) => {
				const beside = await ctx.get(Beside, { session });
				const all = await Promise.all(
					runs.map(({ thing, id }) => beside.nothingNew({ thing: thing as AutomationId, id, place }, ctx)),
				);
				return all.every((one) => one.noted);
			}, context);
			if (!noted) throw invalid("args", "automations: this automation is not quiet any more: answer as usual");
			await hush.end(api, run, context);
			return answered({ ends: "after this step" as const });
		},
	});
}

/** The last answer before `first`. A quiet run with nothing new has none, so it is what the chat shows last. */
async function answerBefore(first: EntryId, conversationId: ConversationId, tx: Tx): Promise<EntryId | null> {
	let cursor: Cursor | undefined;
	do {
		const page = await tx.scanEntries({ conversationId, maxEntryId: first, order: "descending" }, 100, cursor);
		for (const { id, model } of page.items) {
			const said = model?.[0];
			if (said?.role !== "assistant" || said.stopReason !== "stop") continue;
			if (said.content.some((part) => part.type === "text" && part.text.trim() !== "")) return id;
		}
		cursor = page.next;
	} while (cursor !== undefined);
	return null;
}
