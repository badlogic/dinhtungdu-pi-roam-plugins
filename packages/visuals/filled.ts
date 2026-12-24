// What was filled in, by drawing, kept on this device: a row scrolled out of sight is taken off the page and comes back
// as it was left, and a form that was sent opens again with what it said.

type State = Record<string, unknown>;

const STORED = "tung.visuals.filled";
/** The latest drawings kept. */
const KEPT = 60;
const DATE = "$date";

const filled = new Map<string, State>(read());

export function filledIn(key: string): State | undefined {
	return filled.get(shortOf(key));
}

export function fill(key: string, state: State): void {
	const short = shortOf(key);
	filled.delete(short);
	filled.set(short, state);
	if (filled.size > KEPT) filled.delete(filled.keys().next().value as string);
	try {
		localStorage.setItem(STORED, JSON.stringify([...filled], dated));
	} catch {
		// No room, or none allowed: it is kept until the page goes.
	}
}

function read(): [string, State][] {
	try {
		const stored: unknown = JSON.parse(localStorage.getItem(STORED) ?? "[]", (_, value) =>
			typeof value === "object" && value !== null && DATE in value ? new Date(value[DATE]) : value,
		);
		return Array.isArray(stored) ? stored : [];
	} catch {
		return [];
	}
}

/** A date as itself again after JSON, which would leave its words. */
function dated(this: unknown, key: string, value: unknown): unknown {
	const own = (this as State)[key];
	return own instanceof Date ? { [DATE]: own.getTime() } : value;
}

/** A drawing's key, its whole source in it, as a few letters (FNV-1a, twice for its chance of a clash). */
function shortOf(key: string): string {
	let [a, b] = [0x811c9dc5, 0x01000193];
	for (let at = 0; at < key.length; at++) {
		const unit = key.charCodeAt(at);
		a = Math.imul(a ^ unit, 0x01000193);
		b = Math.imul(b ^ unit, 0x5bd1e995);
	}
	return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}
