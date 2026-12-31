// The Coffee app: the shelf of beans as a gallery of their bags, the brews, the recipes; a bean's page with its history;
// the log, made for one hand at the machine (the last brew's numbers already in, taste in a press); and after each brew
// one change for the next, with why (`advice.ts`). One view at a time, kept in the component: Back returns home.
import { PAGE_SIGN_IN_STORAGE, SIGN_IN_STORAGE } from "@earendil-works/pi-roam/v1";
import { type AppProps, ErrorLine, useAction, useHeld, useNarrowViewport } from "@earendil-works/pi-roam/v1/web";
import { TitleBarTitle, useSharedPhoneBar } from "@earendil-works/pi-roam/v1/web/chrome";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { adviceFor, seconds } from "./advice.ts";
import styles from "./coffee.module.css";
import {
	type Bean,
	type Brew,
	type BrewChange,
	type BrewMethod,
	Coffee,
	PHOTO_PATH,
	type Recipe,
	type RecipeChange,
	TASTES,
} from "./contract.ts";

const READ = ["beans", "recipes", "brews"] as const;
type Tab = "beans" | "brews" | "recipes";
type View =
	| { kind: "home"; tab: Tab }
	| { kind: "bean"; id: string }
	| { kind: "log"; bean?: string; method?: BrewMethod; id?: string }
	| { kind: "brew"; id: string; fresh?: boolean }
	| { kind: "recipe"; id?: string; method: BrewMethod; from?: string };
type Held = Extract<ReturnType<typeof useHeld<typeof Coffee, typeof READ>>, { kind: "ready" }>["held"];

/** The page's sign-in, for what goes by `fetch`: Pi keeps it in storage, not in a cookie. */
const signedIn = (): HeadersInit => {
	const token = sessionStorage.getItem(PAGE_SIGN_IN_STORAGE) ?? localStorage.getItem(SIGN_IN_STORAGE);
	return token === null ? {} : { Authorization: `Bearer ${token}` };
};

/** What a photo may be: a phone's camera gives JPEG or HEIC. */
const PICTURES = "image/jpeg,image/png,image/heic,image/heif,image/webp";

const METHOD: Record<BrewMethod, string> = { espresso: "Espresso", pour: "Pour over" };
const DAY = 24 * 3600 * 1000;

/** Days off roast, and what his note on resting says of them ("Coffee resting/degassing"). */
function rest(bean: Bean): string | undefined {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(bean.roasted)) return undefined;
	const days = Math.floor((Date.now() - Date.parse(`${bean.roasted}T00:00:00`)) / DAY);
	if (days < 0) return undefined;
	const window = days <= 5 ? "resting" : days <= 14 ? "best now" : days <= 30 ? "good" : "past its best";
	return `Day ${days} · ${window}`;
}

const beanName = (bean: Bean | undefined) =>
	bean === undefined ? "No bean" : bean.name || (bean.reading ? "Reading the bag…" : "New bean");
const ratio = (brew: Pick<Brew, "dose" | "out">) =>
	brew.dose > 0 && brew.out > 0 ? `1:${(brew.out / brew.dose).toFixed(1)}` : undefined;
const grams = (value: number) => `${Number.isInteger(value) ? value : value.toFixed(1)} g`;
const day = (at: number) => new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short" });
/** A brew's numbers in a quiet line: "18 → 36 g · 28 s · 3.3 · sour". */
function brewLine(brew: Pick<Brew, "dose" | "out" | "time" | "grind" | "temp" | "taste">): string {
	const amounts =
		brew.dose > 0 && brew.out > 0 ? `${brew.dose} → ${grams(brew.out)}` : brew.dose > 0 ? grams(brew.dose) : "";
	return [
		amounts,
		brew.time > 0 ? seconds(brew.time) : "",
		brew.grind,
		brew.temp > 0 ? `${brew.temp}°` : "",
		brew.taste,
	]
		.filter(Boolean)
		.join(" · ");
}

// Photos are fetched signed in and kept for the page's life.
const photos = new Map<string, Promise<string | undefined>>();
function usePhoto(id: string): string | undefined {
	const [url, setUrl] = useState<string>();
	useEffect(() => {
		if (id === "") {
			setUrl(undefined);
			return;
		}
		let kept = photos.get(id);
		if (kept === undefined) {
			kept = fetch(`${PHOTO_PATH}/${id}`, { headers: signedIn() })
				.then(async (answer) => (answer.ok ? URL.createObjectURL(await answer.blob()) : undefined))
				.catch(() => undefined);
			photos.set(id, kept);
		}
		let live = true;
		void kept.then((made) => live && setUrl(made));
		return () => {
			live = false;
		};
	}, [id]);
	return url;
}

/** The photo made at most 1600 wide or high, as a JPEG: a phone's photo is ten times that, and a gallery loads them all. */
async function smaller(file: File): Promise<Blob> {
	const image = await createImageBitmap(file);
	const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(image.width * scale);
	canvas.height = Math.round(image.height * scale);
	canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
	return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? file), "image/jpeg", 0.85));
}

/** Sends a photo: a new bean's bag without `bean`, read for its fields; otherwise that bean's new picture. */
async function sendPhoto(file: File, bean?: string): Promise<string | undefined> {
	const body = await smaller(file).catch(() => file);
	const answer = await fetch(`${PHOTO_PATH}${bean === undefined ? "" : `?bean=${encodeURIComponent(bean)}`}`, {
		method: "POST",
		body,
		headers: { ...signedIn(), "Content-Type": "image/jpeg" },
	}).catch(() => undefined);
	if (answer?.ok !== true) return undefined;
	return ((await answer.json()) as { id: string }).id;
}

export function CoffeeAppView(_props: AppProps) {
	const hold = useHeld(Coffee, {}, READ);
	const [view, setView] = useState<View>({ kind: "home", tab: "beans" });
	const shared = useSharedPhoneBar();
	const inBar = useNarrowViewport() && !shared;
	const top = useRef<HTMLDivElement>(null);
	// biome-ignore lint/correctness/useExhaustiveDependencies: each new view starts at its top
	useEffect(() => {
		top.current?.scrollIntoView({ block: "start" });
	}, [view]);
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	const held = hold.kind === "ready" ? hold.held : undefined;
	const home = (tab: Tab = "beans") => setView({ kind: "home", tab });
	const title = view.kind === "home" ? "Coffee" : undefined;

	return (
		<div className={styles.page} data-tung-coffee="" ref={top}>
			{inBar ? (
				<TitleBarTitle title={<span className={styles.inBar}>Coffee</span>} />
			) : title === undefined ? null : (
				<h1 className={styles.name}>{title}</h1>
			)}
			{held === undefined ? null : view.kind === "home" ? (
				<Home go={setView} held={held} tab={view.tab} />
			) : view.kind === "bean" ? (
				<BeanPage back={() => home("beans")} go={setView} held={held} id={view.id} />
			) : view.kind === "log" ? (
				<LogForm
					back={() => (view.bean === undefined ? home("brews") : setView({ kind: "bean", id: view.bean }))}
					go={setView}
					held={held}
					view={view}
				/>
			) : view.kind === "brew" ? (
				<BrewPage back={() => home("brews")} fresh={view.fresh === true} go={setView} held={held} id={view.id} />
			) : (
				<RecipeForm back={() => home("recipes")} held={held} view={view} />
			)}
		</div>
	);
}

function Back({ onPress, label }: { readonly onPress: () => void; readonly label: string }) {
	return (
		<button className={styles.back} onClick={onPress} type="button">
			<Icon name="back" />
			{label}
		</button>
	);
}

function Home({ held, tab, go }: { readonly held: Held; readonly tab: Tab; readonly go: (view: View) => void }) {
	const { beans, brews, recipes } = held.data;
	return (
		<>
			<div className={styles.head}>
				<div className={styles.tabs} role="tablist">
					{(["beans", "brews", "recipes"] as const).map((each) => (
						<button
							aria-selected={each === tab}
							className={styles.tab}
							key={each}
							onClick={() => go({ kind: "home", tab: each })}
							role="tab"
							type="button"
						>
							{each === "beans" ? "Beans" : each === "brews" ? "Brews" : "Recipes"}
						</button>
					))}
				</div>
				<button
					className={styles.main}
					onClick={() => go({ kind: "log", bean: brews[0]?.bean || undefined })}
					type="button"
				>
					Log brew
				</button>
			</div>
			{tab === "beans" ? (
				<Shelf beans={beans} brews={brews} go={go} />
			) : tab === "brews" ? (
				<BrewList beans={beans} brews={brews} empty="Each shot and pour over you log shows here." go={go} />
			) : (
				<RecipeList go={go} recipes={recipes} />
			)}
		</>
	);
}

function Shelf({
	beans,
	brews,
	go,
}: {
	readonly beans: readonly Bean[];
	readonly brews: readonly Brew[];
	readonly go: (view: View) => void;
}) {
	const picker = useRef<HTMLInputElement>(null);
	const [error, setError] = useState<string>();
	const [sending, setSending] = useState(false);
	const [showFinished, setShowFinished] = useState(false);
	const open = beans.filter((bean) => !bean.finished);
	const finished = beans.filter((bean) => bean.finished);
	const add = async (file: File) => {
		setError(undefined);
		setSending(true);
		const id = await sendPhoto(file);
		setSending(false);
		if (id === undefined) return setError("Couldn't send the photo. Try again.");
		go({ kind: "bean", id });
	};
	const brewsOf = (bean: Bean) => brews.filter((brew) => brew.bean === bean.id);
	return (
		<>
			<div className={styles.gallery}>
				<button className={styles.addCard} disabled={sending} onClick={() => picker.current?.click()} type="button">
					<Icon name="camera" />
					<span>{sending ? "Sending…" : "Photo of the bag"}</span>
				</button>
				{open.map((bean) => (
					<BeanCard
						bean={bean}
						brews={brewsOf(bean)}
						key={bean.id}
						onPress={() => go({ kind: "bean", id: bean.id })}
					/>
				))}
			</div>
			<input
				accept={PICTURES}
				capture="environment"
				hidden
				onChange={(event) => {
					const [file] = event.target.files ?? [];
					if (file !== undefined) void add(file);
					event.target.value = "";
				}}
				ref={picker}
				type="file"
			/>
			<ErrorLine text={error} />
			{finished.length === 0 ? null : (
				<>
					<button className={styles.more} onClick={() => setShowFinished(!showFinished)} type="button">
						{showFinished ? "Hide finished" : `Finished · ${finished.length}`}
					</button>
					{showFinished ? (
						<div className={styles.gallery} data-finished="">
							{finished.map((bean) => (
								<BeanCard
									bean={bean}
									brews={brewsOf(bean)}
									key={bean.id}
									onPress={() => go({ kind: "bean", id: bean.id })}
								/>
							))}
						</div>
					) : null}
				</>
			)}
		</>
	);
}

function BeanCard({
	bean,
	brews,
	onPress,
}: {
	readonly bean: Bean;
	readonly brews: readonly Brew[];
	readonly onPress: () => void;
}) {
	const url = usePhoto(bean.photo);
	const best = Math.max(0, ...brews.map((brew) => brew.rating));
	const line = rest(bean) ?? ([bean.roaster, bean.roast].filter(Boolean).join(" · ") || `${brews.length} brews`);
	return (
		<button className={styles.card} onClick={onPress} type="button">
			<span className={styles.cover} data-roast={bean.roast.toLowerCase() || undefined}>
				{url === undefined ? <span className={styles.initials}>{initials(bean)}</span> : <img alt="" src={url} />}
				{best > 0 ? <span className={styles.best}>{"★".repeat(best)}</span> : null}
			</span>
			<span className={styles.cardName}>{beanName(bean)}</span>
			<span className={styles.quiet}>{line}</span>
		</button>
	);
}

const initials = (bean: Bean) =>
	(bean.name || "?")
		.split(/\s+/)
		.slice(0, 2)
		.map((word) => word[0]?.toUpperCase() ?? "")
		.join("");

function BrewList({
	brews,
	beans,
	go,
	empty,
}: {
	readonly brews: readonly Brew[];
	readonly beans: readonly Bean[];
	readonly go: (view: View) => void;
	readonly empty: string;
}) {
	if (brews.length === 0) return <p className={styles.empty}>{empty}</p>;
	return (
		<div className={styles.list}>
			{brews.map((brew) => (
				<button
					className={styles.row}
					key={brew.id}
					onClick={() => go({ kind: "brew", id: brew.id })}
					type="button"
				>
					<Icon name={brew.method === "pour" ? "pour" : "cup"} />
					<span className={styles.rowText}>
						<span className={styles.rowName}>{beanName(beans.find((bean) => bean.id === brew.bean))}</span>
						<span className={styles.quiet}>{brewLine(brew) || METHOD[brew.method]}</span>
					</span>
					<span className={styles.rowEnd}>
						{brew.rating > 0 ? <span className={styles.stars}>{"★".repeat(brew.rating)}</span> : null}
						<span>{day(brew.at)}</span>
					</span>
				</button>
			))}
		</div>
	);
}

function RecipeList({ recipes, go }: { readonly recipes: readonly Recipe[]; readonly go: (view: View) => void }) {
	return (
		<>
			{(["espresso", "pour"] as const).map((method) => (
				<section className={styles.group} key={method}>
					<div className={styles.groupHead}>
						<h2 className={styles.groupName}>{METHOD[method]}</h2>
						<button className={styles.ghost} onClick={() => go({ kind: "recipe", method })} type="button">
							<Icon name="plus" />
							New
						</button>
					</div>
					<div className={styles.list}>
						{recipes
							.filter((recipe) => recipe.method === method)
							.map((recipe) => (
								<button
									className={styles.row}
									key={recipe.id}
									onClick={() => go({ kind: "recipe", id: recipe.id, method })}
									type="button"
								>
									<Icon name={method === "pour" ? "pour" : "cup"} />
									<span className={styles.rowText}>
										<span className={styles.rowName}>{recipe.name || "Untitled"}</span>
										<span className={styles.quiet}>
											{[brewLine({ ...recipe, taste: "" }), recipe.profile].filter(Boolean).join(" · ")}
										</span>
									</span>
								</button>
							))}
					</div>
				</section>
			))}
		</>
	);
}

function BeanPage({
	held,
	id,
	back,
	go,
}: {
	readonly held: Held;
	readonly id: string;
	readonly back: () => void;
	readonly go: (view: View) => void;
}) {
	const bean = held.data.beans.find((each) => each.id === id);
	const action = useAction(held.plain);
	const url = usePhoto(bean?.photo ?? "");
	const picker = useRef<HTMLInputElement>(null);
	const [details, setDetails] = useState(false);
	if (bean === undefined) return <Back label="Beans" onPress={back} />;
	const brews = held.data.brews.filter((brew) => brew.bean === id);
	const save = (change: Partial<Bean>) => void action.overlap((ctx) => held.plain.saveBean({ id, ...change }, ctx));
	const facts = [bean.roaster, bean.origin, bean.process, bean.variety, bean.roast].filter(Boolean).join(" · ");
	const blank = bean.name === "" && !bean.reading;
	return (
		<>
			<Back label="Beans" onPress={back} />
			{url === undefined ? null : <img alt="" className={styles.hero} src={url} />}
			<h1 className={styles.title}>{beanName(bean)}</h1>
			{facts === "" ? null : <p className={styles.quietLine}>{facts}</p>}
			{rest(bean) === undefined ? null : (
				<p className={styles.quietLine}>{`Roasted ${bean.roasted} · ${rest(bean)}`}</p>
			)}
			{bean.notes === "" ? null : <p className={styles.notes}>{bean.notes}</p>}
			<button
				className={styles.mainWide}
				onClick={() => go({ kind: "log", bean: id, method: brews[0]?.method })}
				type="button"
			>
				Log brew
			</button>
			<ErrorLine text={action.error} />
			<button className={styles.more} onClick={() => setDetails(!details)} type="button">
				<Icon name={details || blank ? "down" : "right"} />
				Details
			</button>
			{details || blank ? (
				<div className={styles.form}>
					{(
						[
							["name", "Name"],
							["roaster", "Roaster"],
							["origin", "Origin"],
							["process", "Process"],
							["variety", "Variety"],
							["roast", "Roast"],
							["roasted", "Roasted (YYYY-MM-DD)"],
							["notes", "Tasting notes"],
							["price", "Price"],
							["comment", "Note"],
						] as const
					).map(([field, label]) => (
						<Field key={field} label={label} onSave={(value) => save({ [field]: value })} value={bean[field]} />
					))}
					<Field
						label="Weight (g)"
						numeric
						onSave={(value) => save({ weight: Number(value) || 0 })}
						value={bean.weight === 0 ? "" : String(bean.weight)}
					/>
					<div className={styles.actions}>
						<button className={styles.ghost} onClick={() => picker.current?.click()} type="button">
							<Icon name="camera" />
							{bean.photo === "" ? "Add photo" : "New photo"}
						</button>
						{bean.photo === "" ? null : (
							<button
								className={styles.ghost}
								disabled={bean.reading}
								onClick={() => void action.overlap((ctx) => held.plain.readBag({ id }, ctx))}
								type="button"
							>
								<Icon name="read" />
								{bean.reading ? "Reading…" : "Read the bag"}
							</button>
						)}
						<button className={styles.ghost} onClick={() => save({ finished: !bean.finished })} type="button">
							<Icon name="check" />
							{bean.finished ? "Back on the shelf" : "Finished"}
						</button>
						<button
							className={styles.ghost}
							data-danger=""
							onClick={() => {
								if (!confirm(`Delete ${beanName(bean)}? Its brews stay.`)) return;
								void action.overlap((ctx) => held.plain.remove({ part: "bean", id }, ctx));
								back();
							}}
							type="button"
						>
							<Icon name="trash" />
							Delete
						</button>
					</div>
					<input
						accept={PICTURES}
						capture="environment"
						hidden
						onChange={(event) => {
							const [file] = event.target.files ?? [];
							if (file !== undefined) void sendPhoto(file, id);
							event.target.value = "";
						}}
						ref={picker}
						type="file"
					/>
				</div>
			) : null}
			<h2 className={styles.groupName}>History</h2>
			<Trend brews={brews} />
			<BrewList beans={held.data.beans} brews={brews} empty="No brews with this bean yet." go={go} />
		</>
	);
}

/** Ratings of a bean's brews, oldest to newest, once there are three: is it getting better? */
function Trend({ brews }: { readonly brews: readonly Brew[] }) {
	const rated = brews.filter((brew) => brew.rating > 0).reverse();
	if (rated.length < 3) return null;
	const width = 240;
	const step = width / (rated.length - 1);
	const points = rated.map((brew, at) => `${(at * step).toFixed(1)},${(44 - brew.rating * 8).toFixed(1)}`).join(" ");
	return (
		<svg
			aria-label="Ratings over time"
			className={styles.trend}
			preserveAspectRatio="none"
			role="img"
			viewBox={`-4 0 ${width + 8} 48`}
		>
			<polyline
				fill="none"
				points={points}
				stroke="currentColor"
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth="1.5"
				vectorEffect="non-scaling-stroke"
			/>
		</svg>
	);
}

/** A field that shows its value and saves when left. */
function Field({
	label,
	value,
	onSave,
	numeric,
	area,
}: {
	readonly label: string;
	readonly value: string;
	readonly onSave: (value: string) => void;
	readonly numeric?: boolean;
	readonly area?: boolean;
}) {
	const [text, setText] = useState(value);
	useEffect(() => {
		setText(value);
	}, [value]);
	const leave = () => text !== value && onSave(text.trim());
	return (
		// biome-ignore lint/a11y/noLabelWithoutControl: its field is one of the two below
		<label className={styles.field}>
			<span className={styles.label}>{label}</span>
			{area ? (
				<textarea
					className={styles.input}
					onBlur={leave}
					onChange={(event) => setText(event.target.value)}
					rows={4}
					value={text}
				/>
			) : (
				<input
					className={styles.input}
					inputMode={numeric ? "decimal" : undefined}
					onBlur={leave}
					onChange={(event) => setText(event.target.value)}
					value={text}
				/>
			)}
		</label>
	);
}

type Draft = Record<"dose" | "out" | "time" | "temp" | "grind" | "profile" | "steps" | "note", string>;
const numberText = (value: number) => (value === 0 ? "" : String(value));
const draftOf = (from: Partial<Brew> | undefined): Draft => ({
	dose: numberText(from?.dose ?? 0),
	out: numberText(from?.out ?? 0),
	time: numberText(from?.time ?? 0),
	temp: numberText(from?.temp ?? 0),
	grind: from?.grind ?? "",
	profile: from?.profile ?? "",
	steps: from?.steps ?? "",
	note: "",
});
/** "1:20" or "80" as seconds. */
const secondsOf = (text: string) => {
	const [minutes, rest] = text.split(":");
	return rest === undefined ? Number(text.replace(",", ".")) || 0 : Number(minutes) * 60 + (Number(rest) || 0);
};
const numberOf = (text: string) => Number(text.replace(",", ".")) || 0;

function LogForm({
	held,
	view,
	back,
	go,
}: {
	readonly held: Held;
	readonly view: Extract<View, { kind: "log" }>;
	readonly back: () => void;
	readonly go: (view: View) => void;
}) {
	const { beans, recipes, brews } = held.data;
	const editing = view.id === undefined ? undefined : brews.find((brew) => brew.id === view.id);
	const [method, setMethod] = useState<BrewMethod>(editing?.method ?? view.method ?? brews[0]?.method ?? "espresso");
	const [bean, setBean] = useState(editing?.bean ?? view.bean ?? "");
	const [recipe, setRecipe] = useState(editing?.recipe ?? "");
	/** The brew its numbers start from: this bean's last of this method, else the last of this method. */
	const last = (b: string, m: BrewMethod) =>
		brews.find((brew) => brew.method === m && brew.bean === b && b !== "") ?? brews.find((brew) => brew.method === m);
	const [draft, setDraft] = useState<Draft>(() => {
		if (editing !== undefined) return { ...draftOf(editing), note: editing.note };
		return draftOf(last(bean, method));
	});
	const [taste, setTaste] = useState<string[]>(editing?.taste.split(/,\s*/).filter(Boolean) ?? []);
	const [rating, setRating] = useState(editing?.rating ?? 0);
	const action = useAction(held.plain);
	const shelf = beans.filter((each) => !each.finished || each.id === bean);
	// The beans used lately first.
	const used = (b: Bean) => brews.findIndex((brew) => brew.bean === b.id);
	shelf.sort((a, b) => (used(a) < 0 ? 1e9 : used(a)) - (used(b) < 0 ? 1e9 : used(b)));
	const set = (field: keyof Draft) => (value: string) => setDraft({ ...draft, [field]: value });
	const pickRecipe = (id: string) => {
		setRecipe(id);
		const chosen = recipes.find((each) => each.id === id);
		if (chosen !== undefined) setDraft({ ...draftOf(chosen), note: draft.note });
	};
	const save = async () => {
		const change: BrewChange = {
			...(editing === undefined ? {} : { id: editing.id }),
			method,
			bean,
			recipe,
			dose: numberOf(draft.dose),
			out: numberOf(draft.out),
			time: secondsOf(draft.time),
			temp: numberOf(draft.temp),
			grind: draft.grind.trim(),
			profile: draft.profile.trim(),
			steps: draft.steps.trim(),
			taste: taste.join(", "),
			rating,
			note: draft.note.trim(),
		};
		const done = await action.overlap((ctx) => held.plain.saveBrew(change, ctx));
		if (done.kind === "done") go({ kind: "brew", id: done.value.id, fresh: true });
	};
	const espresso = method === "espresso";
	return (
		<>
			<Back
				label={view.bean === undefined ? "Brews" : beanName(beans.find((b) => b.id === view.bean))}
				onPress={back}
			/>
			<div className={styles.tabs} role="tablist">
				{(["espresso", "pour"] as const).map((each) => (
					<button
						aria-selected={each === method}
						className={styles.tab}
						key={each}
						onClick={() => {
							setMethod(each);
							setRecipe("");
							if (editing === undefined) setDraft(draftOf(last(bean, each)));
						}}
						role="tab"
						type="button"
					>
						{METHOD[each]}
					</button>
				))}
			</div>
			{shelf.length === 0 ? null : (
				<Chips label="Bean">
					{shelf.map((each) => (
						<Chip
							key={each.id}
							on={bean === each.id}
							onPress={() => {
								const next = bean === each.id ? "" : each.id;
								setBean(next);
								if (editing === undefined && recipe === "") setDraft(draftOf(last(next, method)));
							}}
							text={beanName(each)}
						/>
					))}
				</Chips>
			)}
			{recipes.some((each) => each.method === method) ? (
				<Chips label="Recipe">
					{recipes
						.filter((each) => each.method === method)
						.map((each) => (
							<Chip
								key={each.id}
								on={recipe === each.id}
								onPress={() => (recipe === each.id ? setRecipe("") : pickRecipe(each.id))}
								text={each.name || "Untitled"}
							/>
						))}
				</Chips>
			) : null}
			<div className={styles.numbers}>
				<Num label="Dose g" onChange={set("dose")} value={draft.dose} />
				<Num label={espresso ? "Yield g" : "Water g"} onChange={set("out")} value={draft.out} />
				<Num label={espresso ? "Time s" : "Time"} onChange={set("time")} value={draft.time} />
				<Num label="Grind" onChange={set("grind")} text value={draft.grind} />
				<Num label="Temp °C" onChange={set("temp")} value={draft.temp} />
				{ratio({ dose: numberOf(draft.dose), out: numberOf(draft.out) }) === undefined ? null : (
					<div className={styles.ratio}>
						<span className={styles.label}>Ratio</span>
						<span>{ratio({ dose: numberOf(draft.dose), out: numberOf(draft.out) })}</span>
					</div>
				)}
			</div>
			{espresso ? (
				<Field label="Profile, basket" onSave={set("profile")} value={draft.profile} />
			) : (
				<Field area label="Pours, one a line (0:00 60g)" onSave={set("steps")} value={draft.steps} />
			)}
			<Chips label="Taste">
				{TASTES.map((word) => (
					<Chip
						key={word}
						on={taste.includes(word)}
						onPress={() =>
							setTaste(taste.includes(word) ? taste.filter((each) => each !== word) : [...taste, word])
						}
						text={word}
					/>
				))}
			</Chips>
			<Chips label="Rating">
				{[1, 2, 3, 4, 5].map((value) => (
					<Chip
						key={value}
						on={rating >= value}
						onPress={() => setRating(rating === value ? 0 : value)}
						text="★"
					/>
				))}
			</Chips>
			<Field label="Note" onSave={set("note")} value={draft.note} />
			<ErrorLine text={action.error} />
			<button className={styles.mainWide} disabled={action.pending} onClick={() => void save()} type="button">
				{editing === undefined ? "Save brew" : "Save changes"}
			</button>
		</>
	);
}

function Num({
	label,
	value,
	onChange,
	text,
}: {
	readonly label: string;
	readonly value: string;
	readonly onChange: (value: string) => void;
	readonly text?: boolean;
}) {
	return (
		<label className={styles.num}>
			<span className={styles.label}>{label}</span>
			<input
				className={styles.input}
				inputMode={text ? "text" : "decimal"}
				onChange={(event) => onChange(event.target.value)}
				onFocus={(event) => event.target.select()}
				value={value}
			/>
		</label>
	);
}

function Chips({ label, children }: { readonly label: string; readonly children: ReactNode }) {
	return (
		<div className={styles.chipsBlock}>
			<span className={styles.label}>{label}</span>
			<div className={styles.chips}>{children}</div>
		</div>
	);
}

function Chip({ text, on, onPress }: { readonly text: string; readonly on: boolean; readonly onPress: () => void }) {
	return (
		<button aria-pressed={on} className={styles.chip} onClick={onPress} type="button">
			{text}
		</button>
	);
}

function BrewPage({
	held,
	id,
	fresh,
	back,
	go,
}: {
	readonly held: Held;
	readonly id: string;
	readonly fresh: boolean;
	readonly back: () => void;
	readonly go: (view: View) => void;
}) {
	const action = useAction(held.plain);
	const brew = held.data.brews.find((each) => each.id === id);
	if (brew === undefined) return <Back label="Brews" onPress={back} />;
	const bean = held.data.beans.find((each) => each.id === brew.bean);
	const recipe = held.data.recipes.find((each) => each.id === brew.recipe);
	const advice = adviceFor(brew, recipe);
	const facts = [
		METHOD[brew.method],
		new Date(brew.at).toLocaleString(undefined, {
			day: "numeric",
			month: "short",
			hour: "2-digit",
			minute: "2-digit",
		}),
		recipe?.name,
	]
		.filter(Boolean)
		.join(" · ");
	return (
		<>
			<Back
				label={bean === undefined ? "Brews" : beanName(bean)}
				onPress={() => (bean === undefined ? back() : go({ kind: "bean", id: bean.id }))}
			/>
			<h1 className={styles.title}>{beanName(bean)}</h1>
			<p className={styles.quietLine}>{facts}</p>
			<p className={styles.numbersLine}>
				{[brewLine({ ...brew, taste: "" }), ratio(brew)].filter(Boolean).join(" · ")}
				{brew.rating > 0 ? <span className={styles.stars}>{` ${"★".repeat(brew.rating)}`}</span> : null}
			</p>
			{brew.taste === "" && brew.note === "" ? null : (
				<p className={styles.notes}>{[brew.taste, brew.note].filter(Boolean).join(" — ")}</p>
			)}
			{brew.profile === "" ? null : <p className={styles.quietLine}>{brew.profile}</p>}
			{brew.steps === "" ? null : <pre className={styles.steps}>{brew.steps}</pre>}
			<section className={styles.advice}>
				<span className={styles.label}>Next brew</span>
				<strong className={styles.change}>{advice.change}</strong>
				<span className={styles.why}>{advice.why}</span>
			</section>
			<button
				className={styles.mainWide}
				onClick={() => go({ kind: "log", bean: brew.bean || undefined, method: brew.method })}
				type="button"
			>
				{fresh ? "Log next brew" : "Log brew"}
			</button>
			<ErrorLine text={action.error} />
			<div className={styles.actions}>
				<button
					className={styles.ghost}
					onClick={() => go({ kind: "log", id: brew.id, bean: brew.bean || undefined })}
					type="button"
				>
					<Icon name="edit" />
					Edit
				</button>
				<button
					className={styles.ghost}
					onClick={() => go({ kind: "recipe", method: brew.method, from: brew.id })}
					type="button"
				>
					<Icon name="plus" />
					Save as recipe
				</button>
				<button
					className={styles.ghost}
					data-danger=""
					onClick={() => {
						void action.overlap((ctx) => held.plain.remove({ part: "brew", id }, ctx));
						back();
					}}
					type="button"
				>
					<Icon name="trash" />
					Delete
				</button>
			</div>
		</>
	);
}

function RecipeForm({
	held,
	view,
	back,
}: {
	readonly held: Held;
	readonly view: Extract<View, { kind: "recipe" }>;
	readonly back: () => void;
}) {
	const action = useAction(held.plain);
	const recipe = view.id === undefined ? undefined : held.data.recipes.find((each) => each.id === view.id);
	const from = view.from === undefined ? undefined : held.data.brews.find((each) => each.id === view.from);
	const fromBean = held.data.beans.find((bean) => bean.id === from?.bean);
	const start = recipe ?? from;
	const [name, setName] = useState(recipe?.name ?? (fromBean === undefined ? "" : beanName(fromBean)));
	const [draft, setDraft] = useState<Draft>(() => ({ ...draftOf(start), note: recipe?.note ?? "" }));
	const set = (field: keyof Draft) => (value: string) => setDraft({ ...draft, [field]: value });
	const espresso = view.method === "espresso";
	const save = async () => {
		const change: RecipeChange = {
			...(recipe === undefined ? {} : { id: recipe.id }),
			method: view.method,
			name: name.trim(),
			dose: numberOf(draft.dose),
			out: numberOf(draft.out),
			time: secondsOf(draft.time),
			temp: numberOf(draft.temp),
			grind: draft.grind.trim(),
			profile: draft.profile.trim(),
			steps: draft.steps.trim(),
			note: draft.note.trim(),
		};
		const done = await action.overlap((ctx) => held.plain.saveRecipe(change, ctx));
		if (done.kind === "done") back();
	};
	return (
		<>
			<Back label="Recipes" onPress={back} />
			<h1 className={styles.title}>
				{recipe === undefined ? `New ${METHOD[view.method].toLowerCase()} recipe` : recipe.name || "Untitled"}
			</h1>
			<Field label="Name" onSave={setName} value={name} />
			<div className={styles.numbers}>
				<Num label="Dose g" onChange={set("dose")} value={draft.dose} />
				<Num label={espresso ? "Yield g" : "Water g"} onChange={set("out")} value={draft.out} />
				<Num label={espresso ? "Time s" : "Time"} onChange={set("time")} value={draft.time} />
				<Num label="Grind" onChange={set("grind")} text value={draft.grind} />
				<Num label="Temp °C" onChange={set("temp")} value={draft.temp} />
			</div>
			{espresso ? (
				<Field
					area
					label="Profile: pressure or flow, preinfusion, basket"
					onSave={set("profile")}
					value={draft.profile}
				/>
			) : (
				<Field area label="Pours, one a line (0:00 60g)" onSave={set("steps")} value={draft.steps} />
			)}
			<Field area label="Note" onSave={set("note")} value={draft.note} />
			<ErrorLine text={action.error} />
			<button className={styles.mainWide} disabled={action.pending} onClick={() => void save()} type="button">
				Save recipe
			</button>
			{recipe === undefined ? null : (
				<div className={styles.actions}>
					<button
						className={styles.ghost}
						data-danger=""
						onClick={() => {
							void action.overlap((ctx) => held.plain.remove({ part: "recipe", id: recipe.id }, ctx));
							back();
						}}
						type="button"
					>
						<Icon name="trash" />
						Delete
					</button>
				</div>
			)}
		</>
	);
}

/** Thin lines, as Studio's icons: 24 by 24, 1.35 wide, round ends, no fill. */
const PATHS = {
	cup: "M5 9h11v5a5 5 0 01-5 5h-1a5 5 0 01-5-5zM16 10.5h1.5a2.5 2.5 0 010 5H16M8 3.5c0 1.5 1 1.5 1 3M11.5 3.5c0 1.5 1 1.5 1 3",
	pour: "M4 6h16l-6 7v5l-4 2v-7zM9 3h6",
	camera:
		"M4 8a2 2 0 012-2h2l1.5-2h5L16 6h2a2 2 0 012 2v9a2 2 0 01-2 2H6a2 2 0 01-2-2zM12 9.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7z",
	back: "M15 5l-7 7 7 7",
	right: "M9 6l6 6-6 6",
	down: "M6 9l6 6 6-6",
	plus: "M12 5v14M5 12h14",
	edit: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
	trash: "M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13",
	check: "M5 12.5l4.5 4.5L19 7",
	read: "M4 5h6a2 2 0 012 2v12a2 2 0 00-2-2H4zM20 5h-6a2 2 0 00-2 2v12a2 2 0 012-2h6z",
} as const;

function Icon({ name }: { readonly name: keyof typeof PATHS }) {
	return (
		<svg
			aria-hidden="true"
			className={styles.svg}
			fill="none"
			stroke="currentColor"
			strokeLinecap="round"
			strokeLinejoin="round"
			strokeWidth={1.35}
			viewBox="0 0 24 24"
		>
			<path d={PATHS[name]} />
		</svg>
	);
}

export const CoffeeIcon = () => <Icon name="cup" />;
