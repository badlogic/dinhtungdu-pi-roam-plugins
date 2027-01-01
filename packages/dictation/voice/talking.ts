// The one voice conversation of the page: where it was begun, its voice once the keeper runs it, and the message boxes of
// that place on the page now. It outlives every message box, so it goes on wherever the person goes, until it is ended.
// It outlives a reload too, of the plugin under the page or of the page: the tab's own storage keeps it, with how the
// engine was left, and a reload a moment ago starts it again by itself (after Mario Zechner's pi-roam-voice 0.4.0).
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { useEffect, useSyncExternalStore } from "react";
import type { Left } from "./engine.ts";
import type { Voice } from "./use-voice.ts";

export type Talk = { readonly session: SessionId; readonly conversation: ConversationKey; readonly key: string };

/** Where the tab keeps it while it is on, and how its engine was left at a reload. */
const STORAGE = "tung.dictation.voice";
/** How long after it was left a reload starts it again; later, the microphone doesn't open by itself. */
const KEPT_MS = 2 * 60_000;
type Kept = Talk & { readonly left?: Left | undefined };

function readKept(): Kept | undefined {
	try {
		const kept = JSON.parse(sessionStorage.getItem(STORAGE) ?? "null") as Kept | null;
		if (kept === null || typeof kept.key !== "string") return undefined;
		// Left a while ago, or never left (a page that ended without saying so): not started again.
		if (kept.left === undefined || Date.now() - kept.left.at > KEPT_MS) {
			sessionStorage.removeItem(STORAGE);
			return undefined;
		}
		return kept;
	} catch {
		// No storage, or another shape: nothing was on.
		return undefined;
	}
}

function writeKept(kept: Kept | undefined): void {
	try {
		if (kept === undefined) sessionStorage.removeItem(STORAGE);
		else sessionStorage.setItem(STORAGE, JSON.stringify(kept));
	} catch {
		// Kept in this page only.
	}
}

const restored = typeof sessionStorage === "undefined" ? undefined : readKept();
let talk: Talk | undefined = restored && {
	session: restored.session,
	conversation: restored.conversation,
	key: restored.key,
};
/** How the engine before the reload was left, for the first start of `talk`'s engine. */
let left: Left | undefined = restored?.left;
let voice: Voice | undefined;
/** How many message boxes of each place are on the page. */
const boxes = new Map<string, number>();
const watchers = new Set<() => void>();
const tell = () => {
	for (const watch of [...watchers]) watch();
};
const subscribe = (watch: () => void) => {
	watchers.add(watch);
	return () => void watchers.delete(watch);
};

export const keyOf = (session: SessionId | undefined, conversation: ConversationKey | undefined) =>
	`${session}/${conversation}`;

export function useTalk(): Talk | undefined {
	return useSyncExternalStore(subscribe, () => talk);
}

/** Its voice, where it is `key`'s. */
export function useTalkVoice(key: string): Voice | undefined {
	return useSyncExternalStore(subscribe, () => (talk?.key === key ? voice : undefined));
}

/** Whether a message box of `key` is on the page. */
export function useBoxShown(key: string | undefined): boolean {
	return useSyncExternalStore(subscribe, () => key !== undefined && (boxes.get(key) ?? 0) > 0);
}

export function useBox(key: string): void {
	useEffect(() => {
		boxes.set(key, (boxes.get(key) ?? 0) + 1);
		tell();
		return () => {
			boxes.set(key, (boxes.get(key) ?? 1) - 1);
			tell();
		};
	}, [key]);
}

export function startTalk(session: SessionId, conversation: ConversationKey): void {
	const key = keyOf(session, conversation);
	// Held again where it failed (the microphone wasn't allowed): it tries again.
	if (talk?.key === key && voice !== undefined && !voice.on) {
		voice.again();
		return;
	}
	if (talk !== undefined) return;
	talk = { session, conversation, key };
	left = undefined;
	writeKept(talk);
	tell();
}

export function isTalk(key: string): boolean {
	return talk?.key === key;
}

/** Ends it, wherever it is. */
export function endTalk(): void {
	if (voice !== undefined) voice.end();
	else forgetTalk(talk?.key);
}

/** Over: its voice ended. */
export function forgetTalk(key: string | undefined): void {
	if (talk === undefined || talk.key !== key) return;
	talk = undefined;
	voice = undefined;
	left = undefined;
	writeKept(undefined);
	tell();
}

export function showVoice(key: string, now: Voice | undefined): void {
	if (talk?.key !== key || voice === now) return;
	voice = now;
	tell();
}

/** Notes how `key`'s engine is left, as the page or the plugin goes: a reload a moment later goes on from it. */
export function leaveTalk(key: string, now: Left | undefined): void {
	if (talk === undefined || talk.key !== key || now === undefined) return;
	writeKept({ ...talk, left: now });
}

/** How the engine before a reload was left, once: for the first start after it. */
export function takeLeft(key: string): Left | undefined {
	if (talk?.key !== key) return undefined;
	const taken = left;
	left = undefined;
	return taken;
}
