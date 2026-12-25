// Which key a held Send presses for Pi's Queue: Pi's own, or the one a person gave it.
import assert from "node:assert/strict";
import { it } from "node:test";
import { keyFor } from "../queue.ts";

// Node has no such event; what it says of itself is all that is read here.
globalThis.KeyboardEvent ??= class {
	constructor(_type: string, init: KeyboardEventInit) {
		Object.assign(this, init);
	}
} as unknown as typeof KeyboardEvent;

it("finds the key that queues, whichever a person chose, and none where they took it away", () => {
	const found = (takes: (event: KeyboardEvent) => boolean) => {
		const init = keyFor(takes);
		return init === undefined ? undefined : new KeyboardEvent("keydown", init);
	};
	const pi = found((event) => event.key === "Enter" && !event.shiftKey);
	assert.deepEqual([pi?.key, pi?.altKey], ["Enter", true]);
	const mine = found(
		(event) => event.key === "q" && event.metaKey && event.shiftKey && !event.altKey && !event.ctrlKey,
	);
	assert.deepEqual([mine?.key, mine?.metaKey, mine?.shiftKey, mine?.altKey], ["q", true, true, false]);
	assert.equal(found((event) => event.code === "Slash" && event.ctrlKey)?.code, "Slash");
	assert.equal(
		found(() => false),
		undefined,
	);
});
