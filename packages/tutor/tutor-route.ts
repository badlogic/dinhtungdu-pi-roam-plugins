// The Tutor app's piece of the address: nothing (what is focused shows its own view), or a topic's lesson,
// `~lesson/<session>`. The rest is the hosted view's.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { RouteShape } from "@earendil-works/pi-roam/v1/web";

export type TutorPiece = { readonly kind: "view" } | { readonly kind: "lesson"; readonly session: WorkspaceId };

export const VIEW: TutorPiece = { kind: "view" };

const LESSON = "~lesson";

export const TutorRoute: RouteShape<TutorPiece> = {
	parse: ([first, session, ...inner]) => {
		if (first !== LESSON)
			return { value: VIEW, inner: [first, session, ...inner].filter((part) => part !== undefined) };
		// Typed into an address it may name anything: the server decides what the reader may open.
		return session === undefined ? undefined : { value: { kind: "lesson", session: session as WorkspaceId }, inner };
	},
	format: (piece) => (piece.kind === "lesson" ? [LESSON, piece.session] : []),
};
