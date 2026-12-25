// The pictures a piece's session made of its work, as the person sees them in the conversation: before and after side
// by side where there are both, and all of one as large as the screen at a press. A picture that is gone leaves its name.
import { ImageViewer, type ImageViewerItem } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { Files } from "@earendil-works/pi-roam/v1/files";
import { useAction, useHeld, useMessages, useSheet } from "@earendil-works/pi-roam/v1/web";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Picture } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./work.module.css";

type Shown = { readonly path: string; readonly machine: MachineId; readonly said: "before" | "after" | null };
const NOTHING = [] as const;
const SHEET = "tung-picture";

/** `where`: a place that reaches the machine they are on. */
export function Pictures({
	pictures,
	where,
	title,
}: {
	readonly pictures: readonly Picture[];
	readonly where: WorkspaceId;
	readonly title: string;
}) {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const [handle] = useState(() => ImageViewer.createHandle<ImageViewerItem>());
	const [loaded, setLoaded] = useState<Readonly<Record<string, ImageViewerItem>>>({});
	const all = useMemo(
		() =>
			pictures.flatMap(({ machine, path, before }): Shown[] => [
				...(before === "" ? [] : [{ machine: machine as MachineId, path: before, said: "before" as const }]),
				{ machine: machine as MachineId, path, said: before === "" ? null : "after" },
			]),
		[pictures],
	);
	const gallery = useMemo(() => all.flatMap(({ path }) => loaded[path] ?? []), [loaded, all]);
	const has = useCallback((path: string, item: ImageViewerItem) => setLoaded((now) => ({ ...now, [path]: item })), []);
	return (
		<div className={styles.pictures} data-tung-pictures={all.length}>
			{all.map((shown) => {
				const item = loaded[shown.path];
				return (
					<figure className={styles.picture} key={shown.path}>
						<ImageViewer.Trigger
							aria-label={shown.said === null ? title : `${title}: ${t(shown.said)}`}
							data-tung-picture={item === undefined ? "loading" : ""}
							disabled={item === undefined}
							handle={handle}
							index={item === undefined ? 0 : gallery.indexOf(item)}
							pictures={gallery}
						>
							<One has={has} shown={shown} title={title} where={where} />
						</ImageViewer.Trigger>
						{shown.said === null ? null : <figcaption>{t(shown.said)}</figcaption>}
					</figure>
				);
			})}
			<ImageViewer.Root
				handle={handle}
				onOpenChange={(open) => (open ? sheet.open(SHEET) : sheet.close())}
				open={sheet.isOpen(SHEET)}
			>
				<ImageViewer.Popup label={() => title}>
					<ImageViewer.Picture />
					<ImageViewer.Close aria-label={t("close")} />
				</ImageViewer.Popup>
			</ImageViewer.Root>
		</div>
	);
}

function One({
	shown: { machine, path },
	where,
	title,
	has,
}: {
	readonly shown: Shown;
	readonly where: WorkspaceId;
	readonly title: string;
	readonly has: (path: string, item: ImageViewerItem) => void;
}) {
	const [url, setUrl] = useState<string>();
	const [failed, setFailed] = useState(false);
	const hold = useHeld(Files, url === undefined && !failed ? { workspace: where, machine } : undefined, NOTHING);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const { overlap } = useAction(held);
	useEffect(() => {
		if (held === undefined || url !== undefined) return;
		let asked = true;
		void overlap((ctx) => held.plain.download({ path, lasts: "hour" }, ctx)).then((reply) => {
			if (!asked) return;
			if (reply.kind === "done") setUrl(reply.value.url);
			else setFailed(true);
		});
		return () => {
			asked = false;
		};
	}, [held, overlap, path, url]);
	const name = path.slice(path.lastIndexOf("/") + 1).replace(/^\d+-[0-9a-f]{8}-/, "");
	if (failed) return <span className={styles.gone}>{name}</span>;
	if (url === undefined) return <span className={styles.gone} />;
	return (
		<img
			alt={title}
			decoding="async"
			onError={() => setFailed(true)}
			onLoad={({ currentTarget: { naturalWidth: width, naturalHeight: height } }) =>
				has(path, { src: url, width, height, alt: title, filename: name })
			}
			src={url}
		/>
	);
}
