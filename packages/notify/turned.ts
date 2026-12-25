// Turning notifications on in this browser, from wherever that is offered, and what this browser remembers of it.
import { type Context, invalid, isChordError, type MessageData, PluginError } from "@earendil-works/pi-roam/v1";
import { type Hold, useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useState, useSyncExternalStore } from "react";
import { deviceId, isAllowed, isBlocked, subscribe, unsubscribe, zone } from "./browser.ts";
import { Device } from "./contract.ts";
import { messages } from "./messages.ts";

const READ = ["on", "key"] as const;
export type Held = Extract<Hold<typeof Device, typeof READ>, { readonly kind: "ready" }>["held"];

/** This browser, as Pi knows it. */
export function useDevice(): Held | undefined {
	const [device] = useState(deviceId);
	const hold = useHeld(Device, { device }, READ);
	return hold.kind === "ready" ? hold.held : undefined;
}

/** What this browser remembers: for whom it is on, and what became of the offer. */
const ON = "tung.notify.on";
const OFFERED = "tung.notify.offered";
const listeners = new Set<() => void>();
const write = (at: string, value: string | null) => {
	if (value === null) localStorage.removeItem(at);
	else localStorage.setItem(at, value);
	for (const tell of listeners) tell();
};
const subscribed = (tell: () => void) => {
	listeners.add(tell);
	return () => void listeners.delete(tell);
};
export const rememberedOn = (): string | null => localStorage.getItem(ON);
export const rememberOn = (person: string | null): void => write(ON, person);
/** `""`: it was answered; else the session it is made in; `null`: never made. */
export const useOffered = (): string | null => useSyncExternalStore(subscribed, () => localStorage.getItem(OFFERED));
export const rememberOffer = (session: string): void => write(OFFERED, session);

const refused = (message: MessageData) => invalid("args", "notify: the browser said no", { message });

/** Subscribes this browser and has Pi tell it. */
export async function putOn({ data, plain }: Held, pressed: boolean, ctx: Context): Promise<void> {
	const { key } = data;
	if (key === "") throw refused(messages.message("notYet"));
	const subscription = await subscribe(key).catch((error: unknown) => {
		if (isChordError(error) || error instanceof PluginError) throw error;
		console.warn("notify:", error);
		throw refused(messages.message("failed"));
	});
	await plain.turnOn({ ...subscription, origin: location.origin, zone: zone(), pressed }, ctx);
}

export function useTurning(held: Held | undefined) {
	const action = useAction(held);
	return {
		pending: action.pending,
		error: action.error,
		/** Asks the browser, so only ever by the person's own press. */
		turnOn: async (person: string): Promise<boolean> => {
			if (held === undefined) return false;
			// Asked at once: a browser takes it only right after a press.
			const asked = isAllowed() ? Promise.resolve("granted") : Notification.requestPermission();
			const done = await action.run(async (ctx) => {
				if ((await asked) !== "granted")
					throw refused(messages.message(isBlocked() ? "deviceDenied" : "notAllowed"));
				await putOn(held, true, ctx);
			});
			if (done.kind === "done") rememberOn(person);
			return done.kind === "done";
		},
		turnOff: async (): Promise<void> => {
			if (held === undefined) return;
			const done = await action.run(async (ctx) => {
				await held.plain.turnOff({}, ctx);
			});
			if (done.kind !== "done") return;
			rememberOn(null);
			await unsubscribe();
		},
	};
}
