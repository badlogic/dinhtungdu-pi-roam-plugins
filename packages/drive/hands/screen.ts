// The screen of a terminal, from what a program writes to it: letters, colours, where the cursor goes, what is cleared.
// As much of a VT as prompts, menus and full-screen programs use; what it doesn't know it leaves out.

type Look = { fg: string; bg: string; bold: boolean; dim: boolean; under: boolean; turned: boolean };
type Cell = { char: string; look: Look };

const PLAIN: Look = { fg: "", bg: "", bold: false, dim: false, under: false, turned: false };
const COLORS = [
	"#3b3f46",
	"#ff7b72",
	"#7ee787",
	"#e3b341",
	"#79c0ff",
	"#d2a8ff",
	"#76e3ea",
	"#d8dee6",
	"#767e8a",
	"#ffa198",
	"#a5f0ac",
	"#f2cc60",
	"#a5d6ff",
	"#e2c5ff",
	"#a5f3f7",
	"#ffffff",
];

function colorOf(n: number): string {
	if (n < 16) return COLORS[n] ?? "";
	if (n > 231) {
		const grey = 8 + (n - 232) * 10;
		return `rgb(${grey},${grey},${grey})`;
	}
	const of = (step: number) => (step === 0 ? 0 : 55 + step * 40);
	const at = n - 16;
	return `rgb(${of(Math.floor(at / 36))},${of(Math.floor(at / 6) % 6)},${of(at % 6)})`;
}

const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60]|\p{Emoji_Presentation}/u;
const JOINS = /^(?:\p{Mn}|\p{Me}|\u200d|\ufe0f)$/u;
const COMMAND =
	// biome-ignore lint/suspicious/noControlCharactersInRegex: a terminal's own language
	/^\x1b(?:\[([?>=!]?)([\d;:]*)[ -/]*([@-~])|\]([^\x07\x1b]*)(?:\x07|\x1b\\)|[()*+#%].|P[\s\S]*?\x1b\\|([^[\]()*+#%P]))/;

export class Screen {
	readonly cols: number;
	readonly rows: number;
	/** Hears each `ESC ] …` a program says, such as that a command ended. */
	readonly #said: (words: string) => void;
	#grid: Cell[][];
	#other: { grid: Cell[][]; row: number; col: number } | undefined;
	#above: string[] = [];
	#row = 0;
	#col = 0;
	#saved = { row: 0, col: 0 };
	#top = 0;
	#bottom: number;
	#look = PLAIN;
	#rest = "";
	cursor = true;
	/** Whether arrow keys are to be sent as a full-screen program asked for. */
	application = false;

	constructor(cols: number, rows: number, said: (words: string) => void = () => undefined) {
		this.cols = cols;
		this.rows = rows;
		this.#said = said;
		this.#bottom = rows - 1;
		this.#grid = Array.from({ length: rows }, () => this.#blank());
	}

	#blank = (): Cell[] => Array.from({ length: this.cols }, () => ({ char: " ", look: PLAIN }));

	write(text: string): void {
		let at = this.#rest + text;
		this.#rest = "";
		while (at !== "") {
			if (at.startsWith("\x1b")) {
				const found = COMMAND.exec(at);
				if (found === null) {
					// The rest of it is still to come, unless it never makes sense.
					if (at.length < 4_096) this.#rest = at;
					return;
				}
				at = at.slice(found[0].length);
				const [, mark = "", numbers = "", final, words, short] = found;
				if (final !== undefined) this.#control(mark, numbers, final);
				else if (words !== undefined) this.#said(words);
				else if (short !== undefined) this.#short(short);
				continue;
			}
			const [char = ""] = at;
			at = at.slice(char.length);
			this.#put(char);
		}
	}

	#put(char: string): void {
		if (char === "\n" || char === "\v" || char === "\f") this.#down();
		else if (char === "\r") this.#col = 0;
		else if (char === "\b") this.#col = Math.max(0, Math.min(this.#col, this.cols) - 1);
		else if (char === "\t") this.#col = Math.min(this.cols - 1, (Math.floor(this.#col / 8) + 1) * 8);
		else if (char >= " " && char !== "\x7f") {
			const line = () => this.#grid[this.#row] as Cell[];
			if (JOINS.test(char)) {
				const before = line()[this.#col - 1];
				if (before !== undefined) before.char += char;
				return;
			}
			const wide = WIDE.test(char);
			if (this.#col + (wide ? 2 : 1) > this.cols) {
				this.#col = 0;
				this.#down();
			}
			line()[this.#col++] = { char, look: this.#look };
			if (wide) line()[this.#col++] = { char: "", look: this.#look };
		}
	}

	#down(): void {
		if (this.#row === this.#bottom) this.#scroll(1);
		else this.#row = Math.min(this.rows - 1, this.#row + 1);
	}

	/** Moves what is between the margins up (`by` > 0) or down. */
	#scroll(by: number, from = this.#top): void {
		for (let n = 0; n < Math.min(Math.abs(by), this.rows); n++) {
			if (by > 0) {
				const [gone] = this.#grid.splice(from, 1);
				if (from === 0 && this.#other === undefined && gone !== undefined) {
					this.#above.push(textOf(gone));
					if (this.#above.length > 2_000) this.#above.shift();
				}
				this.#grid.splice(this.#bottom, 0, this.#blank());
			} else {
				this.#grid.splice(this.#bottom, 1);
				this.#grid.splice(from, 0, this.#blank());
			}
		}
	}

	#short(final: string): void {
		if (final === "7") this.#saved = { row: this.#row, col: this.#col };
		else if (final === "8") ({ row: this.#row, col: this.#col } = this.#saved);
		else if (final === "D") this.#down();
		else if (final === "E") {
			this.#col = 0;
			this.#down();
		} else if (final === "M") {
			if (this.#row === this.#top) this.#scroll(-1);
			else this.#row = Math.max(0, this.#row - 1);
		} else if (final === "c") {
			this.#grid = this.#grid.map(this.#blank);
			this.#look = PLAIN;
			this.#row = 0;
			this.#col = 0;
		}
	}

	#control(mark: string, numbers: string, final: string): void {
		const all = numbers === "" ? [] : numbers.split(/[;:]/).map(Number);
		const n = Math.max(1, all[0] ?? 1);
		const first = all[0] ?? 0;
		if (mark === "?") {
			for (const mode of all) this.#mode(mode, final === "h");
			return;
		}
		if (mark !== "") return;
		const row = (to: number) => {
			this.#row = Math.max(0, Math.min(this.rows - 1, to));
		};
		const col = (to: number) => {
			this.#col = Math.max(0, Math.min(this.cols - 1, to));
		};
		const line = this.#grid[this.#row] as Cell[];
		const clear = (from: number, to: number, of: Cell[]) => {
			for (let at = from; at < to; at++) of[at] = { char: " ", look: { ...PLAIN, bg: this.#look.bg } };
		};
		if (final === "A") row(this.#row - n);
		else if (final === "B" || final === "e") row(this.#row + n);
		else if (final === "C" || final === "a") col(this.#col + n);
		else if (final === "D") col(this.#col - n);
		else if (final === "E" || final === "F") {
			row(this.#row + (final === "E" ? n : -n));
			col(0);
		} else if (final === "G" || final === "`") col(n - 1);
		else if (final === "d") row(n - 1);
		else if (final === "H" || final === "f") {
			row(n - 1);
			col(Math.max(1, all[1] ?? 1) - 1);
		} else if (final === "J") {
			if (first === 0) clear(this.#col, this.cols, line);
			if (first === 1) clear(0, this.#col + 1, line);
			this.#grid.forEach((each, at) => {
				if ((first === 0 && at > this.#row) || (first === 1 && at < this.#row) || first >= 2)
					clear(0, this.cols, each);
			});
		} else if (final === "K") clear(first === 0 ? this.#col : 0, first === 1 ? this.#col + 1 : this.cols, line);
		else if (final === "X") clear(this.#col, Math.min(this.cols, this.#col + n), line);
		else if (final === "P") {
			line.splice(this.#col, n);
			while (line.length < this.cols) line.push({ char: " ", look: PLAIN });
		} else if (final === "@") {
			line.splice(this.#col, 0, ...Array.from({ length: n }, () => ({ char: " ", look: PLAIN })));
			line.length = this.cols;
		} else if (final === "L") this.#scroll(-n, this.#row);
		else if (final === "M") this.#scroll(n, this.#row);
		else if (final === "S") this.#scroll(n);
		else if (final === "T") this.#scroll(-n);
		else if (final === "r") {
			this.#top = Math.max(1, all[0] ?? 1) - 1;
			this.#bottom = Math.min(this.rows, all[1] || this.rows) - 1;
			this.#row = 0;
			this.#col = 0;
		} else if (final === "s") this.#saved = { row: this.#row, col: this.#col };
		else if (final === "u") ({ row: this.#row, col: this.#col } = this.#saved);
		else if (final === "m") this.#paint(all.length === 0 ? [0] : all);
	}

	#mode(mode: number, on: boolean): void {
		if (mode === 25) this.cursor = on;
		else if (mode === 1) this.application = on;
		else if (mode === 1049 || mode === 47 || mode === 1047) {
			if (on && this.#other === undefined) {
				this.#other = { grid: this.#grid, row: this.#row, col: this.#col };
				this.#grid = this.#grid.map(this.#blank);
			} else if (!on && this.#other !== undefined) {
				({ grid: this.#grid, row: this.#row, col: this.#col } = this.#other);
				this.#other = undefined;
				this.#top = 0;
				this.#bottom = this.rows - 1;
			}
		}
	}

	#paint(all: readonly number[]): void {
		const look = { ...this.#look };
		for (let at = 0; at < all.length; at++) {
			const n = all[at] ?? 0;
			if (n === 0) Object.assign(look, PLAIN);
			else if (n === 1) look.bold = true;
			else if (n === 2) look.dim = true;
			else if (n === 4) look.under = true;
			else if (n === 7) look.turned = true;
			else if (n === 22) look.bold = look.dim = false;
			else if (n === 24) look.under = false;
			else if (n === 27) look.turned = false;
			else if (n === 39) look.fg = "";
			else if (n === 49) look.bg = "";
			else if (n === 38 || n === 48) {
				const color =
					all[at + 1] === 5
						? colorOf(all[at + 2] ?? 0)
						: `rgb(${all[at + 2] ?? 0},${all[at + 3] ?? 0},${all[at + 4] ?? 0})`;
				at += all[at + 1] === 5 ? 2 : 4;
				if (n === 38) look.fg = color;
				else look.bg = color;
			} else if (n >= 30 && n <= 37) look.fg = colorOf(n - 30);
			else if (n >= 90 && n <= 97) look.fg = colorOf(n - 82);
			else if (n >= 40 && n <= 47) look.bg = colorOf(n - 40);
			else if (n >= 100 && n <= 107) look.bg = colorOf(n - 92);
		}
		this.#look = look;
	}

	/** What stands on it, without empty lines at its end; `all`: with what went up and out of it. */
	lines(all = false): string[] {
		const shown = this.#grid.map(textOf);
		while (shown.at(-1) === "") shown.pop();
		return all && this.#other === undefined ? [...this.#above, ...shown] : shown;
	}

	/** It as a page draws it. */
	html(): string {
		return this.#grid
			.map((line, row) => {
				let out = "";
				let open = "";
				line.forEach(({ char, look }, col) => {
					const at = this.cursor && row === this.#row && col === Math.min(this.#col, this.cols - 1);
					const style = styleOf(at ? { ...look, turned: !look.turned } : look);
					if (style !== open) {
						if (open !== "") out += "</span>";
						if (style !== "") out += `<span style="${style}">`;
						open = style;
					}
					out += escaped(char);
				});
				return open === "" ? out : `${out}</span>`;
			})
			.join("\n");
	}
}

const textOf = (line: readonly Cell[]) =>
	line
		.map(({ char }) => char)
		.join("")
		.trimEnd();
export const escaped = (text: string) => text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);

function styleOf({ fg, bg, bold, dim, under, turned }: Look): string {
	const [ink, paper] = turned ? [bg || "#0d1117", fg || "#d8dee6"] : [fg, bg];
	return [
		ink && `color:${ink}`,
		paper && `background:${paper}`,
		bold && "font-weight:700",
		dim && "opacity:.65",
		under && "text-decoration:underline",
	]
		.filter(Boolean)
		.join(";");
}
