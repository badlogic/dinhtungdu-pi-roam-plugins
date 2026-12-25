// Which actions may be done in a session now, by what each says of itself (`contract.server.ts`). And Archive's own, which
// is Pi's.
import {
	type Ctx,
	type PiRoamPrincipal,
	type RegistryValue,
	type SessionId,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { ArchiveHolds, SessionAction } from "./contract.server.ts";
import { ARCHIVE } from "./ids.ts";

/** How long an action may take to say whether it fits (ms). */
const PATIENCE = 4_000;

export const archive = (holds: Pick<RegistryValue<readonly ArchiveHolds[]>, "value">): SessionAction => ({
	id: ARCHIVE,
	says: "Puts this session in the Archive, when it is finished. It can be taken out again.",
	ends: true,
	idle: true,
	fits: async (session, server) => {
		const held = await Promise.all(holds.value.map((one) => one.holds(session, server)));
		return !held.includes(true);
	},
});

/** Those of `actions` that fit `session`, asked as the server; for a press also by whether anything works there. */
export async function fittingIn(
	session: SessionId,
	actions: readonly SessionAction[],
	to: "suggest" | "press",
	server: Ctx<PiRoamPrincipal>,
): Promise<SessionAction[]> {
	const late = Promise.withResolvers<boolean>();
	const timer = setTimeout(() => late.resolve(false), PATIENCE);
	try {
		const works = to === "press" && actions.some(({ idle }) => idle) && (await isAtWork(session, server));
		const fit = await Promise.all(
			actions.map((one) =>
				one.idle && works
					? false
					: Promise.race([(async () => one.fits(session, server))().catch(() => false), late.promise]),
			),
		);
		return actions.filter((_one, at) => fit[at]);
	} finally {
		clearTimeout(timer);
	}
}

/** Whether anything works in `session` or waits on a person there. */
async function isAtWork(session: SessionId, server: Ctx<PiRoamPrincipal>): Promise<boolean> {
	const place = await server.get(Workspace, { workspace: session as string as WorkspaceId });
	const activity = await place.activity?.watch(server);
	if (activity === undefined) return false;
	const { attention } = activity.value;
	await activity.stop();
	return attention === "working" || attention === "needs-you";
}
