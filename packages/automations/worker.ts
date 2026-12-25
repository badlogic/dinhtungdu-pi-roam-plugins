// The automations' tools on a session's worker: make one, see those of this session and its project, change, pause, run
// and delete them. Each opens the automation for its call, as the session's agents.
import {
	agentTool,
	arr,
	bool,
	type Ctx,
	defineFacet,
	idOf,
	nullable,
	obj,
	opt,
	type PiRoamPrincipal,
	type Static,
	sessionOf,
	str,
	ThingsList,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	getThingWith,
	HarnessPlugins,
	MAKER_NOTE,
	makeAsAgents,
	type SessionObjects,
	thingTools,
	WORKSPACE_FROM,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { AutomationId, AutomationKind, Beside, Change, Limit, Prompt, State, Zone } from "./contract.ts";
import { hush, nothingNew } from "./nothing-new.ts";
import { serveOutcome } from "./outcome.worker.ts";
import { dayIn, timeIn, When } from "./when.ts";

const INSTRUCTIONS = `Prompts that run by themselves, for "every morning", "in an hour" or "each Monday". \`when\` is one of \
\`{ kind: "once", date: "2026-03-29", time: "09:00" }\`, \`{ kind: "daily", time }\`, \`{ kind: "weekly", days: [1, 3], time }\` \
(1 is Monday, 7 Sunday) and \`{ kind: "every", minutes }\` (5 or more). It has 24 runs a day at most \
unless you give another \`limit\`: give one with less than an hour between runs. Times are those of \`zone\` ("Europe/Berlin").

Where one lives is where it runs: in this session (the default), which gets the prompt each time and keeps its context; or with \
\`fresh: true\` in its project, where every run gets a new session. A new session knows nothing of this conversation, so write its \
prompt whole: the goal, where to look, what to answer with. Say back to the person what runs, when first, and where.`;

const FROM = `\`automation\` from ${agentTool(AutomationKind.name, "list")} or a make's answer`;

type Here = SessionObjects["here"];

export default defineFacet((host, self) => {
	serveOutcome(host);
	thingTools(self, AutomationKind, {
		description:
			"Automations: prompts that run by themselves, once, daily, on weekdays or every so often, here or in a new session each time.",
		instructions: INSTRUCTIONS,
		tools: ({ here }) => [
			make(here),
			list(here),
			change(),
			turn("pause"),
			turn("resume"),
			run(),
			remove(),
			nothingNew(here),
		],
	});
	self.contribute(HarnessPlugins, [hush.extension]);
});

/** What a tool says of one: the times also as the clocks of its zone show them. */
const Told = obj({ automation: AutomationId, name: str(), next: nullable(str()), state: State });
const toldOf = (automation: AutomationId, name: string, state: State): Static<typeof Told> => ({
	automation,
	name,
	next: state.due === null ? null : `${dayIn(state.zone, state.due)} ${timeIn(state.zone, state.due)} ${state.zone}`,
	state,
});

function make(here: Here) {
	return defineTool({
		name: "make",
		description:
			"Makes an automation in your session, with `fresh: true` in its project (a new session for each run), or in the project or session " +
			`\`workspace\` (${WORKSPACE_FROM}). \`zone\`: left out, this computer's. \`limit\`: runs a day at most, 24 when left out. \`quiet: true\`: a run that finds nothing new ends without a word; for checks in a session that mostly find nothing (a new session always says what came of it). ` +
			`Answers it with \`next\`, its first run. ${MAKER_NOTE}`,
		parameters: obj({
			name: str({ min: 1, max: 200 }),
			prompt: Prompt,
			when: When,
			zone: opt(Zone),
			fresh: opt(bool()),
			workspace: opt(WorkspaceId),
			limit: opt(Limit),
			quiet: opt(bool()),
		}),
		structuredOutputSchema: Told,
		execute: async ({ name, fresh, workspace, zone, ...given }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const input = { ...given, zone: zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone };
					const automation =
						fresh === true && workspace === undefined
							? await (await ctx.get(Beside, { session: sessionOf(here.info.value.workspace) })).make(
									{ name, input },
									ctx,
								)
							: await makeAsAgents(here, workspace, AutomationKind, { name, input }, ctx);
					return toldOf(automation, name, await stateOf(automation, ctx));
				}, context),
			),
	});
}

const stateOf = async (automation: AutomationId, ctx: Ctx<PiRoamPrincipal>): Promise<State> =>
	(await getThingWith(AutomationKind, automation, "read", ctx)).now.value;

function list(here: Here) {
	return defineTool({
		name: "list",
		description:
			"Lists the automations of your session and of the project it is in: what each does, `next` (`null`: paused or done), the run under way and how the last one went, with its session.",
		parameters: obj({}),
		structuredOutputSchema: obj({ automations: arr(Told) }),
		replay: "safe",
		execute: async (_args, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const { workspace } = here.info.value;
					const listed = await (
						await ctx.get(ThingsList, { workspace, kind: AutomationKind.name, from: "" })
					).list.watch(ctx);
					const { rows } = listed.value;
					await listed.stop();
					const automations: Static<typeof Told>[] = [];
					for (const row of rows) {
						const automation = idOf(AutomationKind, row);
						if (automation !== undefined)
							automations.push(toldOf(automation, row.name, await stateOf(automation, ctx)));
					}
					return { automations };
				}, context),
			),
	});
}

/** Does something with one, and answers how it stands after. */
const Stands = obj({ next: nullable(str()), state: State });
async function acted(
	automation: AutomationId,
	act: (held: Awaited<ReturnType<typeof tended>>, ctx: Ctx<PiRoamPrincipal>) => Promise<unknown>,
	context: Parameters<typeof chord>[1],
) {
	await chord(async (ctx) => act(await tended(automation, ctx), ctx), context);
	// Read anew: a reference just called may still show what was before.
	const state = await chord((ctx) => stateOf(automation, ctx), context);
	return answered({ next: toldOf(automation, "", state).next, state });
}
const tended = (automation: AutomationId, ctx: Ctx<PiRoamPrincipal>) =>
	getThingWith(AutomationKind, automation, "tend", ctx);

function change() {
	return defineTool({
		name: "change",
		description: `Changes what is given of an automation (${FROM}): \`prompt\`, \`when\`, \`zone\`, \`limit\`, \`quiet\`. A new time sets a paused one going.`,
		parameters: obj({ automation: AutomationId, change: Change }),
		structuredOutputSchema: Stands,
		execute: ({ automation, change }, _api, context) =>
			acted(automation, (held, ctx) => held.change(change, ctx), context),
	});
}

function turn(name: "pause" | "resume") {
	return defineTool({
		name,
		description:
			name === "pause"
				? `Pauses an automation (${FROM}); a run under way goes on.`
				: `Sets a paused automation going again (${FROM}), without making up for what it missed.`,
		parameters: obj({ automation: AutomationId }),
		structuredOutputSchema: Stands,
		execute: ({ automation }, _api, context) =>
			acted(automation, (held, ctx) => held.turn({ on: name === "resume" }, ctx), context),
	});
}

function run() {
	return defineTool({
		name: "run",
		description: `Runs an automation once now, besides its times (${FROM}). Refused while it runs, or once it had its runs for the day.`,
		parameters: obj({ automation: AutomationId }),
		structuredOutputSchema: Stands,
		execute: ({ automation }, _api, context) => acted(automation, (held, ctx) => held.run({}, ctx), context),
	});
}

function remove() {
	return defineTool({
		name: "delete",
		description: `Deletes an automation for good (${FROM}). The sessions of its runs stay.`,
		parameters: obj({ automation: AutomationId }),
		structuredOutputSchema: obj({ deleted: bool() }),
		execute: async ({ automation }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					await (await tended(automation, ctx)).remove({}, ctx);
					return { deleted: true };
				}, context),
			),
	});
}
