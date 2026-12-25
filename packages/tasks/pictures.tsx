// What pieces changed on screen, as the person judges it: pictures side by side, before and after, each as large as the
// screen at a press and swiped through; a video plays in its place at a press, without a sound, and large at a second.
// Each keeps its room from the start, by the size it was kept with. What is too old to be there takes no room.
import { ImageViewer, type ImageViewerItem } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { Files } from "@earendil-works/pi-roam/v1/files";
import { ErrorLine, useAction, useHeld, useMessages, useSheet } from "@earendil-works/pi-roam/v1/web";
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Shown } from "./contract.ts";
import { messages } from "./messages.ts";
import { isOver, SIDE_BY_SIDE } from "./proof.ts";
import styles from "./work.module.css";

type Tile = {
	readonly path: string;
	readonly video: string;
	readonly place: WorkspaceId;
	readonly machine: MachineId;
	readonly said: "before" | "after" | null;
	readonly title: string;
	readonly width: number;
	readonly height: number;
};
type Item = ImageViewerItem & { readonly tile: Tile };
const NOTHING = [] as const;
const SHEET = "tung-picture";
/** A phone's, where a picture's own shape isn't known until it is there. */
const PHONE = 9 / 19.5;

function tilesOf(shown: readonly Shown[]): Tile[] {
	return shown.flatMap(({ title, picture: { machine, place, at, now, before, video } }): Tile[] => {
		if (isOver(at, Date.now())) return [];
		const of = { machine: machine as MachineId, place, title };
		return [
			...(before === null ? [] : [{ ...of, ...before, video: "", said: "before" as const }]),
			{ ...of, ...now, video, said: before === null ? null : ("after" as const) },
		];
	});
}

export function Pictures({ shown }: { readonly shown: readonly Shown[] }) {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const [handle] = useState(() => ImageViewer.createHandle<Item>());
	const [loaded, setLoaded] = useState<Readonly<Record<string, Item>>>({});
	const [gone, setGone] = useState<readonly string[]>([]);
	const [unplayed, setUnplayed] = useState(false);
	const tiles = useMemo(() => tilesOf(shown).filter(({ path }) => !gone.includes(path)), [shown, gone]);
	const gallery = useMemo(() => tiles.flatMap(({ path }) => loaded[path] ?? []), [loaded, tiles]);
	const has = useCallback((item: Item) => setLoaded((now) => ({ ...now, [item.tile.path]: item })), []);
	const lost = useCallback((path: string) => setGone((now) => [...now, path]), []);
	const failed = useCallback(() => setUnplayed(true), []);
	if (tiles.length === 0) return null;
	return (
		<>
			<div
				className={styles.pictures}
				data-many={tiles.length > SIDE_BY_SIDE ? "" : undefined}
				data-quiet-keeps=""
				data-tung-pictures={tiles.length}
			>
				{tiles.map((tile) => (
					<One
						failed={failed}
						gallery={gallery}
						handle={handle}
						has={has}
						item={loaded[tile.path]}
						key={tile.path}
						lost={lost}
						tile={tile}
					/>
				))}
			</div>
			<ErrorLine text={unplayed ? t("notPlayed") : undefined} />
			<ImageViewer.Root
				handle={handle}
				onOpenChange={(open) => (open ? sheet.open(SHEET) : sheet.close())}
				open={sheet.isOpen(SHEET)}
			>
				<ImageViewer.Popup data-tung-viewer="" label={() => tiles[0]?.title ?? ""}>
					<ImageViewer.Picture
						renderItem={({ src, tile }: Item) =>
							tile.video === "" ? undefined : <Film failed={failed} loop still={src} tile={tile} />
						}
					/>
					<ImageViewer.Count>
						{(index) => {
							const said = gallery[index]?.tile.said ?? null;
							return said === null ? null : t(said);
						}}
					</ImageViewer.Count>
					<ImageViewer.Close aria-label={t("close")} />
					<ImageViewer.Previous aria-label={t("previous")} />
					<ImageViewer.Next aria-label={t("nextPicture")} />
				</ImageViewer.Popup>
			</ImageViewer.Root>
		</>
	);
}

/** One of them. `item`: it as the viewer has it, once it is loaded. */
function One({
	tile,
	item,
	gallery,
	handle,
	has,
	lost,
	failed,
}: {
	readonly tile: Tile;
	readonly item: Item | undefined;
	readonly gallery: readonly Item[];
	readonly handle: ReturnType<typeof ImageViewer.createHandle<Item>>;
	readonly has: (item: Item) => void;
	readonly lost: (path: string) => void;
	readonly failed: () => void;
}) {
	const { t } = useMessages(messages);
	const [plays, setPlays] = useState(false);
	const src = useAddress(tile, tile.path, lost);
	const { path, title, said, video } = tile;
	const { width, height } = item ?? tile;
	const name = said === null ? title : `${title}: ${t(said)}`;
	const stop = useCallback(() => setPlays(false), []);
	const unplayed = useCallback(() => {
		setPlays(false);
		failed();
	}, [failed]);
	const waits = video !== "" && !plays;
	return (
		<figure className={styles.picture} style={{ "--shape": height === 0 ? PHONE : width / height } as CSSProperties}>
			<ImageViewer.Trigger
				aria-label={waits ? t("play", name) : video === "" ? name : t("larger", name)}
				className={styles.shot}
				data-plays={waits ? "" : undefined}
				data-tung-picture={item === undefined ? "loading" : ""}
				data-tung-video={video === "" ? undefined : plays ? "playing" : "still"}
				disabled={item === undefined}
				handle={handle}
				index={item === undefined ? 0 : gallery.indexOf(item)}
				onClick={(event) => {
					if (!waits) return setPlays(false);
					// Elanor's own press opens the viewer; Base UI, which it is made of, lets it be held back.
					(event as typeof event & { preventBaseUIHandler(): void }).preventBaseUIHandler();
					setPlays(true);
				}}
				pictures={gallery}
			>
				{src === undefined ? null : (
					<img
						alt=""
						decoding="async"
						onError={() => lost(path)}
						onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) =>
							has({ src, width: naturalWidth, height: naturalHeight, alt: name, tile })
						}
						src={src}
					/>
				)}
				{plays ? <Film ended={stop} failed={unplayed} still={src} tile={tile} /> : null}
				{waits && item !== undefined ? (
					<span className={styles.play}>
						<svg aria-hidden="true" fill="currentColor" viewBox="0 -960 960 960">
							<path d="M336-216v-528l408 264-408 264Z" />
						</svg>
					</span>
				) : null}
			</ImageViewer.Trigger>
			{said === null ? null : <figcaption>{t(said)}</figcaption>}
		</figure>
	);
}

/** Its video, from its beginning, as long as it is in sight. */
function Film({
	tile,
	still,
	loop = false,
	ended,
	failed,
}: {
	readonly tile: Tile;
	readonly still: string | undefined;
	readonly loop?: boolean;
	readonly ended?: () => void;
	readonly failed: () => void;
}) {
	const video = useRef<HTMLVideoElement>(null);
	const src = useAddress(tile, tile.video, failed);
	useEffect(() => {
		const at = video.current;
		if (at === null || src === undefined) return;
		const seen = new IntersectionObserver(([entry]) => {
			// A play cut short by the next pause is no failure.
			if (entry?.isIntersecting === true) void at.play().catch(() => undefined);
			else at.pause();
		});
		seen.observe(at);
		return () => seen.disconnect();
	}, [src]);
	return (
		<video
			className={styles.film}
			loop={loop}
			muted
			onEnded={ended}
			onError={failed}
			playsInline
			poster={still}
			ref={video}
			src={src}
		/>
	);
}

/** Where the page gets the file at `path` from, once that is known; `failed` where it isn't there. */
function useAddress({ place, machine }: Tile, path: string, failed: (path: string) => void): string | undefined {
	const [url, setUrl] = useState<string>();
	const hold = useHeld(Files, url === undefined ? { workspace: place, machine } : undefined, NOTHING);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const { overlap } = useAction(held);
	useEffect(() => {
		if (held === undefined || url !== undefined) return;
		let asked = true;
		// A day: a video is read in pieces, and a phone that slept asks again.
		void overlap((ctx) => held.plain.download({ path, lasts: "day" }, ctx)).then((reply) => {
			if (!asked) return;
			if (reply.kind === "done") setUrl(reply.value.url);
			else failed(path);
		});
		return () => {
			asked = false;
		};
	}, [held, overlap, path, url, failed]);
	return url;
}
