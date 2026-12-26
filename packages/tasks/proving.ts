// What a project's pieces ask of `tung.checks`, which has finished work proven: that their points be known there, that a piece
// which says it is done be tried in the running app, and how that came out. With that plugin off, or where a project switched
// it off, nothing is proven and nothing waits for it.
import {
	BACKGROUND_CONTEXT,
	type Ctx,
	type PiRoamPrincipal,
	type Reference,
	reportError,
	sessionOf,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { isThere, type PointSeen, Proof } from "./checks.ts";

type Server = Ctx<PiRoamPrincipal>;
type Runtime = Pick<ServerRuntime, "host" | "plugins">;

/** How long it may take to say whether anything is proven here (ms): one that says nothing proves nothing. */
const WITHIN = 10_000;
/** The longest a piece waits for its proof, others' before it among that (ms). */
const LONGEST = 3 * 60 * 60_000;
/** Where it can't answer it is asked again: so often, so far apart (ms). */
const TRIES = 6;
const APART = 5_000;

/** As many points as a session has there. */
const POINTS_MAX = 12;

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const within = <T>(work: Promise<T>, ms: number): Promise<T> => {
	let timer: ReturnType<typeof setTimeout> | undefined;
	return Promise.race([
		work,
		new Promise<never>((_resolve, reject) => {
			timer = setTimeout(() => reject(new Error("tasks: the proof took too long to answer")), ms);
		}),
	]).finally(() => clearTimeout(timer));
};

const asking = <T>({ host }: Runtime, does: (proof: Reference<typeof Proof>, ctx: Server) => Promise<T>): Promise<T> =>
	host.root(async (ctx) => does(await ctx.get(Proof, {}), ctx), BACKGROUND_CONTEXT);

/** Whether what is finished in `session` is proven by itself. */
export async function provesIn(session: WorkspaceId, runtime: Runtime): Promise<boolean> {
	if (!isThere(runtime)) return false;
	try {
		const of = { session: sessionOf(session) };
		return (
			await within(
				asking(runtime, (proof, ctx) => proof.on(of, ctx)),
				WITHIN,
			)
		).on;
	} catch (error) {
		reportError("tasks: whether work is proven", error);
		return false;
	}
}

/** Sees that `points` are among those of `session`, in place of those of `instead`; what else is there stays. */
export async function sayPoints(
	session: WorkspaceId,
	points: readonly string[],
	runtime: Runtime,
	instead: readonly string[] = [],
): Promise<void> {
	if (points.length === 0 || !isThere(runtime)) return;
	const of = { session: sessionOf(session) };
	try {
		await within(
			asking(runtime, async (proof, ctx) => {
				const there = (await proof.points(of, ctx)).points.map(({ text }) => text);
				const all = [...new Set([...points, ...there.filter((one) => !instead.includes(one))])];
				// Also where they are there: they are said for this work, and not only for work before.
				await proof.say({ ...of, points: all.slice(0, POINTS_MAX) }, ctx);
			}),
			WITHIN,
		);
	} catch (error) {
		reportError(`tasks: the points of ${session}`, error);
	}
}

/**
 * The session's agent says it is done. `tries`: it is tried once its turn has ended; `none`: there is nothing to try;
 * `broke`: there may be, and it can't be.
 */
export async function finishedIn(session: WorkspaceId, runtime: Runtime): Promise<"tries" | "none" | "broke"> {
	if (!(await provesIn(session, runtime))) return "none";
	try {
		const of = { session: sessionOf(session) };
		return (await asking(runtime, (proof, ctx) => proof.finished(of, ctx))).proves ? "tries" : "none";
	} catch (error) {
		reportError(`tasks: having ${session} proven`, error);
		return "broke";
	}
}

/** Pi stops, or a plugin is loaded anew: whoever waited begins again once it is there. */
export const isReleased = (error: unknown): boolean =>
	(error as { readonly code?: unknown } | null)?.code === "released";

/** Waits until nobody tries its points any more, and answers how each was found; `undefined`: it came to nothing. */
export async function settledIn(session: WorkspaceId, runtime: Runtime): Promise<readonly PointSeen[] | undefined> {
	const of = { session: sessionOf(session) };
	const from = Date.now();
	for (let nth = 1; ; nth++) {
		try {
			if (!isThere(runtime)) return undefined;
			return (
				await within(
					asking(runtime, (proof, ctx) => proof.settled(of, ctx)),
					LONGEST,
				)
			).points;
		} catch (error) {
			if (isReleased(error)) throw error;
			// After hours it would only be more hours.
			if (nth === TRIES || Date.now() - from >= LONGEST) {
				reportError(`tasks: the proof of ${session}`, error);
				stopProof(session, runtime);
				return undefined;
			}
			await pause(APART);
		}
	}
}

/** Nobody needs to know any more how it comes out. */
export function stopProof(session: WorkspaceId, runtime: Runtime): void {
	if (!isThere(runtime)) return;
	void asking(runtime, (proof, ctx) => proof.stop({ session: sessionOf(session) }, ctx)).catch((error: unknown) =>
		reportError(`tasks: stopping the proof of ${session}`, error),
	);
}
