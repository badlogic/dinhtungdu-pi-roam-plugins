// Reads how busy a machine is that the project's sessions work on, and keeps the last minutes of it to tell a moment
// from a state (`load.ts`). In memory only: after a restart it begins anew. Server code; it checks no caller.

import { readFile } from "node:fs/promises";
import {
	bool,
	type Ctx,
	type FacetHost,
	int,
	method,
	nullable,
	num,
	obj,
	oneOf,
	type PiRoamPrincipal,
	reportError,
	type Static,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections } from "@earendil-works/pi-roam/v1/server/environments";
import { KEPT, LOOK, type Pace, paceOf, type Reading, readingOf } from "./load.ts";
import { tasksPlugin } from "./plugin.ts";
import { ANYHOW, mayBegin, notNow } from "./turns.ts";
import { reached, run } from "./where.ts";

const Measured = obj({
	at: int(),
	cores: int(),
	load: num(),
	free: num(),
	memory: num(),
	pressed: bool(),
	diskGb: num(),
	browsers: int(),
	left: int(),
});
export const Stands = obj({
	machine: MachineId,
	name: str(),
	pace: oneOf("calm", "busy", "full"),
	reading: nullable(Measured),
});
export type Stands = Static<typeof Stands>;

export const Machines = tasksPlugin.local("machines", {
	version: 2,
	params: {},
	members: {
		/** How `machine` stands, as a place of the project reaches it. */
		look: method(obj({ workspace: WorkspaceId, machine: MachineId }), Stands),
		/** Takes a turn there for a heavy run of `session`, `call` naming it: `""`, or why it has none now. */
		turn: method(obj({ workspace: WorkspaceId, machine: MachineId, session: str(), call: str() }), str()),
		/** Its run is over. */
		over: method(obj({ session: str(), call: str() })),
	},
});

/** Pi's own machine, as the person calls it. */
const OWN = process.platform === "darwin" ? "Your Mac" : "Your computer";

/** A reading is as good as new for this long (ms). */
const FRESH = 10_000;
/** The longest a heavy run can last (ms): a piece's commands have a limit. */
const LASTS = 16 * 60_000;

/**
 * For tests: a file with the readings to go by in place of the machine's own, each `ago` ms before now. Anything else
 * in it is a machine that can't be read.
 */
const INSTEAD = process.env.TASKS_MACHINE;

async function madeUp(file: string): Promise<Reading[]> {
	const given: unknown = JSON.parse(await readFile(file, "utf8"));
	if (!Array.isArray(given)) throw new Error("tasks: this machine can't be read");
	return given.map(({ ago, ...reading }) => ({
		...{ cores: 8, load: 1, free: 8_000, memory: 16_000, pressed: false, diskGb: 100, browsers: 0, left: 0 },
		...reading,
		at: Date.now() - ago,
	}));
}

export function serveMachines(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Machines, (_params, self) => {
		const things = self.get(Things, {});
		const keep = self.registry(MachineConnections);
		/** The heavy runs that have a turn, and since when a session was refused one. In memory only: a restart ends the runs too. */
		const turns = new Map<string, { readonly machine: string; readonly from: number }>();
		const refused = new Map<string, number>();
		const all = new Map<string, { readings: readonly Reading[]; pace: Pace; looked: number }>();
		const read = async (
			workspace: WorkspaceId,
			machine: MachineId,
			before: readonly Reading[],
			ctx: Ctx<PiRoamPrincipal>,
		): Promise<readonly Reading[]> => {
			try {
				if (INSTEAD !== undefined) return await madeUp(INSTEAD);
				const on = await reached({ things, keep: keep.value }, workspace, machine, ctx);
				if (on === undefined) return [];
				const now = Date.now();
				const { out } = await run(on.env, ["/bin/sh", "-c", LOOK, "sh", on.home], { cwd: "/", timeout: 10 }, ctx);
				const reading = readingOf(out, now);
				return reading === undefined ? [] : [...before.filter(({ at }) => now - at < KEPT), reading];
			} catch (error) {
				// One that can't be read holds nothing up.
				if (INSTEAD === undefined) reportError(`tasks: how busy ${machine} is`, error);
				return [];
			}
		};
		const look = async (
			{ workspace, machine }: { workspace: WorkspaceId; machine: MachineId },
			ctx: Ctx<PiRoamPrincipal>,
		): Promise<Stands> => {
			let known = all.get(machine);
			if (known === undefined || INSTEAD !== undefined || Date.now() - known.looked >= FRESH) {
				const readings = await read(workspace, machine, known?.readings ?? [], ctx);
				known = { readings, pace: paceOf(readings, known?.pace ?? "calm"), looked: Date.now() };
				all.set(machine, known);
			}
			const { pace, readings } = known;
			const name = (await things.nameOf({ thing: machine }, ctx)) ?? "The machine";
			return { machine, name: name === "This device" ? OWN : name, pace, reading: readings.at(-1) ?? null };
		};
		return {
			look,
			turn: async ({ workspace, machine, session, call }, ctx) => {
				const { name, pace, reading } = await look({ workspace, machine }, ctx);
				const now = Date.now();
				// One whose end nobody heard of is over by its limit.
				for (const [key, { from }] of turns) if (now - from > LASTS) turns.delete(key);
				const running = [...turns.values()].filter((one) => one.machine === machine).length;
				const since = refused.get(session);
				// A refusal of long ago has nothing to do with this one.
				const waited = since === undefined || now - since > 4 * ANYHOW ? 0 : now - since;
				if (!mayBegin({ running, pace, cores: reading?.cores ?? 4, waited })) {
					if (waited === 0) refused.set(session, now);
					return notNow(name, running, waited);
				}
				refused.delete(session);
				turns.set(`${session}:${call}`, { machine, from: now });
				return "";
			},
			over: async ({ session, call }) => {
				turns.delete(`${session}:${call}`);
				return null;
			},
		};
	});
}
