// The replies on the server: what each person has chosen for their sessions, and what a session's worker asks of it.
import {
	allow,
	constant,
	defineFacet,
	deny,
	invalid,
	type PiRoamPrincipal,
	type SessionId,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { CHOICES_MAX, Choices, isWanted, offFor, serveChoices } from "./choices.ts";
import { MyChoice, ProjectConversations, SessionChoice, Thread } from "./contract.ts";
import { Projects, serveProjects } from "./projects.ts";
import { standingOf } from "./thread.ts";

export default defineFacet((host) => {
	serveProjects(host);
	serveChoices(host);
	host.serve(
		MyChoice,
		(_params, principal, _admitted, self) => {
			// Only people are let in, below.
			if (principal.kind !== "person") throw invalid("args", "replies: only a person has a choice");
			const { person } = principal;
			const choices = self.get(Choices, {});
			const projects = self.get(Projects, {});
			return {
				off: self.derive(
					[self.liveQuery(choices.rows.of, { person }, { first: CHOICES_MAX }), projects.all],
					([{ rows }, all]) =>
						offFor(
							rows,
							all.map(({ session }) => session),
						),
				),
				set: ({ session, on }, ctx) => choices.choose({ person, session, on }, ctx),
			};
		},
		{ admit: (_params, { kind }) => constant(kind === "person" ? IN : deny("replies: only a person has a choice")) },
	);
	host.serve(
		ProjectConversations,
		(_params, _principal, _admitted, self) => ({ all: self.derive([self.get(Projects, {}).all], ([all]) => all) }),
		// Ids alone: what is behind them is let in on by itself.
		{ admit: (_params, { kind }) => constant(kind === "person" ? IN : deny("replies: only for people")) },
	);
	host.serve(
		SessionChoice,
		({ session }, _principal, _admitted, self) => {
			const choices = self.get(Choices, {});
			const runtime = self.registry(ServerRuntime);
			return {
				wanted: ({ said }, ctx) => runtime.value.host.root((server) => isWanted(session, said, server), ctx),
				set: ({ person, on }, ctx) => choices.choose({ person, session, on }, ctx),
			};
		},
		{
			admit: ({ session }, principal) => constant(isOwn(session, principal) ? IN : OUT),
		},
	);
	host.serve(
		Thread,
		({ session }, _principal, _admitted, self) => {
			const runtime = self.registry(ServerRuntime);
			return {
				standing: (_args, ctx) =>
					runtime.value.host.root((server) => standingOf(session, runtime.value, server), ctx),
			};
		},
		{ admit: ({ session }, principal) => constant(isOwn(session, principal) ? IN : OUT) },
	);
});

/** Only the session's own worker. */
const isOwn = (session: SessionId, principal: PiRoamPrincipal) =>
	principal.kind === "worker" && principal.session === session;
const IN = allow({});
const OUT = deny("replies: only the session itself");
