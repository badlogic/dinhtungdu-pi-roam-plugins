// A copy of `tung.drive`'s contract in packages/drive/contract.server.ts, with its shapes in packages/drive/contract.ts: how a
// project's app is run apart and used. Here only what was written down of a run is read, and whether that plugin is on. A
// copy, since a plugin's build takes nothing from a folder beside it. `test/copies.test.ts` holds the two to each other.
import {
	arr,
	bool,
	described,
	int,
	lit,
	map,
	method,
	nullable,
	obj,
	oneOf,
	opt,
	plugin,
	SessionId,
	type Static,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import type { ServerRuntime } from "@earendil-works/pi-roam/v1/server";

const DRIVE = "tung.drive";
/** Its tools, as an agent is given them. */
export const DRIVE_TOOLS = "tung__drive__app";

const words = (max: number) => str({ max });
const Command = str({ min: 1, max: 1_000 });

const Plan = obj({
	surface: described(
		oneOf("web", "command", "service", "library"),
		"What a person touches: a page, a command line, a service asked over HTTP, or a library used from code",
	),
	folder: described(words(500), "Folder below yours to start it in; empty: yours"),
	prepare: described(
		arr(Command, { max: 8 }),
		"Commands before it, each to its end, such as a build or made-up data. No internet: installing can't work",
	),
	run: described(
		arr(Command, { max: 4 }),
		"What is kept running. The first gets its port as PORT; {port}, {port2} and {port3} are free ports, {data} an empty folder, {bin} one in the PATH, {static} serves the folder's plain pages. None for a command line or a library",
	),
	env: described(map(words(4_000)), "Settings it needs, made up: none of the person's reach it"),
	open: described(
		words(2_000),
		"web, service: the path opened first. command, library: a harmless command that shows it is there, or empty",
	),
	shows: described(words(500), "Words on it once it can be used, exactly as they stand there; empty: anything"),
});

const Text = str({ max: 20_000 });
const Name = str({ max: 500 });
const Seconds = opt(int({ min: 1, max: 180 }));
const Step = union([
	obj({ go: str({ min: 1, max: 4_000 }) }),
	obj({ press: Name, role: opt(Name), in: opt(Name), nth: opt(int({ min: 1 })), hold: opt(bool()) }),
	obj({ type: Text, into: opt(Name), in: opt(Name), nth: opt(int({ min: 1 })), instead: opt(bool()) }),
	obj({ keys: str({ min: 1, max: 60 }) }),
	obj({ choose: Name, from: Name }),
	obj({ scroll: Name }),
	obj({ show: oneOf("phone", "desktop", "light", "dark") }),
	obj({ answer: union([bool(), Name]) }),
	obj({ wait: str({ min: 1, max: 500 }), gone: opt(bool()), seconds: Seconds }),
	obj({ run: str({ min: 1, max: 4_000 }), seconds: Seconds }),
	obj({ write: str({ min: 1, max: 500 }), text: str({ max: 200_000 }) }),
	obj({
		request: str({ min: 1, max: 4_000 }),
		method: opt(oneOf("GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS")),
		headers: opt(map(words(4_000))),
		body: opt(str({ max: 200_000 })),
	}),
	obj({ look: oneOf("log", "files", "file", "rows"), at: opt(Name), query: opt(words(2_000)) }),
]);
const Steps = arr(Step, { min: 1, max: 40 });

/** One step as it went. */
const Went = obj({
	n: int(),
	did: str(),
	ok: bool(),
	/** Why it could not be done. */
	why: str(),
	/** What of the screen came and went by it, a line for each thing. */
	appeared: arr(str()),
	went: arr(str()),
	/** What a look, a command or a request answered. */
	answer: str(),
	/** What happened underneath: requests, errors in the page, new lines of the app's log. */
	under: arr(str()),
	/** Its picture's whole path on the session's machine, `""`: none. */
	picture: str(),
	/** When it began (epoch ms), and how long it took. */
	at: int(),
	took: int(),
});
export type Went = Static<typeof Went>;

const Doctor = obj({
	name: str(),
	/** Where it answers; the port is held by a process of this run. */
	address: str(),
	/** The commit its files are from, and how many of them differed from it. */
	commit: str(),
	changed: int(),
	/** What shows that it can be used. */
	ready: str(),
	/** `closed`: it reaches no internet and no other program, and writes nowhere else. `open`: this machine has no such walls. */
	apart: oneOf("closed", "open"),
	/** Files not taken along, as they may hold secrets. */
	leftOut: arr(str()),
	/** What is missing on the machine for pictures or films, in words. */
	missing: arr(str()),
});

/** All of a run, as it is kept with its pictures. */
export const Run = obj({
	run: str(),
	/** The session's folder it was taken from. */
	folder: str(),
	plan: Plan,
	from: int(),
	doctor: nullable(Doctor),
	steps: arr(Went),
	/** The film's whole path on the session's machine, `""`: none. */
	film: str(),
	/** `null` while it goes on. `left`: its processes still there after the end, which is none. */
	over: nullable(obj({ why: oneOf("stopped", "idle", "long", "lost", "failed"), left: int(), at: int() })),
	why: str(),
});
export type Run = Static<typeof Run>;

const Found = obj({
	/** What started and was ready the last time here, and when (epoch ms). */
	worked: nullable(obj({ plan: Plan, at: int() })),
	/** What the project's files suggest, the likeliest first, each with where that is from. */
	plans: arr(obj({ plan: Plan, because: str() })),
	/** What has to be there first, or can't be tried at all. */
	first: arr(str()),
	/** How its README, Makefile or container file say it starts. */
	says: arr(str()),
	/** What this machine lacks, with how the person can add it. */
	missing: arr(str()),
});

const Begin = obj({
	plan: opt(described(Plan, "Left out: what worked last here, else the likeliest of `find`")),
	at: opt(
		described(
			str({ min: 1, max: 200 }),
			"A commit or branch instead of the files as they are now, to see how it was",
		),
	),
	size: opt(described(oneOf("phone", "desktop"), "A page's size at first: phone unless said")),
	theme: opt(described(oneOf("light", "dark"), "light unless said")),
});

const Started = union([
	obj({ kind: lit("ready"), run: str(), doctor: Doctor, plan: Plan, screen: arr(str()) }),
	/** It could not be used; `why` says it with the app's last words. All of it is cleared away. */
	obj({ kind: lit("failed"), run: str(), why: str() }),
	/** Another session's app runs on this machine: one at a time. */
	obj({ kind: lit("busy"), why: str() }),
]);

/** `kind`: `none` where no app of this session runs (any more). */
const Used = union([
	obj({ kind: lit("used"), steps: arr(Went), screen: arr(str()) }),
	obj({ kind: lit("none"), why: str() }),
]);

const ofSession = obj({ session: SessionId });

export const Drive = plugin(DRIVE).local("drive", {
	version: 1,
	params: {},
	members: {
		/** How the project in the session's folder starts. */
		find: method(ofSession, Found),
		/** Starts it, and answers once it can be used. It goes on until `stop`, or until nobody used it for ten minutes. */
		start: method(obj({ session: SessionId, begin: Begin }), Started),
		/** Does steps in turn, up to the first that can't be done. */
		use: method(obj({ session: SessionId, steps: Steps }), Used),
		/**
		 * What is kept of a run, with its pictures and its film as files on the session's machine: of the one going on
		 * or the last (`run` is `""`), or of one by its id. Kept for two weeks, thirty at most: copy what is to stay.
		 */
		record: method(obj({ session: SessionId, run: str() }), nullable(Run)),
		/** Ends it, and answers the whole of it with its film; `null`: nothing ran. */
		stop: method(ofSession, nullable(Run)),
	},
});

/** Whether the plugin is on: one that isn't there would be waited for. */
export const drives = ({ plugins }: Pick<ServerRuntime, "plugins">): boolean =>
	plugins
		.rows()
		.all.some(
			({ manifest, verdict, switch: turned }) =>
				manifest?.name === DRIVE &&
				verdict.kind === "chosen" &&
				(turned?.kind === "required" || turned?.on === true),
		);
