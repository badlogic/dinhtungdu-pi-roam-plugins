// A GitHub for the tests: a bare repository, and a `gh` of our own first in PATH that keeps its pull requests in a file
// beside it. The real `gh` is in no folder left in that PATH, so nothing here can reach GitHub.
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";

export type Kept = {
	signedIn: boolean;
	/** The status and conclusion of its one check. */
	check: "failed" | "running" | "passed";
	/** Its checks instead of that one and the preview that always passed. */
	checks?: { name: string; state: "failed" | "running" | "passed" }[] | null;
	/** What every call ends in, for an error of GitHub's or the network's. */
	broken?: string;
	/** How long each answer takes, in ms. */
	slow?: number;
	draft?: boolean;
	/** GitHub's `reviewDecision`; its default goes by `status`. */
	review?: string | null;
	/** GitHub's `mergeStateStatus`. */
	status: string;
	way: "MERGE" | "SQUASH" | "REBASE";
	comments: { id: string; author: { login: string }; body: string }[];
	inline: { id: number; user: { login: string }; path: string; line: number; body: string }[];
	pulls: {
		number: number;
		branch: string;
		base: string;
		title: string;
		body: string;
		state: string;
		head?: string;
		stranger?: boolean;
	}[];
};

export class Hub {
	readonly shared: string;
	readonly path: string;
	readonly #bin: string;
	readonly #file: string;

	/** Shares the repository at `root` as `ann/shop`, its server a folder in `top`. */
	constructor(top: string, root: string) {
		this.shared = join(top, "shared.git");
		this.#bin = join(top, "bin");
		this.#file = join(top, "hub.json");
		const git = (...args: string[]) => execFileSync("git", args);
		git("clone", "-q", "--bare", root, this.shared);
		git("-C", root, "config", `url.${this.shared}.insteadOf`, "https://github.com/ann/shop.git");
		git("-C", root, "remote", "add", "origin", "https://github.com/ann/shop.git");
		git("-C", root, "fetch", "-q");
		mkdirSync(this.#bin);
		const dirs = (process.env.PATH ?? "").split(delimiter);
		const own = dirs.map((dir) => join(dir, "git")).find((file) => existsSync(file)) as string;
		symlinkSync(own, join(this.#bin, "git"));
		this.path = [this.#bin, ...dirs.filter((dir) => !existsSync(join(dir, "gh")))].join(delimiter);
		this.install();
		this.keep({
			signedIn: true,
			check: "passed",
			status: "CLEAN",
			way: "SQUASH",
			comments: [],
			inline: [],
			pulls: [],
		});
	}

	install(): void {
		const script = fileURLToPath(new URL("gh.mjs", import.meta.url));
		const file = join(this.#bin, "gh");
		writeFileSync(file, `#!/bin/sh\nexec '${process.execPath}' '${script}' '${this.#file}' '${this.shared}' "$@"\n`);
		chmodSync(file, 0o755);
	}

	uninstall(): void {
		rmSync(join(this.#bin, "gh"));
	}

	get kept(): Kept {
		return JSON.parse(readFileSync(this.#file, "utf8")) as Kept;
	}

	/** What `gh` was called with. */
	get calls(): string[][] {
		const said = readFileSync(`${this.#file}.calls`, "utf8").trim();
		return said.split("\n").map((line) => JSON.parse(line) as string[]);
	}

	keep(some: Partial<Kept>): void {
		const kept = existsSync(this.#file) ? this.kept : {};
		writeFileSync(this.#file, JSON.stringify({ ...kept, ...some }));
	}
}
