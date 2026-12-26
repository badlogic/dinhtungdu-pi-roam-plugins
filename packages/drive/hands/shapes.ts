// What the hands are told and what they answer, as both sides read it: Pi's server, which checks it by the schemas of
// `../contract.ts`, and the program on the machine, which has nothing but Node. Types only.

/** What a person touches: a page, a command line, a service that is asked over HTTP, or a library used from code. */
export type Surface = "web" | "command" | "service" | "library";
export type Size = "phone" | "desktop";
export type Theme = "light" | "dark";

export type Plan = {
	readonly surface: Surface;
	/** The folder below the project's own it is started in, `""`: the project's. */
	readonly folder: string;
	/** Commands before it starts, each to its end, such as a build. */
	readonly prepare: string[];
	/** What is kept running; none for a command line or a library. */
	readonly run: string[];
	readonly env: Readonly<Record<string, string>>;
	/** web, service: the path that is opened first. command, library: a harmless command that shows it is there. */
	readonly open: string;
	/** Words that are on it once it is ready, `""`: any. */
	readonly shows: string;
};

export type Step =
	| { readonly go: string }
	| {
			readonly press: string;
			readonly role?: string;
			readonly in?: string;
			readonly nth?: number;
			readonly hold?: boolean;
	  }
	| {
			readonly type: string;
			readonly into?: string;
			readonly in?: string;
			readonly nth?: number;
			readonly instead?: boolean;
	  }
	| { readonly keys: string }
	| { readonly choose: string; readonly from: string }
	| { readonly scroll: string }
	| { readonly show: Size | Theme }
	| { readonly answer: boolean | string }
	| { readonly wait: string; readonly gone?: boolean; readonly seconds?: number }
	| { readonly run: string; readonly seconds?: number }
	| { readonly write: string; readonly text: string }
	| {
			readonly request: string;
			readonly method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";
			readonly headers?: Readonly<Record<string, string>>;
			readonly body?: string;
	  }
	| { readonly look: "log" | "files" | "file" | "rows"; readonly at?: string; readonly query?: string };

/** One step as it went. `appeared` and `went`: what of the screen changed by it, a line for each thing. */
export type Went = {
	readonly n: number;
	readonly did: string;
	readonly ok: boolean;
	readonly why: string;
	readonly appeared: string[];
	readonly went: string[];
	/** What a look, a command or a request answered. */
	readonly answer: string;
	/** What happened underneath: requests, errors in the page, new lines of the app's log. */
	readonly under: string[];
	/** The picture's whole path on the machine, `""`: none. */
	readonly picture: string;
	readonly at: number;
	readonly took: number;
};

export type Doctor = {
	/** What it is called: the page's title, or the project's name. */
	readonly name: string;
	/** Where it answers, `""` for a command line. The port is held by a process of ours. */
	readonly address: string;
	/** The commit it was taken from, and how many files differed from it. */
	readonly commit: string;
	readonly changed: number;
	/** What shows that it can be used, not only that something answers. */
	readonly ready: string;
	/** What it was kept from: `closed`, the internet and every other program's port; `open`: this machine can't. */
	readonly apart: "closed" | "open";
	/** Files that were not taken along, as they may hold secrets. */
	readonly leftOut: string[];
	/** What is missing for pictures or films, in words. */
	readonly missing: string[];
};

export type Over = {
	readonly why: "stopped" | "idle" | "long" | "lost" | "failed";
	/** Processes of it that are still there: none, or something is wrong. */
	readonly left: number;
	readonly at: number;
};

/** All of a run, as it is kept beside its pictures. */
export type Run = {
	readonly run: string;
	readonly folder: string;
	readonly plan: Plan;
	readonly from: number;
	readonly doctor: Doctor | null;
	readonly steps: Went[];
	/** The film's whole path on the machine, `""`: none. */
	readonly film: string;
	readonly over: Over | null;
	/** Why it could not start or was cut short, `""`: neither. */
	readonly why: string;
};

/** What the server writes for the hands before a run. */
export type Spec = {
	readonly run: string;
	/** Where the run's record, pictures and film are kept. */
	readonly kept: string;
	/** The session's own folder. */
	readonly folder: string;
	readonly plan: Plan;
	/** A commit instead of the files as they are, `""`: the files. */
	readonly at: string;
	readonly size: Size;
	readonly theme: Theme;
	/** Folders nothing of a run may read: Pi's own data. */
	readonly hidden: string[];
	/** Milliseconds without a step, and in all, after which it ends by itself. */
	readonly idle: number;
	readonly long: number;
};
