// The questions of a project only its person can answer, from being asked to being built on: they are kept, their requests of
// Pi's own follow them, and an answer reaches who asked. The rules are in `decisions.ts`.
import {
	BACKGROUND_CONTEXT,
	type Ctx,
	type Implementation,
	type PiRoamPrincipal,
	type Reference,
	reportError,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { Asked } from "./asked.ts";
import { askerOf } from "./asker.ts";
import type { Crew } from "./crew.ts";
import {
	asked,
	canChange,
	decisionOf,
	gone,
	isOpen as isAsked,
	kept as keptOf,
	LEAD,
	openOf,
	withChange,
} from "./decisions.ts";
import { delivered } from "./deliver.ts";
import type { Desk, Said } from "./desk.ts";
import { DecidedEntry } from "./entries.ts";
import { printOf } from "./repository.ts";
import { changed, moved, RuleError } from "./rules.ts";
import { decided } from "./said.ts";
import type { Decision } from "./shapes.ts";
import type { Stored } from "./stored.ts";

type Server = Ctx<PiRoamPrincipal>;

export function questionsOf(
	{ list, now, stored, update, inTurn, asServer, runtime, mine, tell, awake, spot }: Desk,
	{
		requests,
		heard,
		working,
		report,
		goesOn,
	}: {
		readonly requests: Reference<typeof Asked>;
		/** A person had a word about the work. */
		readonly heard: (ctx: Server) => Promise<unknown>;
		/** Piece `id` is at work again. */
		readonly working: (id: number, ctx: Server) => Promise<void>;
		/** The conversation hears of piece `id`. */
		readonly report: (id: number, ctx: Server) => Promise<void>;
		/** The work of `workspace` goes on, behind the caller's answer. */
		readonly goesOn: (workspace: WorkspaceId) => void;
	},
) {
	const onDecisions = (change: (all: readonly Decision[]) => Decision[], ctx: Ctx<PiRoamPrincipal>) =>
		stored.update((value: Stored) => ({ ...value, decisions: change(value.decisions) }), ctx);
	const onDecision = (id: number, change: Partial<Decision>, ctx: Ctx<PiRoamPrincipal>) =>
		onDecisions((all) => withChange(all, id, change), ctx);
	/** The first question piece `id` waits on. */
	const waitsOn = (id: number) => openOf(now().decisions).find(({ task }) => task === id);
	/** Piece `id` waits on the person, with the question it asked first. */
	const asksOn = async (id: number, ctx: Ctx<PiRoamPrincipal>) => {
		const first = waitsOn(id);
		if (first === undefined) return;
		const { question, options } = first;
		await update(
			(tasks) => changed(moved(tasks, id, "needs", question, Date.now()), id, { options: [...options] }),
			ctx,
		);
	};
	/** Takes requests out of the Inbox, behind the caller's answer: whoever asked may have to be woken for it. */
	const withdraw = (those: readonly Decision[]) => {
		for (const { session, request } of those) {
			if (request === "") continue;
			void runtime.value.host
				.root(
					async (ctx) => void (await (await askerOf(session, ctx)).withdraw({ request }, ctx)),
					BACKGROUND_CONTEXT,
				)
				.catch((error: unknown) => reportError("tasks: taking a question out of the Inbox", error));
		}
	};
	/** Closes the questions whose piece came to an end, and what a finished one was told is built on. */
	const sweep = async (ctx: Ctx<PiRoamPrincipal>) => {
		const { decisions, tasks } = now();
		const [closed, built] = [gone(decisions, tasks), keptOf(decisions, tasks)];
		if (closed.length + built.length === 0) return;
		const [over, on] = [new Set(closed.map(({ id }) => id)), new Set(built.map(({ id }) => id))];
		await onDecisions(
			(all) =>
				all.map((one) =>
					over.has(one.id) ? { ...one, state: "closed" } : on.has(one.id) ? { ...one, built: true } : one,
				),
			ctx,
		);
		withdraw(closed);
	};
	/** The files as `session` has them now; `""` where nothing can tell. */
	const printed = async (session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) => {
		const at = await spot(session, ctx);
		return at === undefined ? "" : printOf(at, ctx).catch(() => "");
	};
	/** Notes which answers something was built on: the files of the session that got them changed. */
	const lookBack = async (ctx: Ctx<PiRoamPrincipal>, only?: number) => {
		const those = now().decisions.filter(
			(one) => canChange(one) && one.task !== LEAD && (only === undefined || one.id === only),
		);
		for (const { id, session, print } of those) {
			const files = await printed(session, ctx);
			if (print === "" || files !== print) await onDecision(id, { built: true }, ctx);
		}
	};
	/** Has the answer reach who asked, and keeps it. A second one takes the first one's place. */
	const answered = async (
		workspace: WorkspaceId,
		{ id, task, session, question, answers, request, state, answer: before }: Decision,
		answer: string,
		by: Said,
		ctx: Ctx<PiRoamPrincipal>,
	) => {
		if (by !== null) await heard(ctx);
		const text = decided({ question, answer, before: state === "open" ? null : before });
		if (task !== LEAD) await awake(workspace, session, ctx);
		const [print] = await Promise.all([
			task === LEAD ? "" : printed(session, ctx),
			asServer(
				(server) =>
					delivered(
						session,
						"now",
						// The same answer after a crash is the same message.
						(whenBusy) =>
							tell(session, text, `decision:${id}:${answers + 1}`, ctx, {
								by,
								whenBusy,
								// Its card is there and says it.
								...(request === ""
									? {}
									: { entry: { kind: DecidedEntry.kind, data: { decision: id, question, answer } } }),
							}),
						server,
					),
				ctx,
			),
		]);
		await onDecision(
			id,
			{
				state: answer === "" ? "left" : "answered",
				answer,
				answers: answers + 1,
				print,
				built: task !== LEAD && print === "",
				told: true,
				else: false,
			},
			ctx,
		);
		if (task !== LEAD) await working(task, ctx);
		goesOn(workspace);
	};
	/** What the sessions and the page do about them, as `Crew` has it. */
	const members: Pick<
		Implementation<typeof Crew, Server>,
		"need" | "asked" | "decide" | "settled" | "other" | "acted" | "find"
	> = {
		need: ({ task, session, question, options, because, unanswered }, ctx) =>
			inTurn(async () => {
				if (task !== LEAD && mine(task, session) === undefined)
					throw new RuleError("This session does that piece no longer.");
				const given = {
					task,
					session: session as string as WorkspaceId,
					question,
					options,
					because,
					unanswered,
				};
				const next = asked(now().decisions, given, Date.now());
				await onDecisions(() => next.decisions, ctx);
				withdraw(next.replaced);
				return next.id;
			}),
		asked: ({ workspace, decision, session, request }, ctx) =>
			inTurn(async () => {
				const { task, state, session: by } = decisionOf(now().decisions, decision);
				if ((by as string) !== session || state !== "open") return null;
				if (request === "") {
					await onDecision(decision, { state: "closed" }, ctx);
					return null;
				}
				// The conversation has its own as Pi puts it there.
				await onDecision(decision, { request, told: task === LEAD }, ctx);
				await requests.put({ request, list, workspace, decision }, ctx);
				if (task !== LEAD) {
					await asksOn(task, ctx);
					await report(task, ctx);
				}
				goesOn(workspace);
				return null;
			}),
		decide: ({ workspace, decision, text, by }, ctx) =>
			inTurn(async () => {
				const words = text.trim();
				const { state, answer } = decisionOf(now().decisions, decision);
				// Said twice, or heard from its request already.
				if (state === "answered" && answer === words) return null;
				if (state !== "open") await lookBack(ctx, decision);
				const one = decisionOf(now().decisions, decision);
				if (one.state === "closed")
					throw new RuleError("That is no longer open: its work went on or was put away.");
				if (one.state !== "open" && !canChange(one))
					throw new RuleError("The first answer was built on already. Say in the chat what should change.");
				await answered(workspace, one, words, by, ctx);
				// Said in words: its request still waits in the Inbox.
				if (one.state === "open") withdraw([one]);
				return null;
			}),
		settled: ({ workspace, decision, how, text, by }, ctx) =>
			inTurn(async () => {
				const one = now().decisions.find(({ id }) => id === decision);
				// Answered on its card: that is how it came to be settled.
				if (one === undefined || !isAsked(one)) return null;
				if (how === "closed") await onDecision(decision, { state: "closed" }, ctx);
				else await answered(workspace, one, how === "left" ? "" : text.trim(), by, ctx);
				return null;
			}),
		other: async ({ decision }, ctx) => {
			await onDecisions((all) => all.map((one) => ({ ...one, else: one.id === decision })), ctx);
			return null;
		},
		acted: async ({ session }, ctx) => {
			const isIt = (one: Decision) => canChange(one) && one.task === LEAD && (one.session as string) === session;
			if (now().decisions.some(isIt))
				await onDecisions((all) => all.map((one) => (isIt(one) ? { ...one, built: true } : one)), ctx);
			return null;
		},
		find: async ({ decision, session }, ctx) => {
			const { request, task, at } = decisionOf(now().decisions, decision);
			return asServer(async (server) => (await askerOf(session, server)).find({ request, task, at }, server), ctx);
		},
	};
	return {
		members,
		sweep,
		lookBack,
		waitsOn,
		asksOn,
		/** The conversation has the cards of these. */
		shown: (ids: ReadonlySet<number>, ctx: Server) =>
			onDecisions((all) => all.map((one) => (ids.has(one.id) ? { ...one, told: true } : one)), ctx),
	};
}
