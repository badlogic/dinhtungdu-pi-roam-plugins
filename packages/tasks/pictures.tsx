// What pieces changed on screen, as the person judges it: pictures side by side, before and after (`gallery.tsx`). What is
// too old to be there takes no room.
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import { Gallery, type Shot, type Words } from "./gallery.tsx";
import { messages } from "./messages.ts";
import { isOver, SIDE_BY_SIDE } from "./proof.ts";
import type { Shown } from "./shapes.ts";
import styles from "./work.module.css";

export function shotsOf(shown: readonly Shown[], words: { readonly before: string; readonly after: string }): Shot[] {
	return shown.flatMap(({ title, picture: { machine, place, at, now, before, video } }): Shot[] => {
		if (isOver(at, Date.now())) return [];
		const of = { machine: machine as MachineId, place, title };
		return [
			...(before === null ? [] : [{ ...of, ...before, video: "", said: words.before }]),
			{ ...of, ...now, video, said: before === null ? null : words.after },
		];
	});
}

export function useWords(): Words {
	const { t } = useMessages(messages);
	return {
		close: t("close"),
		previous: t("previous"),
		next: t("nextPicture"),
		notPlayed: t("notPlayed"),
		play: (name) => t("play", name),
		larger: (name) => t("larger", name),
	};
}

export function Pictures({ shown }: { readonly shown: readonly Shown[] }) {
	const { t } = useMessages(messages);
	const shots = useMemo(() => shotsOf(shown, { before: t("before"), after: t("after") }), [shown, t]);
	const words = useWords();
	return (
		<Gallery name="tung-picture" shots={shots} words={words}>
			{(there, draw) =>
				there.length === 0 ? null : (
					<div
						className={styles.pictures}
						data-many={there.length > SIDE_BY_SIDE ? "" : undefined}
						data-quiet-keeps=""
						data-tung-pictures={there.length}
					>
						{there.map(draw)}
					</div>
				)
			}
		</Gallery>
	);
}
