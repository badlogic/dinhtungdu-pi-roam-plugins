// Roam's hot swap probe on this plugin (`hotSwapProbe`, idle lane): applied again and again on a real server, worker and
// page, every replaced generation is collected. Runs only with `CHROMIUM_BIN`.

import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { hotSwapProbe } from "@earendil-works/pi-roam/v1/testing";
import { pluginCopy } from "./world.ts";

const SKIP =
	process.env.PI_ROAM_BROWSER_TESTS && process.env.CHROMIUM_BIN ? false : "no PI_ROAM_BROWSER_TESTS and CHROMIUM_BIN";

/** A probe run builds and applies three times: about 10 s alone, far more under load. */
const BUILDS = { timeout: 600_000, skip: SKIP };

it("keeps at most the current and the previous generation", BUILDS, async () => {
	const copy = await pluginCopy();
	try {
		const report = await hotSwapProbe({ lane: "idle", plugins: [copy] }, context);
		assert.deepEqual([...report.retained, ...report.applyFailures], [], report.text);
	} finally {
		await rm(copy, { recursive: true, force: true });
	}
});
