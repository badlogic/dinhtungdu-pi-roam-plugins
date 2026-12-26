// One after another (`Turns`): what is done under one key waits for what was asked before it under the same key, so each
// sees what the one before it did. In memory, for the plugin's life on the server.

/** Keys with something under way, each with the end of its last turn. */
export class Turns {
	readonly #last = new Map<string, Promise<unknown>>();

	/** Runs `act` after everything asked under `key` before it, whether that went well or not. */
	async in<T>(key: string, act: () => Promise<T>): Promise<T> {
		const mine = (this.#last.get(key) ?? Promise.resolve()).then(act, act);
		const settled = mine.catch(() => undefined);
		this.#last.set(key, settled);
		try {
			return await mine;
		} finally {
			if (this.#last.get(key) === settled) this.#last.delete(key);
		}
	}
}
