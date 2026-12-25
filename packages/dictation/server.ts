// The sound a page sends, for whoever is signed in, each person's their own.
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	BACKGROUND_CONTEXT,
	type Ctx,
	contribute,
	defineFacet,
	type PiRoamPrincipal,
} from "@earendil-works/pi-roam/v1";
import { Http, type HttpRequest, type HttpResponse, NodeExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import { Hearing } from "./hearing.ts";
import { dictationPlugin } from "./plugin.ts";
import { Recordings } from "./recordings.ts";
import { PATH, PIECE_MAX } from "./route.ts";

const ID = /^[0-9a-f-]{36}$/;
const NUMBER = /^\d{1,6}$/;
/** Under what a proxy waits for an answer. */
const PATIENCE = 20_000;

const DONE: HttpResponse = { kind: "json", value: {} };
const BAD: HttpResponse = { kind: "error", status: 400 };

export default defineFacet((host) => {
	const hearing = new Hearing(new NodeExecutionEnv({ cwd: tmpdir() }));
	const recordings = new Recordings(process.env.DICTATION_FOLDER ?? join(tmpdir(), "pi-dictation"), hearing);
	/** `run` for the person who asks; one recording's address is checked, as it names a folder. */
	const forPerson =
		(run: (person: string, request: HttpRequest) => Promise<HttpResponse>) =>
		async (request: HttpRequest, ctx: Ctx) => {
			// Pi Roam's server signs requests in as its principals only.
			const principal = ctx.principal as PiRoamPrincipal | undefined;
			if (principal?.kind !== "person") return { kind: "error", status: 403 } as const;
			const { id } = request.params;
			return id !== undefined && !ID.test(id) ? BAD : run(principal.person, request);
		};
	contribute(host, dictationPlugin.id("sound"), (self) => {
		self.contribute(Http, {
			routes: {
				[`PUT ${PATH}/:id/:part/:n`]: {
					handler: forPerson(async (person, request) => {
						const { id = "", part = "", n = "" } = request.params;
						if (!NUMBER.test(part) || !NUMBER.test(n)) return BAD;
						const chunks: Uint8Array[] = [];
						for await (const chunk of request.body(PIECE_MAX)) chunks.push(chunk);
						const place = request.query.get("place") ?? "";
						await recordings.put(person, id, Number(part), Number(n), place, Buffer.concat(chunks));
						return DONE;
					}),
				},
				[`POST ${PATH}/:id`]: {
					handler: forPerson(async (person, { params }) => ({
						kind: "json",
						value: await recordings.finish(person, params.id ?? "", PATIENCE),
					})),
				},
				[`DELETE ${PATH}/:id`]: {
					handler: forPerson(async (person, { params }) => {
						await recordings.drop(person, params.id ?? "");
						return DONE;
					}),
				},
				[`GET ${PATH}/ready`]: {
					handler: forPerson(async () => ({
						kind: "json",
						value: { missing: await hearing.missing(BACKGROUND_CONTEXT) },
					})),
				},
				[`GET ${PATH}`]: {
					handler: forPerson(async (person, { query }) => ({
						kind: "json",
						value: await recordings.left(person, query.get("place") ?? ""),
					})),
				},
			},
		});
	});
});
