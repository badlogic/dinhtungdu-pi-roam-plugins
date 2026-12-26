// What is kept: how each project started when it last did, and which runs there were, those that go on among them. Server
// code of this plugin only: it checks no caller.
import {
	bool,
	eq,
	type FacetHost,
	int,
	json,
	method,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	SessionId,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { Plan } from "./contract.ts";
import { drivePlugin } from "./plugin.ts";

const PROJECT = { machine: str<MachineId>(), repository: str(), below: str() };
const Worked = obj({ ...PROJECT, plan: Plan, at: int() });

const RUN = {
	run: str(),
	session: SessionId,
	machine: str<MachineId>(),
	/** Its folder on that machine. */
	kept: str(),
	at: int(),
	/** It goes on, as far as anyone knows: what a crash cut off is cleared away at the next start. */
	open: bool(),
};
const Row = obj(RUN);
export type Row = Static<typeof Row>;

const Plans = drivePlugin.table("plans", {
	version: 1,
	columns: { ...PROJECT, plan: json(Plan, { version: 1 }), at: int() },
	key: ["machine", "repository", "below"],
});
const Runs = drivePlugin.table("runs", {
	version: 1,
	columns: RUN,
	key: ["run"],
	indexes: { by_session: ["session", "at"], by_open: ["open"] },
});

export const DriveStore = drivePlugin.local("store", {
	version: 1,
	params: {},
	members: {
		plans: queries(Worked, { of: obj(PROJECT) }),
		runs: queries(Row, { of: obj({ session: SessionId }), open: obj({}) }),
		keepPlan: method(Worked),
		putRun: method(Row),
		/** Forgets the runs begun before `at`: their files are gone by then. */
		forget: method(obj({ session: SessionId, at: int() })),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(DriveStore, (_params, self) => {
		const plans = self.table(Plans);
		const runs = self.table(Runs);
		return {
			plans: self.queries(
				plans,
				{ map: (row) => ({ ...row }) },
				{
					of: ({ machine, repository, below }: Static<typeof Project>) =>
						query(Plans)
							.where((row) => eq(row.machine, machine))
							.where((row) => eq(row.repository, repository))
							.where((row) => eq(row.below, below)),
				},
			),
			runs: self.queries(
				runs,
				{ map: (row) => ({ ...row }) },
				{
					of: ({ session }: { session: SessionId }) =>
						query(Runs)
							.where((row) => eq(row.session, session))
							.orderBy((row) => row.at, "desc"),
					open: (_params: Record<string, never>) => query(Runs).where((row) => eq(row.open, true)),
				},
			),
			keepPlan: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(plans, row);
					return null;
				}, ctx),
			putRun: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(runs, row);
					return null;
				}, ctx),
			forget: ({ session, at }, ctx) =>
				self.tx(async (tx) => {
					const { items } = await tx.page(
						runs,
						query(Runs).where((row) => eq(row.session, session)),
						200,
					);
					for (const { run, at: began } of items) if (began < at) tx.delete(runs, { run });
					return null;
				}, ctx),
		};
	});
}
const Project = obj(PROJECT);
