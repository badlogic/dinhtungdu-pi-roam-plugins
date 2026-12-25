// The tests' `gh` (`hub.ts`): the few commands the plugin gives it, answered in GitHub's shapes from a file, with
// branches and merges that are real in a bare repository.
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, renameSync, writeFileSync } from "node:fs";

const [file, shared, ...args] = process.argv.slice(2);
const kept = JSON.parse(readFileSync(file, "utf8"));
const git = (...rest) => execFileSync("git", ["-C", shared, ...rest], { encoding: "utf8" }).trim();
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const answer = (value) => process.stdout.write(typeof value === "string" ? `${value}\n` : JSON.stringify(value));
const save = () => {
	writeFileSync(`${file}.new`, JSON.stringify(kept));
	renameSync(`${file}.new`, file);
};
const fail = (words, code = 1) => {
	process.stderr.write(`${words}\n`);
	process.exit(code);
};
const headOf = (pull) => pull.head ?? git("rev-parse", `refs/heads/${pull.branch}`);

// Several of us run at once: added to, never written anew.
appendFileSync(`${file}.calls`, `${JSON.stringify(args)}\n`);
if (kept.slow) await new Promise((resolve) => setTimeout(resolve, kept.slow));
const what = args.slice(0, 2).join(" ");
if (what === "auth status") fail(`You are not logged into any accounts on ${option("--hostname")}`);
if (!kept.signedIn) fail("To get started with GitHub CLI, please run:  gh auth login", 4);
if (kept.broken) fail(kept.broken);
if (args[0] !== "api" && ![option("--repo"), args[2]].includes("github.com/ann/shop")) fail("Could not resolve");

if (what === "pr list")
	answer(
		kept.pulls
			.filter(({ branch }) => branch === option("--head"))
			.map(({ number, state, stranger }) => ({ number, state, isCrossRepository: stranger === true })),
	);
else if (what === "pr view") {
	const pull = kept.pulls.find(({ number }) => String(number) === args[2]);
	const ended = { failed: "FAILURE", passed: "SUCCESS", running: "" }[kept.check];
	answer({
		number: pull.number,
		title: pull.title,
		url: `https://github.com/ann/shop/pull/${pull.number}`,
		state: pull.state,
		isDraft: kept.draft === true,
		mergeable: kept.status === "DIRTY" ? "CONFLICTING" : "MERGEABLE",
		mergeStateStatus: kept.status,
		reviewDecision: kept.review ?? (kept.status === "BLOCKED" ? "REVIEW_REQUIRED" : ""),
		headRefOid: headOf(pull),
		statusCheckRollup: kept.checks?.map(({ name, state }) => ({
			__typename: "CheckRun",
			workflowName: "CI",
			name,
			status: state === "running" ? "IN_PROGRESS" : "COMPLETED",
			conclusion: { failed: "FAILURE", passed: "SUCCESS", running: "" }[state],
			detailsUrl: "https://github.com/ann/shop/actions/runs/7/job/8",
		})) ?? [
			{
				__typename: "CheckRun",
				workflowName: "CI",
				name: "test",
				status: "COMPLETED",
				conclusion: "FAILURE",
				startedAt: "2026-01-01T00:00:00Z",
			},
			{
				__typename: "CheckRun",
				workflowName: "CI",
				name: "test",
				status: ended === "" ? "IN_PROGRESS" : "COMPLETED",
				conclusion: ended,
				detailsUrl: "https://github.com/ann/shop/actions/runs/7/job/8",
				startedAt: "2026-01-02T00:00:00Z",
			},
			{ __typename: "StatusContext", context: "preview", state: "SUCCESS", targetUrl: "" },
		],
		comments: kept.comments,
		reviews: [{ id: "R1", author: { login: "ben" }, body: "", state: "APPROVED" }],
	});
} else if (args[0] === "api") answer(kept.inline.toReversed());
else if (what === "repo view") answer({ viewerDefaultMergeMethod: kept.way });
else if (what === "pr create") {
	const number = 12 + kept.pulls.length;
	const branch = option("--head");
	git("rev-parse", "--verify", `refs/heads/${branch}`);
	kept.pulls.push({
		number,
		branch,
		base: option("--base"),
		title: option("--title"),
		body: option("--body"),
		state: "OPEN",
	});
	save();
	answer(`https://github.com/ann/shop/pull/${number}`);
} else if (what === "pr merge") {
	const pull = kept.pulls.find(({ number }) => String(number) === args[2]);
	const head = headOf(pull);
	if (option("--match-head-commit") !== head)
		fail("GraphQL: Head branch was modified. Review and try the merge again.");
	if (!["CLEAN", "UNSTABLE"].includes(kept.status)) fail("X Pull request is not mergeable");
	const base = `refs/heads/${pull.base}`;
	const tree = git("merge-tree", "--write-tree", base, head).split("\n")[0];
	const from = args.includes("--squash") ? ["-p", base] : ["-p", base, "-p", head];
	const ann = ["-c", "user.name=GitHub", "-c", "user.email=hub@example.com"];
	git("update-ref", base, git(...ann, "commit-tree", tree, ...from, "-m", `${pull.title} (#${pull.number})`));
	Object.assign(pull, { state: "MERGED", head });
	save();
} else fail(`the tests' gh doesn't know: ${args.join(" ")}`);
