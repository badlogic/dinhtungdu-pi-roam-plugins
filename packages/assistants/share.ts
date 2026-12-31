// What is shared from another app on a phone, sent to Alfred without opening Pi (the phones' share sheets and the iPhone's
// Shortcuts action, `apps/android`, `apps/ios`). Signed in as the person:
//
//   POST /x/tung.assistants/share/attach   { name }: where a file lands, as the web chat attaches one (Pi's `Files.attach`
//                                           in Alfred's session, on This device): `{ url, file }`. The phone PUTs the bytes
//                                           to `url`, Pi's own upload route, and keeps `file` for the message.
//   POST /x/tung.assistants/share          { text?, files?: [file] }, as JSON: sent to his main conversation as the person's
//                                           message, each file as a file chip, so the model reads it as it reads any
//                                           attachment.
import {
	BACKGROUND_CONTEXT,
	type Ctx,
	contribute,
	obj,
	type PiRoamPrincipal,
	type SessionId,
	str,
	until,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { Files } from "@earendil-works/pi-roam/v1/files";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { defineMentionType, mentionPart } from "@earendil-works/pi-roam/v1/mentions";
import { Http, type HttpRequest, type HttpResponse, OneThing, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, ROOT_MAIN } from "@earendil-works/pi-roam/v1/sessions";
import { CAST } from "./cast.ts";
import { MyAssistants } from "./contract.ts";
import { assistantsPlugin } from "./plugin.ts";

export const SHARE_PATH = assistantsPlugin.route("share");
/** As long as a message of Pi's may be, in letters of up to four bytes. */
const MAX = 4 * 1024 * 1024;

/** A copy of Pi's file mention (`FileMention` in Pi's plugins/files/file-mention.ts), which its contract doesn't export. */
const FileMention = defineMentionType("pi.files.file", obj({ machine: str(), path: str() }));

/** A file landed by `attach`, as the phone hands it back with the message. */
type Attached = { readonly machine: string; readonly path: string; readonly name: string };

export function serveShare(host: Parameters<typeof contribute>[0]): void {
	contribute(host, assistantsPlugin.id("share"), (self) => {
		const runtime = self.registry(ServerRuntime);
		/** `act` in Alfred's session as the person who asked, with the session's id. */
		const asHim = <T>(principal: PiRoamPrincipal, act: (session: SessionId, own: Ctx) => Promise<T>) =>
			runtime.value.host.root(
				async (own) => {
					const [him] = CAST;
					const { session } = await (await own.get(MyAssistants, {})).call({ character: him.id }, own);
					return act(session as SessionId, own);
				},
				BACKGROUND_CONTEXT,
				{ principal },
			);
		self.contribute(Http, {
			routes: {
				[`POST ${SHARE_PATH}/attach`]: {
					handler: async (request: HttpRequest, ctx: Ctx): Promise<HttpResponse> => {
						const principal = ctx.principal as PiRoamPrincipal | undefined;
						if (principal?.kind !== "person") return { kind: "error", status: 403 };
						const name = nameOf(await bodyOf(request));
						if (name === undefined) return { kind: "error", status: 400 };
						const value = await asHim(principal, async (session, own) => {
							const device = await own.get(OneThing, { kind: ThisDevice.name });
							// This device's thing is its machine, by the same id.
							const machine = (await until(device.thing, (thing) => thing !== "", own)) as unknown as MachineId;
							const files = await own.get(Files, { workspace: session as unknown as WorkspaceId, machine });
							const { url, path } = await files.attach({ name }, own);
							return { url, file: { machine, path, name } };
						});
						return { kind: "json", value };
					},
				},
				[`POST ${SHARE_PATH}`]: {
					handler: async (request: HttpRequest, ctx: Ctx): Promise<HttpResponse> => {
						const principal = ctx.principal as PiRoamPrincipal | undefined;
						if (principal?.kind !== "person") return { kind: "error", status: 403 };
						const message = messageOf(await bodyOf(request));
						if (message === undefined) return { kind: "error", status: 400 };
						const parts = [
							...(message.text === "" ? [] : [message.text, ...(message.files.length > 0 ? ["\n\n"] : [])]),
							...message.files.flatMap(({ machine, path, name }, at) => [
								...(at > 0 ? [" "] : []),
								mentionPart(FileMention, { machine, path }, name),
							]),
						];
						await asHim(principal, async (session, own) => {
							const held = await own.get(AgentConversation, {
								session,
								conversation: ROOT_MAIN as ConversationKey,
							});
							await held.submit?.(
								{ parts, whenBusy: "followUp", requestId: `share:${crypto.randomUUID()}` },
								own,
							);
						});
						return { kind: "json", value: {} };
					},
				},
			},
		});
	});
}

async function bodyOf(request: HttpRequest): Promise<string> {
	const chunks: Uint8Array[] = [];
	for await (const chunk of request.body(MAX)) chunks.push(chunk);
	return Buffer.concat(chunks).toString();
}

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

function nameOf(body: string): string | undefined {
	try {
		const { name } = JSON.parse(body) as { name?: unknown };
		return isText(name) ? name : undefined;
	} catch {
		return undefined;
	}
}

/** The words and the files of a share; `undefined` when it has neither, or isn't one. */
function messageOf(body: string): { text: string; files: Attached[] } | undefined {
	try {
		const { text, files = [] } = JSON.parse(body) as { text?: unknown; files?: unknown };
		if (text !== undefined && typeof text !== "string") return undefined;
		if (!Array.isArray(files)) return undefined;
		const attached = files.filter(
			(file): file is Attached => isText(file?.machine) && isText(file?.path) && isText(file?.name),
		);
		if (attached.length !== files.length) return undefined;
		const words = text?.trim() === "" ? "" : (text ?? "");
		return words === "" && attached.length === 0 ? undefined : { text: words, files: attached };
	} catch {
		return undefined;
	}
}
