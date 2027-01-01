// A profile as the Lita holds it in a key: stages of pressure or flow, and where the shot stops. The same shape as Lita
// Bridge's profiles.json (`lita/main.swift`, `decode`) and what it writes (`encode`). Shared by the server and the page.

export type Stage = { seconds: number; pressure: number; flow: number; wait: number; byFlow: boolean };
export type Machine = {
	key: number;
	weightMode: boolean;
	variablePressure: boolean;
	totalFlow: number;
	totalWeight: number;
	/** The slot's 7 header registers as read, kept for the flags a write doesn't change. */
	header?: number[];
	stages: Stage[];
};

/** What the machine should be asked: as Lita Bridge checks it before writing. */
export const LIMITS = { stages: 10, seconds: 120, bar: 12, flow: 10, wait: 30, weight: 100, volume: 200 };

export function machineOf(text: string): Machine | undefined {
	if (text === "") return undefined;
	try {
		const value = JSON.parse(text) as Machine;
		return Array.isArray(value.stages) ? value : undefined;
	} catch {
		return undefined;
	}
}

/** Why the machine wouldn't take it, or undefined when it would. */
export function problemOf(machine: Machine): string | undefined {
	if (machine.stages.length < 1 || machine.stages.length > LIMITS.stages) return `1 to ${LIMITS.stages} stages`;
	if (
		machine.weightMode
			? !(machine.totalWeight > 0 && machine.totalWeight <= LIMITS.weight)
			: !(machine.totalFlow > 0 && machine.totalFlow <= LIMITS.volume)
	)
		return machine.weightMode ? `Stop at 1 to ${LIMITS.weight} g` : `Stop at 1 to ${LIMITS.volume} ml`;
	for (const stage of machine.stages) {
		if (!(stage.seconds >= 0 && stage.seconds <= LIMITS.seconds)) return `A stage lasts 0 to ${LIMITS.seconds} s`;
		if (
			stage.byFlow
				? !(stage.flow >= 0 && stage.flow <= LIMITS.flow)
				: !(stage.pressure >= 0 && stage.pressure <= LIMITS.bar)
		)
			return stage.byFlow ? `Flow 0 to ${LIMITS.flow} ml/s` : `Pressure 0 to ${LIMITS.bar} bar`;
	}
	return undefined;
}

/** A profile in words: "12 s at 2 mL/s → 25 s at 8.5 bar · to 70 mL". */
export function describe(machine: Machine): string {
	const stages = machine.stages.map((stage) => {
		const what = stage.byFlow || stage.pressure === 0 ? `${stage.flow} mL/s` : `${stage.pressure} bar`;
		const pause = stage.wait > 0 ? `, wait ${stage.wait} s` : "";
		return stage.seconds > 0 ? `${stage.seconds} s at ${what}${pause}` : what;
	});
	const until = machine.weightMode
		? machine.totalWeight > 0
			? `to ${machine.totalWeight} g`
			: ""
		: machine.totalFlow > 0
			? `to ${machine.totalFlow} mL`
			: "";
	return [stages.join(" → "), until].filter(Boolean).join(" · ");
}

export const lengthOf = (machine: Machine) =>
	machine.stages.reduce((total, stage) => total + stage.seconds + stage.wait, 0);

/** The target as segments over time: each stage holds its pressure or flow for its seconds. */
export function targetOf(machine: Machine): { from: number; to: number; byFlow: boolean; value: number }[] {
	let at = 0;
	return machine.stages.map((stage) => {
		const segment = {
			from: at,
			to: at + stage.seconds,
			byFlow: stage.byFlow,
			value: stage.byFlow ? stage.flow : stage.pressure,
		};
		at += stage.seconds + stage.wait;
		return segment;
	});
}
