import assert from "node:assert/strict";
import { it } from "node:test";
import { ANYHOW, isHeavy, mayBegin, notNow, waitsForLock } from "../turns.ts";

it("knows a whole set of tests from one file, a named test and mere words", () => {
	for (const heavy of [
		"npm test",
		". /tmp/wtenv; cd packages/tasks && PI_ROAM_BROWSER_TESTS=1 npm test -- --test-force-exit",
		"perl -e 'alarm shift; exec @ARGV' 600 npm run test --workspaces",
		'node --import x --test "test/*.test.ts"',
		"npx playwright test",
		"pytest -q",
	])
		assert.equal(isHeavy(heavy), true, heavy);
	for (const light of [
		"node --test test/rules.test.ts",
		"npm test -- test/browser.test.ts",
		'npm test -- --test-name-pattern="own key"',
		"npm run check && npm run format",
		'echo "run npm test"',
		"git commit -m 'npm test passes'",
		"cat > README.md <<'E'\nnpm test\nE\nls",
		"npm install",
	])
		assert.equal(isHeavy(light), false, light);
});

it("knows who still waits for the lock of before", () => {
	assert.equal(waitsForLock("lockf -k -t 1200 /tmp/pi-heavy.lock npm test"), true);
	assert.equal(waitsForLock("ls /tmp/pi-heavy.lock"), false);
});

it("lets as many begin as the machine carries, and nobody be refused for ever", () => {
	const on = (running: number, pace: "calm" | "busy" | "full", waited = 0) =>
		mayBegin({ running, pace, cores: 8, waited });
	assert.deepEqual([on(0, "calm"), on(1, "calm"), on(2, "calm")], [true, true, false]);
	assert.deepEqual([on(0, "busy"), on(1, "busy"), on(0, "full")], [true, false, false]);
	assert.equal(on(9, "full", ANYHOW), true);
	assert.match(notNow("Your Mac", 2, 60_000), /Your Mac runs 2 whole test sets now.*In 2 minutes it may begin/);
});
