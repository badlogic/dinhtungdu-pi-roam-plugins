// The worktrees on the server: who may do what with a session's, and what keeps them.
import {
	type Admission,
	type AdmitSelf,
	allow,
	defineFacet,
	deny,
	type PiRoamPrincipal,
	type Watchable,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { callerOfPrincipal, givesTo, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import { Start, Worktree } from "./contract.ts";
import { Keeper, serveHooks, serveKeeper, serveWorktrees, toTheEnd } from "./keeper.ts";
import { tellReplies } from "./replies.ts";
import { serveStore, TreeStore } from "./store.ts";

export default defineFacet((host) => {
	serveStore(host);
	serveKeeper(host);
	serveHooks(host);
	serveWorktrees(host);
	tellReplies(host);
	host.serve(
		Worktree,
		({ session }, _principal, _admitted, self) => {
			const store = self.get(TreeStore, {});
			const keeper = self.get(Keeper, {});
			const runtime = self.registry(ServerRuntime);
			return {
				now: self.derive([self.liveQuery(store.trees.one, { session }, { first: 1 })], ([{ rows }]) => {
					const [tree] = rows;
					if (tree === undefined) return null;
					const { name, branch, base, problem } = tree;
					return { name, branch, base, problem };
				}),
				look: (_args, ctx) => keeper.look({ session }, ctx),
				begin: () => toTheEnd(runtime.value, (held, ctx) => held.begin({ session, working: false }, ctx)),
				update: () => toTheEnd(runtime.value, (held, ctx) => held.update({ session }, ctx)),
				land: () => toTheEnd(runtime.value, (held, ctx) => held.land({ session, working: false }, ctx)),
				pull: (_args, ctx) => keeper.pull({ session }, ctx),
				publish: () => toTheEnd(runtime.value, (held, ctx) => held.publish({ session }, ctx)),
				merge: ({ number, head }) =>
					toTheEnd(runtime.value, (held, ctx) => held.merge({ session, number, head }, ctx)),
				heard: ({ comments }, ctx) => store.hear({ session, comments }, ctx),
				leave: () => toTheEnd(runtime.value, (held, ctx) => held.leave({ session }, ctx)),
			};
		},
		{
			// Whoever may choose where the session works.
			admit: ({ session }, principal, self) =>
				admitted(self, session, principal, (answers) =>
					Object.values(answers).some(({ kind, ticks }) => kind === AgentKind.name && ticks.includes("configure")),
				),
		},
	);
	host.serve(
		Start,
		({ workspace }, _principal, _admitted, self) => {
			const store = self.get(TreeStore, {});
			const keeper = self.get(Keeper, {});
			const on = self.derive(
				[self.liveQuery(store.places.one, { workspace }, { first: 1 })],
				([{ rows }]) => rows[0]?.on === true,
			);
			const pulls = self.derive(
				[self.liveQuery(store.ways.one, { workspace }, { first: 1 })],
				([{ rows }]) => rows[0]?.pulls === true,
			);
			return {
				on,
				pulls,
				look: async (_args, ctx) => {
					const place = (await store.places.one.page({ workspace }, 1, ctx)).items[0];
					return keeper.place({ workspace, ready: place?.on === true }, ctx);
				},
				set: async ({ on }, ctx) => {
					await store.putPlace({ workspace, on }, ctx);
					if (on) await keeper.place({ workspace, ready: true }, ctx);
					return null;
				},
				go: ({ pulls }, ctx) => store.putWay({ workspace, pulls }, ctx),
			};
		},
		{
			// Whoever may start a session there.
			admit: ({ workspace }, principal, self) =>
				admitted(
					self,
					workspace,
					principal,
					(answers) => Object.hasOwn(answers, workspace) && answers[workspace]?.ticks.includes("make") === true,
				),
		},
	);
});

type Answers = Readonly<Record<string, { readonly kind: string; readonly ticks: readonly string[] }>>;

/** Lets a person in whom `may` says so of, by what they are given at `workspace`. */
function admitted(
	self: AdmitSelf,
	workspace: WorkspaceId,
	principal: PiRoamPrincipal,
	may: (answers: Answers) => boolean,
): Watchable<Admission<Record<string, never>>> {
	return self.derive([givesTo(self, workspace, callerOfPrincipal(principal))], ([answers]) =>
		principal.kind === "person" && may(answers) ? IN : OUT,
	);
}
const IN = allow({});
const OUT = deny("worktrees: not yours to choose here");
