// What a message holds as Pi would send it: its words, what it names read again, its pictures no larger than a model
// takes. Pi does this inside its own send and gives plugins no call for it, so it is said once more here, for a message
// that is changed after it was sent; `test/waiting.test.ts` holds it to the same message sent by Pi.
import {
	type Ctx,
	epochNow,
	epochPlus,
	invalid,
	type PersonId,
	type PiRoamPrincipal,
} from "@earendil-works/pi-roam/v1";
import type { ConversationKey, ExpandedMention, PlacedMention } from "@earendil-works/pi-roam/v1/harness";
import { MENTIONS_MAX } from "@earendil-works/pi-roam/v1/mentions";
import { SAID_MAX, type SendPart } from "@earendil-works/pi-roam/v1/sessions";
import { fitImages, type ImageProcessor, imageLimits } from "@earendil-works/pi-roam/v1/worker";
import { Expansion } from "@earendil-works/pi-roam/v1/worker/mentions";

export type Author = { readonly kind: "person"; readonly person: PersonId; readonly name: string };
/** A message's own words, and all that the ones it names bring with them. */
export type AsSent = { readonly text: string; readonly mentions: readonly ExpandedMention[] };

/** How long what a message mentions may take to read, as Pi gives a send. */
const EXPAND_MS = 10_000;

/** What `parts` come to in `conversation`, read now. */
export async function asSent(
	parts: readonly SendPart[],
	conversation: ConversationKey,
	images: ImageProcessor,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<AsSent> {
	const { text, mentions } = said(parts);
	if (mentions.length === 0 && !text.startsWith("/")) return { text, mentions: [] };
	const expansion = await ctx.get(Expansion, {});
	const deadline = epochPlus(epochNow(), EXPAND_MS);
	const full = await expansion.expand({ conversation, text, mentions, deadline }, ctx);
	return { text: full.text, mentions: await fitted(full.mentions, images) };
}

/** What `parts` say, each mention as `@` and its label, and where the mentions stand. */
function said(parts: readonly SendPart[]): { readonly text: string; readonly mentions: PlacedMention[] } {
	let text = "";
	const mentions: PlacedMention[] = [];
	for (const part of parts) {
		if (typeof part === "string") {
			text += part;
			continue;
		}
		const { type, subject, label } = part;
		const at = text.length;
		text += `@${label}`;
		mentions.push({ type, subject, label, at, end: text.length });
	}
	if (text.trim() === "") throw invalid("args", "queue: a message says something");
	if (text.length > SAID_MAX || mentions.length > MENTIONS_MAX)
		throw invalid("args", "queue: the message is too long");
	return { text, mentions };
}

type Block = ExpandedMention["content"][number];

/** The pictures of what is named, each no larger than any model takes: which one answers is not known here. */
async function fitted(mentions: readonly ExpandedMention[], images: ImageProcessor): Promise<ExpandedMention[]> {
	const fits = async (block: Block): Promise<Block[]> => {
		if (block.type !== "image") return [block];
		const fit = await fitImages([block], imageLimits(undefined), images);
		if (fit.kind === "unchanged") return [block];
		const notes = fit.notes.length === 0 ? [] : [{ type: "text" as const, text: fit.notes.join(" ") }];
		return [...(fit.content as Block[]), ...notes];
	};
	return Promise.all(
		mentions.map(async ({ mention, content }) => ({
			mention,
			content: (await Promise.all(content.map(fits))).flat(),
		})),
	);
}
