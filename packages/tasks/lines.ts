// A line in a project's conversation about what was done with its sessions. It is shown and no more: it wakes no agent.
import { method, obj, Session, SessionId, str, unknown } from "@earendil-works/pi-roam/v1";
import { tasksPlugin } from "./plugin.ts";

/** Served by the conversation's own worker, for the server alone (`lines.worker.ts`). */
export const Lines = tasksPlugin.remote("lines", {
	version: 1,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: {},
	methods: {
		/** `data`: a `Did`. The same `id` again writes nothing. */
		write: method(obj({ id: str({ max: 200 }), data: unknown() })),
	},
});
