// The program that answers one question and ends, with the author's package (pi-web-access) as its engine. It runs under
// Node's permission model, which `engine.ts` gives it: no other program, no file but its own folder and the packages. What
// is set here comes before the engine is loaded, as the engine reads its settings and keys once.
import { writeFileSync, writeSync } from "node:fs";
import { join } from "node:path";
import { text } from "node:stream/consumers";
import { lockAddresses } from "./addresses.ts";
import { answerWith, type Core, type Evidence } from "./author.ts";
import { lockPrograms } from "./programs.ts";
import type { Answer, Question } from "./question.ts";

/** The author's settings: what is off here is off in the engine, and what he adds later stays off by the locks above. */
function settings({ service, pageSeconds }: Question) {
	return {
		provider: service,
		// One service, the chosen one: no other takes over when it fails.
		searchRouting: undefined,
		// No route that hands a page or a query to a model.
		retrievalOnly: true,
		allowBrowserCookies: false,
		// Pages are read by this machine alone, never through somebody's reader.
		fetchRouting: { providers: ["http"], allowRemoteHostedProviders: false },
		// Says what it is; the author's own says it is somebody else's.
		fetchContent: {
			userAgent: "Mozilla/5.0 (compatible; tung-web/0.1; Pi Roam plugin, reads single pages for a person)",
		},
		fetch: { allowedModes: ["readable", "raw"], defaultMode: "readable", timeout: pageSeconds },
		pdf: { enabled: true, provider: "unpdf", maxSizeMB: 20, maxPages: 100 },
		githubClone: { enabled: false },
		youtube: { enabled: false },
		video: { enabled: false },
		image: { enabled: false },
	};
}

async function main(): Promise<Answer> {
	const question = JSON.parse(await text(process.stdin)) as Question;
	for (const name of Object.keys(process.env)) delete process.env[name];
	Object.assign(process.env, {
		HOME: question.folder,
		TMPDIR: question.folder,
		PI_CODING_AGENT_DIR: question.folder,
		...(question.key === undefined ? {} : { [question.key.name]: question.key.value }),
	});
	writeFileSync(join(question.folder, "web-search.json"), JSON.stringify(settings(question)), { mode: 0o600 });
	lockAddresses();
	lockPrograms();
	const { createStandaloneWebToolCore } = (await import("pi-web-access/web-tool-core.ts")) as {
		createStandaloneWebToolCore: () => Core;
	};
	const evidence = (await import("pi-web-access/source-check.ts")) as unknown as Evidence;
	return answerWith(createStandaloneWebToolCore(), evidence, question);
}

/** The answer is all that comes out: what the engine or a package says on its way goes to the other end. */
const say = (answer: Answer) => {
	const bytes = Buffer.from(JSON.stringify(answer));
	let at = 0;
	while (at < bytes.length) {
		try {
			at += writeSync(1, bytes, at);
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "EAGAIN") throw error;
		}
	}
};
console.log = console.info = console.debug = console.error;

main()
	.catch((error: unknown): Answer => ({ kind: "failed", why: error instanceof Error ? error.message : String(error) }))
	.then((answer) => {
		say(answer);
		process.exit(0);
	});
