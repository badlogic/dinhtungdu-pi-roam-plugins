// The Lita on the page: the shot as it pulls, drawn over its profile's target; starting and stopping it (a person's alone,
// the server says so too); and shaping a key's profile and sending it to the machine.
import { Button, Chip, SegmentedControl } from "@earendil-works/elanor-react";
import { ErrorLine, useAction } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef, useState } from "react";
import styles from "./coffee.module.css";
import type { Recipe } from "./contract.ts";
import { describe, LIMITS, lengthOf, type Machine, machineOf, problemOf, type Stage, targetOf } from "./machine.ts";
import { type Held, Icon, Num, numberOf } from "./parts.tsx";

/** Lita Bridge reached the machine lately. */
export const litaNear = (held: Held) => held.data.lita.seen > Date.now() - 30_000;

/** The scale weighs now: it needs no Lita. Its weight in grams, or undefined. */
export const scaleWeight = (held: Held): number | undefined =>
	held.data.lita.scale !== "" && held.data.lita.weight >= 0 && held.data.lita.scaleAt > Date.now() - 5000
		? held.data.lita.weight
		: undefined;

/** The recipe a shot runs: the brew's own when it has a machine profile, else the first Lita key recipe. */
export function machineRecipe(held: Held, recipe: string): Recipe | undefined {
	const mine = held.data.recipes.find((each) => each.id === recipe);
	return machineOf(mine?.machine ?? "") !== undefined
		? mine
		: held.data.recipes.find((each) => machineOf(each.machine) !== undefined);
}

const W = 340;
const H = 200;
const BAR = 12;
const FLOW = 8;
/** Pressure above this marks extraction; below it, before it, is preinfusion. */
const EXTRACTING = 4;

/** When extraction began: the first stage at EXTRACTING bar or more in the target, else the first such sample. */
export function extractionStart(points: readonly number[][], target?: Machine): number | undefined {
	if (target !== undefined) {
		let at = 0;
		for (const stage of target.stages) {
			if (!stage.byFlow && stage.pressure >= EXTRACTING) return at;
			at += stage.seconds + stage.wait;
		}
	}
	return points.find((p) => (p[1] ?? 0) >= EXTRACTING)?.[0];
}

/**
 * Pressure and flow over time on a dotted grid, as an instrument draws it: the target dashed, the shot solid, preinfusion
 * shaded and named, and the live values riding on the newest point.
 */
export function ShotChart({
	target,
	points,
	live,
}: {
	readonly target?: Machine;
	readonly points: readonly number[][];
	/** Tag the newest point with its values. */
	readonly live?: boolean;
}) {
	const last = points.at(-1);
	const end = Math.max(30, target === undefined ? 0 : lengthOf(target) + 4, (last?.[0] ?? 0) + 4);
	const left = 22;
	const x = (t: number) => left + (Math.min(t, end) / end) * (W - left - 8);
	const top = 8;
	const bottom = H - 18;
	const yBar = (b: number) => bottom - (Math.min(b, BAR) / BAR) * (bottom - top);
	const yFlow = (f: number) => bottom - (Math.min(f, FLOW) / FLOW) * (bottom - top);
	const line = (y: (value: number) => number, at: number) =>
		points.map((p, i) => `${i === 0 ? "M" : "L"}${x(p[0] ?? 0).toFixed(1)} ${y(p[at] ?? 0).toFixed(1)}`).join(" ");
	// Grams, when a scale weighed, on a scale of their own: up to the stop, or what was poured, whichever is more.
	const weighed = points.filter((p) => (p[4] ?? -1) >= 0);
	const most = Math.max(40, target?.weightMode ? target.totalWeight : 0, ...weighed.map((p) => (p[4] ?? 0) + 5));
	const yGram = (g: number) => bottom - (Math.max(0, Math.min(g, most)) / most) * (bottom - top);
	const gramLine = weighed
		.map((p, i) => `${i === 0 ? "M" : "L"}${x(p[0] ?? 0).toFixed(1)} ${yGram(p[4] ?? 0).toFixed(1)}`)
		.join(" ");
	const segments = target === undefined ? [] : targetOf(target);
	const split = extractionStart(points, target);
	const dots: { cx: number; cy: number }[] = [];
	for (let t = 0; t <= end; t += 2.5) for (let b = 0; b <= BAR; b += 1) dots.push({ cx: x(t), cy: yBar(b) });
	return (
		<svg
			aria-label={
				last !== undefined ? `${Math.round(last[0] ?? 0)} seconds, ${last[1] ?? 0} bar` : "The profile's target"
			}
			className={styles.chart}
			role="img"
			viewBox={`0 0 ${W} ${H}`}
		>
			{dots.map((dot) => (
				<circle className={styles.chartDot} cx={dot.cx} cy={dot.cy} key={`${dot.cx}-${dot.cy}`} r={0.8} />
			))}
			{split === undefined || split <= 0 ? null : (
				<>
					<rect className={styles.chartPhase} height={bottom - top} width={x(split) - x(0)} x={x(0)} y={top} />
					<line className={styles.chartMark} x1={x(split)} x2={x(split)} y1={top} y2={bottom} />
					<text className={styles.chartPhaseWord} fontSize={8} x={x(0) + 4} y={top + 10}>
						PREINFUSE
					</text>
					<text className={styles.chartPhaseWord} fontSize={8} x={x(split) + 4} y={top + 10}>
						EXTRACT
					</text>
				</>
			)}
			{[0, 3, 6, 9, 12].map((b) => (
				<text className={styles.chartWord} fontSize={8} key={b} textAnchor="end" x={left - 5} y={yBar(b) + 3}>
					{b}
				</text>
			))}
			{Array.from({ length: Math.floor(end / 10) + 1 }, (_, i) => i * 10).map((t) => (
				<text className={styles.chartWord} fontSize={8} key={t} textAnchor="middle" x={x(t)} y={H - 4}>
					{`${t}s`}
				</text>
			))}
			{segments.map((segment) => {
				const y = segment.byFlow ? yFlow(segment.value) : yBar(segment.value);
				return (
					<line
						className={segment.byFlow ? styles.chartTargetFlow : styles.chartTarget}
						key={`${segment.from}-${segment.to}`}
						x1={x(segment.from)}
						x2={x(segment.to)}
						y1={y}
						y2={y}
					/>
				);
			})}
			{points.length > 1 ? (
				<>
					{weighed.length > 1 ? <path className={styles.chartWeight} d={gramLine} /> : null}
					<path className={styles.chartFlow} d={line(yFlow, 2)} />
					<path className={styles.chartPressure} d={line(yBar, 1)} />
				</>
			) : null}
			{weighed.length > 1 ? (
				<text className={styles.chartWord} fontSize={8} textAnchor="end" x={W - 8} y={top + 10}>
					{`${Math.round(most)} g`}
				</text>
			) : null}
			{live && last !== undefined ? (
				<>
					<line className={styles.chartCursor} x1={x(last[0] ?? 0)} x2={x(last[0] ?? 0)} y1={top} y2={bottom} />
					<circle className={styles.chartFlowPoint} cx={x(last[0] ?? 0)} cy={yFlow(last[2] ?? 0)} r={3} />
					<circle className={styles.chartPressurePoint} cx={x(last[0] ?? 0)} cy={yBar(last[1] ?? 0)} r={4} />
					<Tag
						flow={false}
						text={`${(last[1] ?? 0).toFixed(1)} bar`}
						x={x(last[0] ?? 0)}
						y={yBar(last[1] ?? 0) - 18}
					/>
					<Tag flow text={`${(last[2] ?? 0).toFixed(1)} ml/s`} x={x(last[0] ?? 0)} y={yFlow(last[2] ?? 0) + 4} />
				</>
			) : null}
		</svg>
	);
}

/** A value riding on the live point, kept inside the chart. */
function Tag({
	text,
	x,
	y,
	flow,
}: {
	readonly text: string;
	readonly x: number;
	readonly y: number;
	readonly flow: boolean;
}) {
	const width = 54;
	const left = Math.min(x + 6, W - width - 4);
	return (
		<g transform={`translate(${left.toFixed(1)},${Math.max(2, Math.min(y, H - 34)).toFixed(1)})`}>
			<rect className={flow ? styles.chartTagFlow : styles.chartTag} height={14} rx={3} width={width} />
			<text className={styles.chartTagWord} fontSize={9} textAnchor="middle" x={width / 2} y={10}>
				{text}
			</text>
		</g>
	);
}

/** A shot's phases as a table: preinfusion, extraction and the whole, with time, volume, peak pressure and mean flow. */
export function PhaseTable({ points, target }: { readonly points: readonly number[][]; readonly target?: Machine }) {
	if (points.length < 2) return null;
	const split = extractionStart(points, target) ?? 0;
	const row = (from: number, to: number) => {
		const inside = points.filter((p) => (p[0] ?? 0) >= from && (p[0] ?? 0) <= to);
		if (inside.length === 0) return undefined;
		const first = inside[0] ?? [];
		const last = inside.at(-1) ?? [];
		const seconds = (last[0] ?? 0) - (first[0] ?? 0);
		const volume = (last[3] ?? 0) - (from === 0 ? 0 : (first[3] ?? 0));
		const peak = Math.max(...inside.map((p) => p[1] ?? 0));
		const flow = inside.reduce((total, p) => total + (p[2] ?? 0), 0) / inside.length;
		const grams = (last[4] ?? -1) >= 0 ? (last[4] ?? 0) - (from === 0 ? 0 : Math.max(0, first[4] ?? 0)) : undefined;
		return { seconds, volume, peak, flow, grams };
	};
	const end = points.at(-1)?.[0] ?? 0;
	const weighed = (points.at(-1)?.[4] ?? -1) >= 0;
	const rows: [string, ReturnType<typeof row>][] = [
		["Preinfuse", split > 0 ? row(0, split) : undefined],
		["Extract", row(split, end)],
		["Total", row(0, end)],
	];
	return (
		<table className={styles.phases}>
			<thead>
				<tr>
					<th />
					<th>s</th>
					<th>ml</th>
					{weighed ? <th>g</th> : null}
					<th>peak bar</th>
					<th>ml/s</th>
				</tr>
			</thead>
			<tbody>
				{rows.map(([name, values]) =>
					values === undefined ? null : (
						<tr key={name}>
							<th>{name}</th>
							<td>{values.seconds.toFixed(1)}</td>
							<td>{Math.round(values.volume)}</td>
							{weighed ? <td>{values.grams === undefined ? "–" : values.grams.toFixed(1)}</td> : null}
							<td>{values.peak.toFixed(1)}</td>
							<td>{values.flow.toFixed(1)}</td>
						</tr>
					),
				)}
			</tbody>
		</table>
	);
}

/** The shot live, as an instrument: the machine's line, the time, the curve, the numbers; then the one button. */
export function LiveShot({ held, recipe }: { readonly held: Held; readonly recipe: string }) {
	const running = machineRecipe(held, recipe);
	const target = machineOf(running?.machine ?? "");
	const lita = held.data.lita;
	const action = useAction(held.plain);
	const [pressed, setPressed] = useState(0);
	const [holding, setHolding] = useState(false);
	const [opened] = useState(Date.now());
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
	// The running shot, or the last one while it is fresh (this screen saw it, or it ended in the last minute).
	const points = lita.active || lita.started > opened - 60_000 ? lita.points : [];
	const now = points.at(-1);
	const send = (what: "start" | "stop") => {
		setPressed(Date.now());
		void action.overlap((ctx) =>
			held.plain.shot(
				what === "start" && running !== undefined ? { action: what, recipe: running.id } : { action: what },
				ctx,
			),
		);
	};
	const letGo = () => {
		clearTimeout(timer.current);
		setHolding(false);
	};
	const answer = lita.resultAt > pressed && pressed > 0 ? lita.result : "";
	// After a start, the shot takes a moment to show: meanwhile the button waits, so a second hold can't press the machine's
	// button again, which stops the shot it toggles.
	const starting =
		pressed > 0 && !lita.active && Date.now() - pressed < 8000 && !(lita.resultAt > pressed && !lita.resultOk);
	const [, tick] = useState(0);
	useEffect(() => {
		if (!starting) return;
		const again = setTimeout(() => tick((n) => n + 1), 1000);
		return () => clearTimeout(again);
	});
	const state = lita.active ? "extracting" : points.length > 0 ? "done" : "ready";
	const stop = target === undefined ? 0 : target.weightMode ? target.totalWeight : target.totalFlow;
	return (
		<section className={styles.live}>
			<div className={styles.instrument}>
				<p className={styles.telemetry}>
					<span>
						GROUP <b>{`${lita.brewTemp.toFixed(1)}°`}</b>
					</span>
					<span>
						STEAM <b>{`${Math.round(lita.steamTemp)}°`}</b>
					</span>

					<span>
						STOP <b>{stop > 0 ? `${stop} ${target?.weightMode ? "g" : "ml"}` : "—"}</b>
					</span>
					<span>
						SCALE <b>{scaleWeight(held) === undefined ? "—" : `${scaleWeight(held)?.toFixed(1)} g`}</b>
					</span>
				</p>
				<div className={styles.clock}>
					<strong>{now === undefined ? "0.0" : (now[0] ?? 0).toFixed(1)}</strong>
					<span>s</span>
					<Chip.Root
						className={styles.state}
						semantic={state === "extracting" ? "positive" : "neutral"}
						variant="outline"
					>
						<Chip.Label>{state.toUpperCase()}</Chip.Label>
					</Chip.Root>
				</div>
				<ShotChart live={lita.active} points={points} target={target} />
			</div>
			<div className={styles.readouts}>
				<Readout label="BAR" value={now === undefined ? "–" : (now[1] ?? 0).toFixed(1)} />
				<Readout flow label="ML/S" value={now === undefined ? "–" : (now[2] ?? 0).toFixed(1)} />
				<Readout
					label="G"
					value={
						now !== undefined && (now[4] ?? -1) >= 0
							? (now[4] ?? 0).toFixed(1)
							: (scaleWeight(held)?.toFixed(1) ?? "–")
					}
					weight
				/>
				<Readout
					label={stop > 0 && !target?.weightMode ? `ML · /${stop}` : "ML"}
					value={now === undefined ? "–" : String(now[3] ?? 0)}
				/>
			</div>
			<PhaseTable points={points} target={target} />
			{lita.active ? (
				<Button className={styles.huge} hierarchy="primary" onClick={() => send("stop")} semantic="negative">
					Stop
				</Button>
			) : (
				<Button
					className={styles.huge}
					data-holding={holding || undefined}
					hierarchy="primary"
					onClick={(event) => {
						// A keyboard's press starts at once; a finger or pointer holds.
						if (event.detail === 0) send("start");
					}}
					onPointerCancel={letGo}
					onPointerDown={() => {
						setHolding(true);
						timer.current = setTimeout(() => {
							setHolding(false);
							send("start");
						}, 450);
					}}
					onPointerLeave={letGo}
					onPointerUp={letGo}
					disabled={starting}
					pending={action.pending}
				>
					{starting ? "Starting…" : holding ? "Keep holding" : "Hold to start"}
				</Button>
			)}
			{answer === "" ? null : <p className={styles.quietLine}>{lita.resultOk ? answer : `Not done: ${answer}`}</p>}
			<ErrorLine text={action.error} />
		</section>
	);
}

function Readout({
	label,
	value,
	flow,
	weight,
}: {
	readonly label: string;
	readonly value: string;
	readonly flow?: boolean;
	readonly weight?: boolean;
}) {
	return (
		<span className={styles.readout} data-flow={flow || undefined} data-weight={weight || undefined}>
			<strong>{value}</strong>
			<span>{label}</span>
		</span>
	);
}

const NEW_MACHINE: Machine = {
	key: 1,
	weightMode: false,
	variablePressure: true,
	totalFlow: 45,
	totalWeight: 0,
	stages: [
		{ seconds: 7, pressure: 3, flow: 0, wait: 0, byFlow: false },
		{ seconds: 20, pressure: 9, flow: 0, wait: 0, byFlow: false },
	],
};

/** A machine profile: its stages, where it stops, a preview. Saving keeps it in Coffee; Set on the button writes it to the Lita. */
export function ProfileEditor({ held, recipe }: { readonly held: Held; readonly recipe: Recipe }) {
	const action = useAction(held.plain);
	const [machine, setMachine] = useState<Machine>(() => machineOf(recipe.machine) ?? NEW_MACHINE);
	const [sentAt, setSentAt] = useState(0);
	const problem = problemOf(machine);
	const setStage = (index: number, change: Partial<Stage>) =>
		setMachine({
			...machine,
			stages: machine.stages.map((stage, i) => (i === index ? { ...stage, ...change } : stage)),
		});
	const save = () =>
		action.overlap((ctx) =>
			held.plain.saveRecipe(
				{ id: recipe.id, machine: JSON.stringify(machine), profile: describe(machine), time: lengthOf(machine) },
				ctx,
			),
		);
	const lita = held.data.lita;
	const answer = sentAt > 0 && lita.resultAt > sentAt ? lita.result : "";
	return (
		<section className={styles.editor}>
			<ShotChart points={[]} target={machine} />
			{machine.stages.map((stage, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: stages have no id of their own; their place is who they are
				<div className={styles.stage} key={index}>
					<span className={styles.stageNumber}>{index + 1}</span>
					<Num
						label="s"
						onChange={(value) => setStage(index, { seconds: Math.round(numberOf(value)) })}
						value={String(stage.seconds)}
					/>
					<Num
						label={stage.byFlow ? "ml/s" : "bar"}
						onChange={(value) =>
							setStage(index, stage.byFlow ? { flow: numberOf(value) } : { pressure: numberOf(value) })
						}
						value={String(stage.byFlow ? stage.flow : stage.pressure)}
					/>
					<SegmentedControl.Root<string>
						aria-label="Aim at"
						density="compact"
						onValueChange={([by]) => by !== undefined && setStage(index, { byFlow: by === "flow" })}
						value={[stage.byFlow ? "flow" : "bar"]}
					>
						<SegmentedControl.Item value="bar">bar</SegmentedControl.Item>
						<SegmentedControl.Item value="flow">ml/s</SegmentedControl.Item>
					</SegmentedControl.Root>
					<Button
						aria-label={`Remove stage ${index + 1}`}
						disabled={machine.stages.length === 1}
						hierarchy="tertiary"
						iconStart={<Icon name="trash" />}
						onClick={() => setMachine({ ...machine, stages: machine.stages.filter((_, i) => i !== index) })}
					/>
				</div>
			))}
			<Button
				className={styles.fold}
				disabled={machine.stages.length >= LIMITS.stages}
				hierarchy="tertiary"
				iconStart={<Icon name="plus" />}
				onClick={() =>
					setMachine({
						...machine,
						stages: [
							...machine.stages,
							machine.stages.at(-1) ?? { seconds: 10, pressure: 6, flow: 0, wait: 0, byFlow: false },
						],
					})
				}
			>
				Add stage
			</Button>
			<div className={styles.editorHead}>
				<span className={styles.label}>Stops at</span>
				<SegmentedControl.Root<string>
					aria-label="Stops by"
					density="compact"
					onValueChange={([by]) => by !== undefined && setMachine({ ...machine, weightMode: by === "g" })}
					value={[machine.weightMode ? "g" : "ml"]}
				>
					<SegmentedControl.Item value="ml">ml</SegmentedControl.Item>
					<SegmentedControl.Item value="g">g</SegmentedControl.Item>
				</SegmentedControl.Root>
			</div>
			<Num
				label={machine.weightMode ? "g in the cup" : "ml through the puck"}
				onChange={(value) =>
					setMachine(
						machine.weightMode
							? { ...machine, totalWeight: Math.round(numberOf(value)) }
							: { ...machine, totalFlow: Math.round(numberOf(value)) },
					)
				}
				value={String(machine.weightMode ? machine.totalWeight : machine.totalFlow)}
			/>
			<p className={styles.quietLine}>{problem ?? describe(machine)}</p>
			<ErrorLine text={action.error} />
			<div className={styles.actions}>
				<Button
					disabled={problem !== undefined}
					hierarchy="secondary"
					onClick={() => void save()}
					pending={action.pending}
				>
					Save
				</Button>
				<Button
					disabled={problem !== undefined || !litaNear(held)}
					hierarchy="primary"
					onClick={async () => {
						if ((await save()).kind !== "done") return;
						setSentAt(Date.now());
						void action.overlap((ctx) => held.plain.sendProfile({ recipe: recipe.id }, ctx));
					}}
					pending={action.pending}
				>
					Set on the button
				</Button>
			</div>
			<p className={styles.quietLine}>
				{answer !== ""
					? lita.resultOk
						? `${answer[0]?.toUpperCase() ?? ""}${answer.slice(1)}. The old one is backed up.`
						: `Not sent: ${answer}`
					: litaNear(held)
						? "Hold to start runs it from Coffee as it is. Set on the button, the machine's own button runs it too."
						: "The Lita isn't in reach: save it now, set it when it is."}
			</p>
		</section>
	);
}

/** The scale on a Brew screen without the Lita: its grams, large, and Tare. */
export function ScaleLine({ held, grams }: { readonly held: Held; readonly grams: number }) {
	const action = useAction(held.plain);
	return (
		<div className={styles.scaleLine}>
			<span className={styles.scaleGrams}>
				<strong>{grams.toFixed(1)}</strong>
				<span>{`g · ${held.data.lita.scale}`}</span>
			</span>
			<Button
				hierarchy="tertiary"
				onClick={() => void action.overlap((ctx) => held.plain.tare({}, ctx))}
				pending={action.pending}
			>
				Tare
			</Button>
		</div>
	);
}
