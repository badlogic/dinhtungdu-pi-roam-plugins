// What a person reads when their plan's limit is reached, and what Claude Code says of its sign-in.
import assert from "node:assert/strict";
import { it } from "node:test";
import { isRetryableAssistantError } from "@earendil-works/pi-roam/v1/worker";
import { Answer } from "../answer.ts";
import { read } from "../claude-code.ts";
import { limited, troubleOf } from "../trouble.ts";
import { HAIKU } from "./rig.ts";

const NOW = new Date(2026, 11, 25, 14, 0).getTime();
const at = (hours: number) => ({ resetsAt: (NOW + hours * 3_600_000) / 1000 });

it("says which limit is reached and when it ends", () => {
	assert.equal(
		limited({ status: "rejected", rateLimitType: "five_hour", ...at(2.5) }, NOW),
		"Your Claude plan's 5-hour limit is reached. It ends 4:30 PM (in 3 h). Another model goes on until then.",
	);
	assert.equal(
		limited({ status: "rejected", rateLimitType: "seven_day", ...at(72) }, NOW),
		"Your Claude plan's weekly limit is reached. It ends Monday, December 28, 2:00 PM. Another model goes on until then.",
	);
	assert.equal(
		limited({ status: "rejected" }, NOW),
		"Your Claude plan's limit is reached. Another model goes on until it ends.",
	);
});

it("has Pi try again for what passes, and not for what lasts", () => {
	const retried = (...args: Parameters<typeof troubleOf>) => {
		const { message } = new Answer(HAIKU);
		return isRetryableAssistantError({ ...message, stopReason: "error", errorMessage: troubleOf(...args).message });
	};
	const reached = { status: "rejected", rateLimitType: "five_hour", ...at(1) } as const;
	assert.equal(retried("rate_limit", "You've hit your session limit", reached, NOW), false);
	assert.equal(retried("authentication_failed", "Please run /login", undefined, NOW), false);
	assert.equal(retried("overloaded", "API Error: 529 Overloaded.", undefined, NOW), true);
	assert.equal(retried("rate_limit", "API Error: Request rejected (429)", undefined, NOW), true);
});

it("knows a plan, a key and none from what Claude Code says", () => {
	const said = (more: object) => read(JSON.stringify({ loggedIn: true, ...more }));
	assert.deepEqual(said({ authMethod: "claude.ai", subscriptionType: "max" }), {
		kind: "signedIn",
		by: "plan",
		plan: "Max",
	});
	assert.deepEqual(said({ authMethod: "oauth_token" }), { kind: "signedIn", by: "plan" });
	assert.deepEqual(said({ authMethod: "api_key" }), { kind: "signedIn", by: "use" });
	assert.deepEqual(said({ authMethod: "api_key_helper" }), { kind: "signedOut" });
	assert.deepEqual(read('{"loggedIn":false}'), { kind: "signedOut" });
	assert.deepEqual(read("Something else"), { kind: "signedOut" });
});
