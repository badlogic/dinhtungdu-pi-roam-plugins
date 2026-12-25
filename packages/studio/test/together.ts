// Browser tests at the same time: each has a Pi and a browser of its own and mostly waits for them, so one after
// another they leave the machine idle.
import { describe, it as each } from "node:test";

type Options = { readonly skip: boolean | string };
type Test = () => Promise<void>;

/** `it` for tests that may run beside each other, and `run`, which begins them: once, after the last of them. */
export function together(name: string, atOnce: number) {
	const tests: (readonly [name: string, options: Options, test: Test])[] = [];
	return {
		it: (name: string, options: Options, test: Test) => void tests.push([name, options, test]),
		run: () =>
			void describe(name, { concurrency: atOnce }, () => {
				for (const [name, options, test] of tests) each(name, { ...options, timeout: 45_000 }, test);
			}),
	};
}
