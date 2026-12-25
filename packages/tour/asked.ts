// What the pane asks for (`useAsked`): once for each key, the answer before staying until the next one is there, and an
// answer for a key no longer shown dropped.
import { type Context, withAbortSignal } from "@earendil-works/pi-roam/v1";
import { useAction } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useState } from "react";

export type Asked<T> =
	| { readonly kind: "loading" }
	| { readonly kind: "ready"; readonly value: T }
	| { readonly kind: "failed"; readonly error: string };

const LOADING = { kind: "loading" } as const;

/** What `ask` answers for `key`; `undefined`: nothing is asked. */
export function useAsked<T>(key: string | undefined, ask: (context: Context) => Promise<T>): Asked<T> {
	const action = useAction();
	const [asked, setAsked] = useState<Asked<T>>(LOADING);
	const run = useEffectEvent((signal: AbortSignal) =>
		action.overlap((context) => ask(withAbortSignal(signal, context))),
	);
	useEffect(() => {
		if (key === undefined) return;
		const gone = new AbortController();
		void run(gone.signal).then((result) => {
			if (gone.signal.aborted) return;
			setAsked(
				result.kind === "done" ? { kind: "ready", value: result.value } : { kind: "failed", error: result.error },
			);
		});
		return () => gone.abort();
	}, [key]);
	return asked;
}
