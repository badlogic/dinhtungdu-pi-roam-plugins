// A line in a conversation about what was done with its project's sessions, as Tasks wrote them once.
import { method, obj, plugin, Session, SessionId, str, unknown } from "@earendil-works/pi-roam/v1";

/** Served by the conversation's own worker, for the server alone (`worker.ts`). */
export const Lines = plugin("test.old-lines").remote("lines", {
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
