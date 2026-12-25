import assert from "node:assert/strict";
import { it } from "node:test";
import { type SessionAction as TheirAction, SessionActions as TheirActions } from "../../replies/contract.server.ts";
import { type PillAction as TheirPill, offered as theirs } from "../../replies/contract.web.ts";
import { type SessionAction, SessionActions } from "../pills.server.ts";
import { offered, type PillAction } from "../pills.web.ts";
import { arranged, commentOn, covered, type Named, stepsIn } from "../rules.ts";

const files = (...paths: string[]): Named[] => paths.map((path) => ({ path }));
/** Every path a step has, and that none is in two. */
const all = (steps: readonly { readonly files: readonly string[] }[]) => {
	const paths = steps.flatMap(({ files }) => files);
	assert.equal(new Set(paths).size, paths.length, "no file is in two steps");
	return paths.sort();
};

it("covers each of 24 files once, though the model left some out, named some twice and made some up", () => {
	const changed = files(
		...Array.from({ length: 10 }, (_, at) => `src/cart/part-${at}.ts`),
		...Array.from({ length: 10 }, (_, at) => `src/pay/part-${at}.ts`),
		"README.md",
		"package.json",
		"test/cart.test.ts",
		"test/pay.test.ts",
	);
	const steps = covered(
		[
			{ title: "Cart", text: "", files: ["src/cart/part-0.ts", "./src/cart/part-1.ts", "src/cart/none.ts"] },
			{ title: "Nothing", text: "", files: ["made/up.ts"] },
			{ title: "Pay", text: "", files: ["src/pay/", "src/cart/part-0.ts", "nowhere/"] },
			{ title: "Tests", text: "", files: ["test/cart.test.ts", "src/pay/part-3.ts"] },
		],
		changed,
	);
	assert.deepEqual(all(steps), changed.map(({ path }) => path).sort());
	assert.deepEqual(
		steps.map(({ title, files, rest }) => [title, files.length, rest]),
		[
			["Cart", 2, false],
			["Pay", 9, false],
			["Tests", 2, false],
			["", 11, true],
		],
	);
	// A file a step names itself is its own, whichever step has its folder.
	assert.ok(steps[2]?.files.includes("src/pay/part-3.ts"));
});

it("has no last step when nothing is left out, and knows a file by its name before", () => {
	const steps = covered(
		[{ title: "All", text: "", files: ["old.ts", "gen"] }],
		[{ path: "new.ts", previous: "old.ts" }, { path: "gen/" }],
	);
	assert.deepEqual(steps, [{ title: "All", text: "", files: ["new.ts", "gen/"], rest: false }]);
	assert.deepEqual(covered([], files("a")), [{ title: "", text: "", files: ["a"], rest: true }]);
});

it("arranges a kept tour over the files of now: new ones stand in the last step, gone ones are out", () => {
	const kept = covered(
		[
			{ title: "One", text: "", files: ["a", "b"] },
			{ title: "Two", text: "", files: ["c"] },
		],
		files("a", "b", "c", "d"),
	);
	const now = arranged(kept, files("a", "d", "e"));
	assert.deepEqual(
		now.map(({ title, files }) => [title, files]),
		[
			["One", ["a"]],
			["", ["d", "e"]],
		],
	);
});

it("reads steps out of an answer, and none out of talk", () => {
	const steps = stepsIn('Here:\n```json\n{"steps":[{"title":" The\\n cart ","text":"Why.","files":["a",3]}]}\n```');
	assert.deepEqual(steps, [{ title: "The cart", text: "Why.", files: ["a"] }]);
	for (const answer of ["", "I can't.", "{", '{"steps":[]}', '{"steps":[{"title":"","files":[]}]}', '{"steps":{}}'])
		assert.equal(stepsIn(answer), undefined, answer);
	const many = JSON.stringify({ steps: Array.from({ length: 40 }, () => ({ title: "x".repeat(200), files: [] })) });
	assert.equal(stepsIn(many)?.length, 12);
	assert.equal(stepsIn(many)?.[0]?.title.length, 80);
});

it("tells the agent the step, its files and the person's words", () => {
	const said = commentOn({ title: "The cart", files: ["a.ts", "b.ts"] }, { number: 2, words: " Why two? " });
	assert.equal(said, "Why two?\n\nThis is about step 2 of the change's tour, “The cart”:\n- a.ts\n- b.ts");
	const long = commentOn(
		{ title: "x", files: Array.from({ length: 50 }, (_, at) => `${at}`) },
		{ number: 1, words: "?" },
	);
	assert.match(long, /- and 10 more$/);
});

it("offers its pills as Replies declares them", () => {
	assert.deepEqual(SessionActions, TheirActions);
	// Held by the types, both ways: a changed shape doesn't pass the check.
	const action: TheirAction = { id: "a", says: "It does.", fits: async () => true };
	const _ours: SessionAction = action;
	const pill: TheirPill = {
		id: "a",
		title: { namespace: "a", key: "a", params: [] },
		icon: () => null,
		use: () => undefined,
	};
	const ours: PillAction = pill;
	const _back: TheirPill = ours;
	const read = ([entry]: ReturnType<typeof theirs>) => [
		entry?.token.name,
		(entry?.component as unknown as (props: object) => unknown)({ children: (one: unknown) => one }),
	];
	assert.deepEqual(read(offered([ours])), read(theirs([pill])));
	assert.deepEqual(read(offered([ours])), ["a", pill]);
});
