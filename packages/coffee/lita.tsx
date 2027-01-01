// The Lita on the page: the shot as it pulls, drawn over its profile's target; starting and stopping it (a person's alone,
// the server says so too); and shaping a key's profile and sending it to the machine.
import { Button, SegmentedControl } from "@earendil-works/elanor-react";
import { ErrorLine, useAction } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef, useState } from "react";
import styles from "./coffee.module.css";
import type { Recipe } from "./contract.ts";
import { describe, LIMITS, lengthOf, type Machine, machineOf, problemOf, type Stage, targetOf } from "./machine.ts";
import { type Held, Icon, Num, numberOf } from "./parts.tsx";

/** Lita Bridge reached the machine lately. */
export const litaNear = (held: Held) => held.data.lita.seen > Date.now() - 30_000;

/** The profile the chart aims at: the recipe's own, else the machine profile of a Lita key recipe. */
export function targetFor(held: Held, recipe: string): Machine | undefined {
	const mine = held.data.recipes.find((each) => each.id === recipe);
	return (
		machineOf(mine?.machine ?? "") ??
		held.data.recipes.map((each) => machineOf(each.machine)).find((each) => each !== undefined)
	);
}

const W = 340;
const H = 190;
const BAR = 12;
const FLOW = 8;

/** Pressure and flow over time: the target dashed, the shot solid. */
export function ShotChart({ target, points }: { readonly target?: Machine; readonly points: readonly number[][] }) {
	const last = points.at(-1)?.[0] ?? 0;
	const end = Math.max(30, target === undefined ? 0 : lengthOf(target) + 4, last + 4);
	const x = (t: number) => 28 + (Math.min(t, end) / end) * (W - 36);
	const yBar = (b: number) => H - 20 - (Math.min(b, BAR) / BAR) * (H - 34);
	const yFlow = (f: number) => H - 20 - (Math.min(f, FLOW) / FLOW) * (H - 34);
	const line = (y: (value: number) => number, at: number) =>
		points.map((p, i) => `${i === 0 ? "M" : "L"}${x(p[0] ?? 0).toFixed(1)} ${y(p[at] ?? 0).toFixed(1)}`).join(" ");
	const segments = target === undefined ? [] : targetOf(target);
	const ticks = Array.from({ length: Math.floor(end / 10) + 1 }, (_, i) => i * 10);
	return (
		<svg
			aria-label={
				points.length > 0 ? `${Math.round(last)} seconds, ${points.at(-1)?.[1] ?? 0} bar` : "The profile's target"
			}
			className={styles.chart}
			role="img"
			viewBox={`0 0 ${W} ${H}`}
		>
			{[3, 6, 9].map((b) => (
				<g key={b}>
					<line className={styles.chartGrid} x1={28} x2={W - 8} y1={yBar(b)} y2={yBar(b)} />
					<text className={styles.chartWord} fontSize={9} textAnchor="end" x={24} y={yBar(b) + 3}>
						{b}
					</text>
				</g>
			))}
			{ticks.map((t) => (
				<text className={styles.chartWord} fontSize={9} key={t} textAnchor="middle" x={x(t)} y={H - 6}>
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
					<path className={styles.chartFlow} d={line(yFlow, 2)} />
					<path className={styles.chartPressure} d={line(yBar, 1)} />
				</>
			) : null}
		</svg>
	);
}

/** The shot live: its numbers, its curve over the target, and the one button, held to start and tapped to stop. */
export function LiveShot({ held, target }: { readonly held: Held; readonly target?: Machine }) {
	const lita = held.data.lita;
	const action = useAction(held.plain);
	const keeper = useAction(held.plain);
	const [pressed, setPressed] = useState(0);
	const [holding, setHolding] = useState(false);
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
	// While this screen is open, Lita Bridge stays connected: a shot started on the machine draws from its first second.
	useEffect(() => {
		const keep = () => void keeper.overlap((ctx) => held.plain.hold({}, ctx));
		keep();
		const every = setInterval(keep, 10_000);
		return () => clearInterval(every);
	}, [held, keeper]);
	const points = lita.active || lita.started > pressed - 60_000 ? lita.points : [];
	const now = points.at(-1);
	const send = (action_: "start" | "stop") => {
		setPressed(Date.now());
		void action.overlap((ctx) => held.plain.shot({ action: action_ }, ctx));
	};
	const letGo = () => {
		clearTimeout(timer.current);
		setHolding(false);
	};
	const answer = lita.resultAt > pressed && pressed > 0 ? lita.result : "";
	return (
		<section className={styles.live}>
			<div className={styles.readouts}>
				<Readout label="s" value={now === undefined ? "–" : (now[0] ?? 0).toFixed(1)} />
				<Readout label="bar" value={now === undefined ? "–" : (now[1] ?? 0).toFixed(1)} />
				<Readout label="ml/s" value={now === undefined ? "–" : String(now[2] ?? 0)} />
				<Readout label="ml" value={now === undefined ? "–" : String(now[3] ?? 0)} />
			</div>
			<ShotChart points={points} target={target} />
			<p className={styles.quietLine}>
				{lita.active
					? "Pulling. Tap Stop to end it early."
					: target === undefined
						? `Brew boiler ${lita.brewTemp.toFixed(1)}°C.`
						: `${describe(target)} · brew boiler ${lita.brewTemp.toFixed(1)}°C`}
			</p>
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
					pending={action.pending}
				>
					{holding ? "Keep holding" : "Hold to start"}
				</Button>
			)}
			{answer === "" ? null : <p className={styles.quietLine}>{lita.resultOk ? answer : `Not done: ${answer}`}</p>}
			<ErrorLine text={action.error} />
		</section>
	);
}

function Readout({ label, value }: { readonly label: string; readonly value: string }) {
	return (
		<span className={styles.readout}>
			<strong>{value}</strong>
			<span className={styles.label}>{label}</span>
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

/** A key's profile: its stages, where it stops, a preview, and Send to key. Saving keeps it in Coffee; sending writes it. */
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
			<div className={styles.editorHead}>
				<span className={styles.label}>Key on the Lita</span>
				<SegmentedControl.Root<string>
					aria-label="Key"
					density="compact"
					onValueChange={([key]) => key !== undefined && setMachine({ ...machine, key: Number(key) })}
					value={[String(machine.key)]}
				>
					{["1", "2", "3", "4"].map((key) => (
						<SegmentedControl.Item key={key} value={key}>
							{key}
						</SegmentedControl.Item>
					))}
				</SegmentedControl.Root>
			</div>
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
						void action.overlap((ctx) => held.plain.sendProfile({ recipe: recipe.id, key: machine.key }, ctx));
					}}
					pending={action.pending}
				>
					{`Send to key ${machine.key}`}
				</Button>
			</div>
			<p className={styles.quietLine}>
				{answer !== ""
					? lita.resultOk
						? `${answer}. The old profile is backed up.`
						: `Not sent: ${answer}`
					: litaNear(held)
						? "Sending backs up the key first, then reads it back."
						: "The Lita isn't in reach: save it now, send it when it is."}
			</p>
		</section>
	);
}
