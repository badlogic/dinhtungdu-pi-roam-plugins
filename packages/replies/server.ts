// The replies on the server: what each person has chosen for their sessions, and what a session's worker asks of it.
import { allow, constant, defineFacet, deny, invalid } from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { Choices, isWanted, OFF_MAX, serveChoices } from "./choices.ts";
import { MyChoice, SessionChoice } from "./contract.ts";

export default defineFacet((host) => {
	serveChoices(host);
	host.serve(
		MyChoice,
		(_params, principal, _admitted, self) => {
			// Only people are let in, below.
			if (principal.kind !== "person") throw invalid("args", "replies: only a person has a choice");
			const { person } = principal;
			const choices = self.get(Choices, {});
			return {
				off: self.derive([self.liveQuery(choices.rows.of, { person }, { first: OFF_MAX })], ([{ rows }]) =>
					rows.map(({ session }) => session),
				),
				set: ({ session, on }, ctx) => choices[on ? "on" : "off"]({ person, session }, ctx),
			};
		},
		{ admit: (_params, { kind }) => constant(kind === "person" ? IN : deny("replies: only a person has a choice")) },
	);
	host.serve(
		SessionChoice,
		({ session }, _principal, _admitted, self) => {
			const choices = self.get(Choices, {});
			const runtime = self.registry(ServerRuntime);
			return {
				wanted: ({ said }, ctx) => runtime.value.host.root((server) => isWanted(session, said, server), ctx),
				set: ({ person, on }, ctx) => choices[on ? "on" : "off"]({ person, session }, ctx),
			};
		},
		{
			admit: ({ session }, principal) =>
				constant(
					principal.kind === "worker" && principal.session === session
						? IN
						: deny("replies: only the session itself"),
				),
		},
	);
});
const IN = allow({});
