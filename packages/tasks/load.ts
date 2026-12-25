// What a machine carries: its numbers as a command reads them, and what they mean for starting work there. Values in,
// values out; `machine.ts` does the reading.

/** One look at a machine. Sizes in MB, but for the disk. */
export type Reading = {
	/** When (epoch ms). */
	readonly at: number;
	readonly cores: number;
	/** How much waits to run, over the last minute. */
	readonly load: number;
	readonly free: number;
	readonly memory: number;
	/** The system itself says that memory runs out. */
	readonly pressed: boolean;
	readonly diskGb: number;
	/** Test browsers running, whoever started them, and those a test run that ended left behind. */
	readonly browsers: number;
	readonly left: number;
};

/** `busy`: what can wait for a calm moment waits. `full`: nothing more begins by itself. */
export type Pace = "calm" | "busy" | "full";

/** Prints the numbers as `name=value`, on macOS and Linux. `$1`: a folder on the disk that counts. */
export const LOOK = `
if [ "$(uname)" = Darwin ]; then
	echo "cores=$(sysctl -n hw.ncpu)"
	echo "load=$(sysctl -n vm.loadavg | awk '{print $2}')"
	echo "memory=$(($(sysctl -n hw.memsize) / 1048576))"
	echo "pressure=$(sysctl -n kern.memorystatus_vm_pressure_level 2>/dev/null)"
	vm_stat | awk '/page size of/ {size=$8} /^Pages (free|inactive|speculative|purgeable)/ {gsub(/\\./, "", $NF); pages+=$NF} END {printf "free=%d\\n", pages*size/1048576}'
else
	echo "cores=$(getconf _NPROCESSORS_ONLN)"
	echo "load=$(cut -d' ' -f1 /proc/loadavg)"
	awk '/^MemTotal/ {printf "memory=%d\\n", $2/1024} /^MemAvailable/ {printf "free=%d\\n", $2/1024}' /proc/meminfo
fi
echo "disk=$(df -Pk "$1" | awk 'END {print int($4/1048576)}')"
ps -Ao ppid=,args= | awk '/chrome-headless|--headless|headless_shell/ && !/--type=|awk/ {if ($1 == 1) left++; else on++} END {printf "browsers=%d\\nleft=%d\\n", on, left}'
`;

/** What `LOOK` printed; `undefined` where it says nothing to go by. */
export function readingOf(printed: string, at: number): Reading | undefined {
	const all = new Map(
		printed.split("\n").map((line) => {
			const [name = "", value = ""] = line.split("=");
			return [name.trim(), Number(value.trim() || Number.NaN)] as const;
		}),
	);
	const of = (name: string, without = 0) => {
		const value = all.get(name);
		return value === undefined || !Number.isFinite(value) ? without : value;
	};
	const cores = of("cores");
	const load = of("load", -1);
	if (cores < 1 || load < 0) return undefined;
	const memory = of("memory");
	const free = of("free", memory);
	return {
		at,
		cores,
		load,
		free,
		memory,
		// macOS says 4 when it is critical; Linux has no word of its own for it.
		pressed: of("pressure") >= 4 || (all.get("pressure") === undefined && memory > 0 && free < memory * 0.04),
		diskGb: of("disk", -1),
		browsers: of("browsers"),
		left: of("left"),
	};
}

/** Times its cores a load has to be to count as too much, and as little enough again to go on. */
const TOO_MUCH = 2.5;
const EASED = 1.5;
/** How long it has to be too much before anything is held back for it (ms): a build's first seconds are no reason. */
export const LASTING = 2 * 60_000;
/** How long readings are kept, and how old the newest may be to still say something (ms). */
export const KEPT = 10 * 60_000;

/** What `readings`, oldest first, say after `was`. A machine that can't be read counts as calm. */
export function paceOf(readings: readonly Reading[], was: Pace): Pace {
	const last = readings.at(-1);
	if (last === undefined) return "calm";
	const over = ({ load, cores, pressed }: Reading) => load >= cores * TOO_MUCH || pressed;
	const since = readings.findLast((one) => !over(one))?.at ?? Number.NEGATIVE_INFINITY;
	const first = readings.find((one) => one.at > since);
	if (over(last) && first !== undefined && last.at - first.at >= LASTING) return "full";
	if (was === "full" && (last.load >= last.cores * EASED || last.pressed)) return "full";
	return last.load >= last.cores || last.pressed ? "busy" : "calm";
}

/** A machine in one line, for the agent that decides what runs. */
export function machineLine(
	name: string,
	reading: Reading | undefined,
	pace: Pace,
	pieces: { readonly here: number },
): string {
	if (reading === undefined) return `${name}: its load can't be read; ${count(pieces.here, "piece")} at work`;
	const { cores, load, free, memory, diskGb, browsers, left } = reading;
	const words = { calm: "has room", busy: "busy", full: "overloaded, nothing more begins by itself" }[pace];
	return [
		`${name}: ${words}. Load ${Math.round(load * 10) / 10} on ${cores} cores`,
		...(memory > 0 ? [`${gb(free)} of ${gb(memory)} GB memory free`] : []),
		...(diskGb >= 0 ? [`${diskGb} GB disk free`] : []),
		`${count(pieces.here, "piece")} at work`,
		...(browsers > 0 ? [count(browsers, "test browser")] : []),
		...(left > 0 ? [`${count(left, "test browser")} left behind by runs that ended`] : []),
	].join(", ");
}

const gb = (mb: number) => Math.round(mb / 102.4) / 10;
const count = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;
