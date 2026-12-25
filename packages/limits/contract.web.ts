// What other plugins may place on a page: what a session's command is about once it runs for a while, in words, in the
// place of `children`. Nothing else is there without this plugin.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { plugin } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";

export const LongRun = plugin("tung.limits").component<{ readonly session: SessionId; readonly children: ReactNode }>(
	"long-run",
);
