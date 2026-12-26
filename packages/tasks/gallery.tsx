// Pictures and films as a person judges them: each as large as the screen at a press and swiped through; a film plays in its
// place at a press, without a sound, and large at a second. Each keeps its room from the start, by the size it was kept
// with, and one that is gone takes none. Where they stand is whoever's who shows them; `--tall` is how high one may be.
// The same file in packages/tasks, packages/checks: a plugin's build takes nothing from a folder beside it. Change both, and
// `gallery.module.css` with it; each package's `test/apart.test.ts` holds them to each other.
import { ImageViewer, type ImageViewerItem } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { Files } from "@earendil-works/pi-roam/v1/files";
import { ErrorLine, useAction, useHeld, useSheet } from "@earendil-works/pi-roam/v1/web";
import { type CSSProperties, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "./gallery.module.css";

export type Shot = {
	readonly path: string;
	/** The film whose still it is (`""`: none). */
	readonly video: string;
	/** In whose uploads, on which machine. */
	readonly place: WorkspaceId;
	readonly machine: MachineId;
	/** The one word under it, if it needs one. */
	readonly said: string | null;
	readonly title: string;
	readonly width: number;
	readonly height: number;
};
export type Words = {
	readonly close: string;
	readonly previous: string;
	readonly next: string;
	readonly notPlayed: string;
	readonly play: (name: string) => string;
	readonly larger: (name: string) => string;
};
type Item = ImageViewerItem & { readonly shot: Shot };
const NOTHING = [] as const;
/** A phone's, where a picture's own shape isn't known until it is there. */
const PHONE = 9 / 19.5;

export function Gallery({
	shots: all,
	name,
	words,
	children,
}: {
	/** The same array while it holds the same. */
	readonly shots: readonly Shot[];
	/** Its own on the page: what Back closes is known by it. */
	readonly name: string;
	readonly words: Words;
	/** Puts them where they stand: `draw` one of those that are there. */
	readonly children: (there: readonly Shot[], draw: (shot: Shot) => ReactNode) => ReactNode;
}) {
	const sheet = useSheet();
	const [handle] = useState(() => ImageViewer.createHandle<Item>());
	const [loaded, setLoaded] = useState<Readonly<Record<string, Item>>>({});
	const [gone, setGone] = useState<readonly string[]>([]);
	const [unplayed, setUnplayed] = useState(false);
	const shots = useMemo(() => all.filter(({ path }) => !gone.includes(path)), [all, gone]);
	const gallery = useMemo(() => shots.flatMap(({ path }) => loaded[path] ?? []), [loaded, shots]);
	const has = useCallback((item: Item) => setLoaded((now) => ({ ...now, [item.shot.path]: item })), []);
	const lost = useCallback((path: string) => setGone((now) => [...now, path]), []);
	const failed = useCallback(() => setUnplayed(true), []);
	return (
		<>
			{children(shots, (shot) => (
				<One
					failed={failed}
					gallery={gallery}
					handle={handle}
					has={has}
					item={loaded[shot.path]}
					key={shot.path}
					lost={lost}
					shot={shot}
					words={words}
				/>
			))}
			<ErrorLine text={unplayed ? words.notPlayed : undefined} />
			{shots.length === 0 ? null : (
				<ImageViewer.Root
					handle={handle}
					onOpenChange={(open) => (open ? sheet.open(name) : sheet.close())}
					open={sheet.isOpen(name)}
				>
					<ImageViewer.Popup data-tung-viewer="" label={() => shots[0]?.title ?? ""}>
						<ImageViewer.Picture
							renderItem={({ src, shot }: Item) =>
								shot.video === "" ? undefined : <Film failed={failed} loop shot={shot} still={src} />
							}
						/>
						<ImageViewer.Count>{(index) => gallery[index]?.shot.said ?? null}</ImageViewer.Count>
						<ImageViewer.Close aria-label={words.close} />
						<ImageViewer.Previous aria-label={words.previous} />
						<ImageViewer.Next aria-label={words.next} />
					</ImageViewer.Popup>
				</ImageViewer.Root>
			)}
		</>
	);
}

/** One of them. `item`: it as the viewer has it, once it is loaded. */
function One({
	shot,
	item,
	gallery,
	handle,
	has,
	lost,
	failed,
	words,
}: {
	readonly shot: Shot;
	readonly item: Item | undefined;
	readonly gallery: readonly Item[];
	readonly handle: ReturnType<typeof ImageViewer.createHandle<Item>>;
	readonly has: (item: Item) => void;
	readonly lost: (path: string) => void;
	readonly failed: () => void;
	readonly words: Words;
}) {
	const [plays, setPlays] = useState(false);
	const src = useAddress(shot, shot.path, lost);
	const { path, title, said, video } = shot;
	const { width, height } = item ?? shot;
	const name = said === null ? title : `${title}: ${said}`;
	const stop = useCallback(() => setPlays(false), []);
	const unplayed = useCallback(() => {
		setPlays(false);
		failed();
	}, [failed]);
	const waits = video !== "" && !plays;
	return (
		<figure className={styles.picture} style={{ "--shape": height === 0 ? PHONE : width / height } as CSSProperties}>
			<ImageViewer.Trigger
				aria-label={waits ? words.play(name) : video === "" ? name : words.larger(name)}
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
							has({ src, width: naturalWidth, height: naturalHeight, alt: name, shot })
						}
						src={src}
					/>
				)}
				{plays ? <Film ended={stop} failed={unplayed} still={src} shot={shot} /> : null}
				{waits && item !== undefined ? (
					<span className={styles.play}>
						<svg aria-hidden="true" fill="currentColor" viewBox="0 -960 960 960">
							<path d="M336-216v-528l408 264-408 264Z" />
						</svg>
					</span>
				) : null}
			</ImageViewer.Trigger>
			{said === null ? null : <figcaption>{said}</figcaption>}
		</figure>
	);
}

/** Its video, from its beginning, as long as it is in sight. */
function Film({
	shot,
	still,
	loop = false,
	ended,
	failed,
}: {
	readonly shot: Shot;
	readonly still: string | undefined;
	readonly loop?: boolean;
	readonly ended?: () => void;
	readonly failed: () => void;
}) {
	const video = useRef<HTMLVideoElement>(null);
	const src = useAddress(shot, shot.video, failed);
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
function useAddress({ place, machine }: Shot, path: string, failed: (path: string) => void): string | undefined {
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
