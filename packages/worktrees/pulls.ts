// A worktree's way to the main branch through a pull request: its branch shared, the request opened with the commits' own
// words, and the worktree moved on once it is merged. Git and GitHub together; no session and no person in here.
import type { Context } from "@earendil-works/pi-roam/v1";
import type { Merged, Published, Pull } from "./contract.ts";
import type { Repositories, Said, Updated } from "./git.ts";
import type { GitHub } from "./github.ts";
import { ProgramError } from "./where.ts";

/** Where a worktree is and where its work goes. */
export type Way = {
	readonly root: string;
	readonly path: string;
	readonly branch: string;
	readonly base: string;
};

/** What stands in the way, for a person to know: the texts are `messages.ts`'s. */
export class PullError extends Error {
	readonly why: "theirs" | "moved" | "notMergeable";
	constructor(why: PullError["why"]) {
		super(why);
		this.why = why;
	}
}

export class Pulls {
	readonly #git: Repositories;
	readonly #hub: GitHub;
	readonly #way: Way;

	constructor(git: Repositories, hub: GitHub, way: Way) {
		this.#git = git;
		this.#hub = hub;
		this.#way = way;
	}

	/** The branch's request, and how many of the worktree's commits it lacks. */
	async read(context: Context): Promise<{ pull: Pull | undefined; unsent: number }> {
		const { path, branch, base } = this.#way;
		const pull = await this.#hub.find(await this.#repository(context), branch, context);
		if (pull === undefined) return { pull, unsent: 0 };
		return { pull, unsent: await this.#git.unsent(path, base, branch, pull.head, context) };
	}

	/** Shares the branch, and opens a request for it when none is open. */
	async publish(context: Context): Promise<Published> {
		const { path, branch, base } = this.#way;
		const repository = await this.#repository(context);
		// Before anything is pushed: a `gh` that can't open one says so here.
		const before = await this.#hub.find(repository, branch, context);
		if (!(await this.#git.publish(path, branch, context))) throw new PullError("theirs");
		if (before?.state === "open") return { number: before.number, opened: false };
		const words = wordsOf(await this.#git.messages(path, base, context));
		return { number: await this.#hub.open(repository, { base, branch, ...words }, context), opened: true };
	}

	/** Merges the request the person saw, `head` its last commit then, and moves the worktree and the main folder on. */
	async merge(number: number, head: string, context: Context): Promise<Merged> {
		const { root, path, base } = this.#way;
		const repository = await this.#repository(context);
		const { pull, unsent } = await this.read(context);
		if (pull?.number !== number || pull.head !== head || unsent > 0) throw new PullError("moved");
		if (pull.state !== "open" || pull.holds !== "") throw new PullError("notMergeable");
		await this.#hub.merge(repository, number, head, context);
		const after = await this.#hub.read(repository, number, context);
		// Where a repository merges one after the other, GitHub takes it from here.
		if (after.state !== "merged") return { merged: false, local: false };
		try {
			const local = await this.#git.follow(root, path, base, context);
			await this.#git.update(path, base, context, head);
			return { merged: true, local };
		} catch (error) {
			// It is merged, whatever happened here since.
			if (error instanceof ProgramError) return { merged: true, local: false };
			throw error;
		}
	}

	/**
	 * Puts the worktree's commits on top of the newest base. Those of a merged request are left out: they are there
	 * already, often as one commit that git doesn't know them in.
	 */
	async update(context: Context): Promise<Updated> {
		const { path, base } = this.#way;
		const after = await this.#merged(context);
		return this.#git.update(path, base, context, after);
	}

	/** Whether everything in the worktree came to the base through its request. */
	async done(context: Context): Promise<boolean> {
		const { pull, unsent } = await this.read(context);
		return pull?.state === "merged" && unsent === 0;
	}

	async #merged(context: Context): Promise<string | undefined> {
		// Without GitHub's word it is brought up to date as any other.
		const pull = await this.read(context).then(
			(read) => read.pull,
			() => undefined,
		);
		if (pull?.state !== "merged") return undefined;
		return (await this.#git.holds(this.#way.path, pull.head, context)) ? pull.head : undefined;
	}

	async #repository(context: Context): Promise<string> {
		return this.#hub.repository(await this.#git.origins(this.#way.path, context), context);
	}
}

/** A request's title and text: a single commit's own, or the first one's subject over a list of them all. */
export function wordsOf(said: readonly Said[]): { title: string; body: string } {
	const [first, ...rest] = said;
	if (first === undefined) return { title: "", body: "" };
	if (rest.length === 0) return { title: first.subject, body: first.body };
	const each = said.map(({ subject, body }) =>
		body === "" ? `- ${subject}` : `- ${subject}\n\n${body.replace(/^(?=.)/gm, "  ")}\n`,
	);
	return { title: first.subject, body: each.join("\n").trimEnd() };
}
