// A bean's page and a cup's. The bean: its bag, what it is, the next change, and its walk: every tasted cup on the
// compass in order, the grind beside each, with the history under it. A cup: its numbers, where it landed, and the
// change for the next one, with the button to brew it.
import { ErrorLine, useAction } from "@earendil-works/pi-roam/v1/web";
import { useRef, useState } from "react";
import { adviceFor, pointOf, seconds } from "./advice.ts";
import styles from "./coffee.module.css";
import { Compass, wordsOf } from "./compass.tsx";
import type { Bean, Brew, BrewMethod } from "./contract.ts";
import {
	Back,
	beanName,
	Cover,
	day,
	draftOfBrew,
	Field,
	type Go,
	type Held,
	Icon,
	METHOD,
	nextDraft,
	numbersLine,
	PICTURES,
	ratioOf,
	restOf,
	sendPhoto,
} from "./parts.tsx";
import { bagFlavors, flavorsOf } from "./wheel.tsx";

/** The change for the next brew, with its reason. */
export function NextCard({
	change,
	why,
	label,
}: {
	readonly change: string;
	readonly why: string;
	readonly label: string;
}) {
	return (
		<section className={styles.next}>
			<span className={styles.label}>{label}</span>
			<strong className={styles.change}>{change}</strong>
			<span className={styles.why}>{why}</span>
		</section>
	);
}

export function BeanPage({
	held,
	id,
	back,
	go,
}: {
	readonly held: Held;
	readonly id: string;
	readonly back: () => void;
	readonly go: Go;
}) {
	const bean = held.data.beans.find((each) => each.id === id);
	const brews = held.data.brews.filter((brew) => brew.bean === id);
	const methods = [...new Set(brews.map((brew) => brew.method))];
	const [method, setMethod] = useState<BrewMethod>(brews[0]?.method ?? "espresso");
	// A new bag opens with its fields, and they stay open while it is filled in.
	const [details, setDetails] = useState(bean !== undefined && bean.name === "");
	if (bean === undefined) return <Back label="Shelf" onPress={back} />;
	const mine = brews.filter((brew) => brew.method === method);
	const { draft, advice } = nextDraft(held, id, method);
	const rest = restOf(bean);
	const facts = [bean.roaster, bean.origin, bean.process, bean.variety, bean.roast].filter(Boolean).join(" · ");
	const walk = mine.slice(0, 12).reverse();
	const tasted = walk.filter((brew) => pointOf(brew).known);
	return (
		<>
			<Back label="Shelf" onPress={back} />
			<Cover bean={bean} className={styles.heroCover} />
			<h1 className={styles.title}>{beanName(bean)}</h1>
			{facts === "" ? null : <p className={styles.quietLine}>{facts}</p>}
			{rest === undefined ? null : (
				<p className={styles.quietLine}>{`Roasted ${bean.roasted} · day ${rest.days}, ${rest.window}`}</p>
			)}
			{bean.notes === "" ? null : <p className={styles.notes}>{bean.notes}</p>}
			{methods.length > 1 ? (
				<div className={styles.tabs} role="tablist">
					{methods.map((each) => (
						<button
							aria-selected={each === method}
							className={styles.tab}
							key={each}
							onClick={() => setMethod(each)}
							role="tab"
							type="button"
						>
							{METHOD[each]}
						</button>
					))}
				</div>
			) : null}
			{advice === undefined ? null : (
				<NextCard
					change={advice.change}
					label={`Next ${method === "espresso" ? "shot" : "pour over"}`}
					why={advice.why}
				/>
			)}
			<button className={styles.mainWide} onClick={() => go({ kind: "brew", draft })} type="button">
				{method === "espresso" ? "Pull a shot" : "Start a pour over"}
			</button>
			{tasted.length === 0 ? null : (
				<section className={styles.walk}>
					<h2 className={styles.groupName}>The walk to the middle</h2>
					<Compass cups={walk} label={`${tasted.length} cups of ${beanName(bean)} on the compass`} />
				</section>
			)}
			<Flavors bean={bean} brews={brews} />
			<h2 className={styles.groupName}>
				{mine.length === 0 ? "No cups yet" : `${mine.length} ${mine.length === 1 ? "cup" : "cups"}`}
			</h2>
			<Cups brews={mine} go={go} />
			<button className={styles.more} onClick={() => setDetails(!details)} type="button">
				<Icon name={details ? "down" : "right"} />
				Details
			</button>
			{details ? <BeanDetails back={back} bean={bean} held={held} /> : null}
		</>
	);
}

/** What he tasted in this bag, most often first, beside what the bag says. */
function Flavors({ bean, brews }: { readonly bean: Bean; readonly brews: readonly Brew[] }) {
	const counts = new Map<string, number>();
	for (const brew of brews)
		for (const flavor of flavorsOf(brew.flavors)) counts.set(flavor, (counts.get(flavor) ?? 0) + 1);
	const bag = bagFlavors(bean.notes);
	if (counts.size === 0) return null;
	const mine = [...counts].sort((a, b) => b[1] - a[1]);
	const agreed = mine.filter(([flavor]) => bag.has(flavor)).length;
	return (
		<section className={styles.flavorSum}>
			<h2 className={styles.groupName}>You taste</h2>
			<div className={styles.chips}>
				{mine.map(([flavor, times]) => (
					<span className={styles.flavorChip} data-bag={bag.has(flavor) || undefined} key={flavor}>
						{flavor}
						{times > 1 ? <span className={styles.times}>{` ×${times}`}</span> : null}
					</span>
				))}
			</div>
			{bag.size === 0 ? null : (
				<p className={styles.quietLine}>
					{agreed === 0
						? `The bag says ${[...bag].join(", ").toLowerCase()}; you haven't found it yet.`
						: `${agreed} of the bag's ${bag.size} notes found, outlined.`}
				</p>
			)}
		</section>
	);
}

/** Cups as rows: their numbers, where they landed, their stars. */
export function Cups({
	brews,
	go,
	name,
}: {
	readonly brews: readonly Brew[];
	readonly go: Go;
	readonly name?: (brew: Brew) => string;
}) {
	return (
		<div className={styles.list}>
			{brews.map((brew) => (
				<button className={styles.row} key={brew.id} onClick={() => go({ kind: "cup", id: brew.id })} type="button">
					<Icon name={brew.method === "pour" ? "pour" : "cup"} />
					<span className={styles.rowText}>
						<span className={styles.rowName}>{name?.(brew) ?? (numbersLine(brew) || METHOD[brew.method])}</span>
						<span className={styles.quiet}>
							{[
								name === undefined ? "" : numbersLine(brew),
								brew.tasted ? wordsOf(brew) : brew.taste,
								brew.flavors,
								brew.note,
							]
								.filter(Boolean)
								.join(" · ") || "not tasted"}
						</span>
					</span>
					<span className={styles.rowEnd}>
						{brew.rating > 0 ? <span className={styles.starsQuiet}>{"★".repeat(brew.rating)}</span> : null}
						<span>{day(brew.at)}</span>
					</span>
				</button>
			))}
		</div>
	);
}

function BeanDetails({ held, bean, back }: { readonly held: Held; readonly bean: Bean; readonly back: () => void }) {
	const action = useAction(held.plain);
	const picker = useRef<HTMLInputElement>(null);
	const id = bean.id;
	const save = (change: Partial<Bean>) => void action.overlap((ctx) => held.plain.saveBean({ id, ...change }, ctx));
	return (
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
			<ErrorLine text={action.error} />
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
						if (!confirm(`Delete ${beanName(bean)}? Its cups stay.`)) return;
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
	);
}

export function CupPage({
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
	readonly go: Go;
}) {
	const action = useAction(held.plain);
	const brew = held.data.brews.find((each) => each.id === id);
	if (brew === undefined) return <Back label="Bar" onPress={back} />;
	const bean = held.data.beans.find((each) => each.id === brew.bean);
	const recipe = held.data.recipes.find((each) => each.id === brew.recipe);
	const advice = adviceFor(brew, recipe, held.data.brews);
	const point = pointOf(brew);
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
	const again = () => {
		const { draft } = nextDraft(held, brew.bean, brew.method);
		go({ kind: "brew", draft });
	};
	return (
		<>
			<Back
				label={bean === undefined ? "Bar" : beanName(bean)}
				onPress={() => (bean === undefined ? back() : go({ kind: "bean", id: bean.id }))}
			/>
			<h1 className={styles.title}>{beanName(bean)}</h1>
			<p className={styles.quietLine}>{facts}</p>
			<p className={styles.numbersLine}>
				{[numbersLine(brew), ratioOf(brew)].filter(Boolean).join(" · ")}
				{brew.rating > 0 ? <span className={styles.starsQuiet}>{` ${"★".repeat(brew.rating)}`}</span> : null}
			</p>
			{brew.time > 0 && recipe !== undefined && recipe.time > 0 ? (
				<p className={styles.quietLine}>{`Target ${seconds(recipe.time)}`}</p>
			) : null}
			{point.known ? (
				<div className={styles.cupCompass}>
					<Compass label={`Landed ${wordsOf(point)}`} point={point} />
					<p className={styles.notes}>{[wordsOf(point), brew.flavors, brew.note].filter(Boolean).join(" — ")}</p>
				</div>
			) : brew.note === "" ? null : (
				<p className={styles.notes}>{brew.note}</p>
			)}
			<NextCard
				change={advice.change}
				label={`Next ${brew.method === "espresso" ? "shot" : "pour over"}`}
				why={advice.why}
			/>
			<button className={styles.mainWide} onClick={again} type="button">
				{fresh ? "Brew the next one" : "Brew again"}
			</button>
			<ErrorLine text={action.error} />
			<div className={styles.actions}>
				<button
					className={styles.ghost}
					onClick={() => go({ kind: "taste", draft: draftOfBrew(brew) })}
					type="button"
				>
					<Icon name="edit" />
					Taste again
				</button>
				<button
					className={styles.ghost}
					onClick={() => go({ kind: "brew", draft: draftOfBrew(brew) })}
					type="button"
				>
					<Icon name="edit" />
					Numbers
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
