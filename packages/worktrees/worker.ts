// What the agent is told in a worktree: where it is, and that its work goes to the main branch by a press of the
// person's. Read off the folder's own path, so it holds for a subagent sent there too.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { defineExtension, section } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins } from "@earendil-works/pi-roam/v1/worker/harness";
import { worktreesPlugin } from "./plugin.ts";
import { told } from "./told.ts";

export default defineFacet((_host, self) => {
	self.contribute(HarnessPlugins, [
		defineExtension({
			name: worktreesPlugin.id("told"),
			sections: [section("worktree", ({ env }) => (env === undefined ? undefined : told(env.cwd)))],
		}),
	]);
});
