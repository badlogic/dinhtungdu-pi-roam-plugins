// Pull requests on GitHub, through `gh` on the session's machine: finding a branch's, opening one, merging it. It holds
// no key: whoever is signed in to `gh` there is who GitHub sees. Nothing here knows a session.
import type { Context } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import type { Check, Comment, Holds, Pull } from "./contract.ts";
import { QUICK, SLOW } from "./git.ts";
import { type Out, run } from "./where.ts";

/** Why there are no pull requests here, or what GitHub said. */
export class HubError extends Error {
	readonly why: "ghMissing" | "ghSignedOut" | "notGitHub" | "github";
	constructor(why: HubError["why"], words = "") {
		super(words);
		this.why = why;
	}
}

const ENV = { GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1", NO_COLOR: "1", GH_PAGER: "cat", LC_ALL: "C" };
/** Through a shell, as only that says on every machine alike that there is no such program: 127. */
const GH = ["/bin/sh", "-c", 'command -v gh >/dev/null || exit 127; exec gh "$@"', "gh"];
const SEEN =
	"number,title,url,state,isDraft,mergeable,mergeStateStatus,reviewDecision,headRefOid,statusCheckRollup,comments,reviews";

/** One repository on GitHub as `gh` names it, reached from `folder`. */
export class GitHub {
	readonly #env: ExecutionEnv;
	readonly #folder: string;

	constructor(env: ExecutionEnv, folder: string) {
		this.#env = env;
		this.#folder = folder;
	}

	/** The repository at one of these addresses; refused when none is GitHub's. */
	async repository(origins: readonly string[], context: Context): Promise<string> {
		const places = origins.map(placeOf).filter((place) => place !== undefined);
		for (const { host, name, ssh } of places) {
			// A name of the person's own in their SSH settings, as people with two accounts have.
			const real = ssh && host !== "github.com" ? await this.#sshHost(host, context) : host;
			if (/^(ssh\.)?github\.com$/.test(real)) return `github.com/${name}`;
			// A company's own GitHub: `gh` is signed in there, or it isn't one as far as anyone can tell.
			const known = await this.#gh(["auth", "status", "--hostname", real], context);
			if (known.code === 0) return `${real}/${name}`;
		}
		throw new HubError("notGitHub", places[0]?.host ?? "");
	}

	/** The newest pull request from `branch`, an open one first; `undefined` for none. */
	async find(repository: string, branch: string, context: Context): Promise<Pull | undefined> {
		const list = ["--head", branch, "--state", "all", "--limit", "20"];
		const listed = await this.#json<Listed[]>(
			["pr", "list", "--repo", repository, ...list, "--json", "number,state,isCrossRepository"],
			context,
		);
		// A stranger's copy of the repository may have a branch of the same name.
		const own = listed.filter((one) => !one.isCrossRepository).sort((a, b) => b.number - a.number);
		const found = own.find((one) => one.state === "OPEN") ?? own[0];
		return found === undefined ? undefined : this.read(repository, found.number, context);
	}

	async read(repository: string, number: number, context: Context): Promise<Pull> {
		const [host = "", ...name] = repository.split("/");
		const lines = `repos/${name.join("/")}/pulls/${number}/comments?per_page=100&sort=created&direction=desc`;
		const [seen, inline] = await Promise.all([
			this.#json<Seen>(["pr", "view", String(number), "--repo", repository, "--json", SEEN], context),
			this.#json<Inline[]>(["api", "--hostname", host, lines], context),
		]);
		const { title, url, headRefOid: head } = seen;
		return {
			number,
			title,
			url,
			head,
			state: seen.state === "OPEN" ? "open" : seen.state === "MERGED" ? "merged" : "closed",
			holds: holdsOf(seen),
			checks: checksOf(seen.statusCheckRollup ?? []),
			comments: commentsOf(seen, inline),
		};
	}

	/** Opens one and answers its number. */
	async open(
		repository: string,
		{ base, branch, title, body }: { base: string; branch: string; title: string; body: string },
		context: Context,
	): Promise<number> {
		const said = await this.#must(
			["pr", "create", "--repo", repository, "--base", base, "--head", branch, "--title", title, "--body", body],
			context,
		);
		const number = /\/pull\/(\d+)/.exec(said)?.[1];
		if (number === undefined) throw new HubError("github", said.trim());
		return Number(number);
	}

	/** Merges it as the repository is set to, if its last commit is still `head`. */
	async merge(repository: string, number: number, head: string, context: Context): Promise<void> {
		const { viewerDefaultMergeMethod: way } = await this.#json<{ viewerDefaultMergeMethod: string }>(
			["repo", "view", repository, "--json", "viewerDefaultMergeMethod"],
			context,
		);
		const how = way === "SQUASH" ? "--squash" : way === "REBASE" ? "--rebase" : "--merge";
		await this.#must(
			["pr", "merge", String(number), "--repo", repository, how, "--match-head-commit", head],
			context,
		);
	}

	async #sshHost(host: string, context: Context): Promise<string> {
		const asked = await run(this.#env, ["ssh", "-G", "--", host], this.#how(QUICK), context).catch(() => undefined);
		return /^hostname (\S+)$/m.exec(asked?.out ?? "")?.[1] ?? host;
	}

	async #json<T>(args: readonly string[], context: Context): Promise<T> {
		return JSON.parse(await this.#must(args, context)) as T;
	}

	async #must(args: readonly string[], context: Context): Promise<string> {
		const done = await this.#gh(args, context);
		if (done.code === 0) return done.out;
		// 4 is `gh`'s own code for it; a key that GitHub no longer takes comes as its answer.
		if (done.code === 4 || /HTTP 401|gh auth login/.test(done.err)) throw new HubError("ghSignedOut");
		const words = done.err.split("\n").find((line) => line.trim() !== "") ?? "";
		throw new HubError("github", words.trim().replace(/^(GraphQL|gh): /, ""));
	}

	async #gh(args: readonly string[], context: Context): Promise<Out> {
		const done = await run(this.#env, [...GH, ...args], this.#how(SLOW), context);
		if (done.code === 127) throw new HubError("ghMissing");
		return done;
	}

	#how(timeout: number) {
		return { cwd: this.#folder, timeout, env: ENV };
	}
}

/** The host and `owner/name` of a repository's address; `undefined` for a folder, or anything else. */
export function placeOf(address: string): { host: string; name: string; ssh: boolean } | undefined {
	const url = /^(https?|ssh|git):\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/([^/]+\/[^/]+?)(?:\.git)?\/?$/.exec(address);
	if (url !== null) return { host: (url[2] ?? "").toLowerCase(), name: url[3] ?? "", ssh: url[1] === "ssh" };
	const short = /^(?:[^@/:]+@)?([^@/:]+):\/?([^/]+\/[^/]+?)(?:\.git)?\/?$/.exec(address);
	return short === null ? undefined : { host: (short[1] ?? "").toLowerCase(), name: short[2] ?? "", ssh: true };
}

type Listed = { readonly number: number; readonly state: string; readonly isCrossRepository: boolean };
type By = { readonly login?: string } | null;
/** A check of GitHub's own Actions and apps, or a status another service set. */
type Rolled = {
	readonly name?: string;
	readonly workflowName?: string;
	readonly status?: string;
	readonly conclusion?: string;
	readonly detailsUrl?: string;
	readonly startedAt?: string;
	readonly context?: string;
	readonly state?: string;
	readonly targetUrl?: string;
};
type Seen = {
	readonly title: string;
	readonly url: string;
	readonly state: string;
	readonly isDraft: boolean;
	readonly mergeable: string;
	readonly mergeStateStatus: string;
	readonly reviewDecision: string;
	readonly headRefOid: string;
	readonly statusCheckRollup: readonly Rolled[] | null;
	readonly comments: readonly { readonly id: string; readonly author: By; readonly body: string }[];
	readonly reviews: readonly {
		readonly id: string;
		readonly author: By;
		readonly body: string;
		readonly state: string;
	}[];
};
type Inline = {
	readonly id: number;
	readonly user: By;
	readonly path: string;
	readonly line: number | null;
	readonly body: string;
};

/** What keeps GitHub from merging it; `""`: nothing does. */
function holdsOf({ isDraft, mergeable, mergeStateStatus: status, reviewDecision }: Seen): Holds {
	if (isDraft || status === "DRAFT") return "draft";
	if (mergeable === "CONFLICTING" || status === "DIRTY") return "conflict";
	if (reviewDecision === "CHANGES_REQUESTED" && status === "BLOCKED") return "changes";
	if (reviewDecision === "REVIEW_REQUIRED" && status === "BLOCKED") return "review";
	if (status === "BEHIND") return "behind";
	if (status === "BLOCKED") return "blocked";
	return mergeable === "MERGEABLE" && ["CLEAN", "HAS_HOOKS", "UNSTABLE"].includes(status) ? "" : "unknown";
}

const FAILED = ["FAILURE", "ERROR", "CANCELLED", "TIMED_OUT", "ACTION_REQUIRED", "STARTUP_FAILURE"];
const PASSED = ["SUCCESS", "NEUTRAL", "SKIPPED"];

/** Each check once, as its last run went. */
function checksOf(rolled: readonly Rolled[]): Check[] {
	const last = new Map<string, Rolled>();
	for (const one of rolled) {
		const key = `${one.workflowName ?? ""}/${one.name ?? one.context ?? ""}`;
		const before = last.get(key);
		if (before === undefined || (one.startedAt ?? "") >= (before.startedAt ?? "")) last.set(key, one);
	}
	return [...last.values()].map((one) => {
		const ended = one.context === undefined ? (one.status === "COMPLETED" ? one.conclusion : "") : one.state;
		return {
			name: one.name ?? one.context ?? "",
			state: FAILED.includes(ended ?? "") ? "failed" : PASSED.includes(ended ?? "") ? "passed" : "running",
			url: one.detailsUrl ?? one.targetUrl ?? "",
		};
	});
}

/** What people and reviewing programs wrote, on lines of files last; without the empty words of a bare approval. */
function commentsOf({ comments, reviews }: Seen, inline: readonly Inline[]): Comment[] {
	const by = (who: By) => who?.login ?? "ghost";
	return [
		...comments.map(({ id, author, body }) => ({ id, by: by(author), at: "", says: body })),
		...reviews
			.filter(({ state }) => state !== "PENDING")
			.map(({ id, author, body }) => ({ id, by: by(author), at: "", says: body })),
		...inline.toReversed().map(({ id, user, path, line, body }) => ({
			id: String(id),
			by: by(user),
			at: line === null ? path : `${path}:${line}`,
			says: body,
		})),
	].filter(({ says }) => says.trim() !== "");
}
