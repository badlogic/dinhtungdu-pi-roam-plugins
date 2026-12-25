// Asks Claude once, as a session's worker does, and waits with a call open until it is killed.
import { join } from "node:path";
import { query } from "@anthropic-ai/claude-agent-sdk";
import { normalizeContext } from "@earendil-works/pi-roam/v1/worker";
import { Kept } from "../kept.ts";
import { PROGRAM } from "../program.ts";
import { Requests } from "../requests.ts";
import { CLAUDE, HAIKU, system, user } from "./rig.ts";

const top = process.argv[2] ?? "";
const requests = new Requests(() => query, new Kept(join(top, "kept"), top));
const context = normalizeContext({ messages: [system("PI"), user("Go")] });
const { stopReason } = await requests.answer(HAIKU, context, { env: { [PROGRAM]: CLAUDE } }).result();
console.log(stopReason);
setInterval(() => {}, 1000);
