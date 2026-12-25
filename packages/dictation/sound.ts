// Sound as the speech model takes it, 16,000 samples a second, and where to cut it: between words, not in one.

export const RATE = 16_000;
const HEADER = 44;
/** A look at the sound: 20 ms. */
const FRAME = RATE / 50;
/** As long as a breath between two sentences: 300 ms. */
const BREATH = 15;

/** The samples of a WAV file as ffmpeg writes one: its header, whose data may have others before it, then the sound. */
export function samplesOf(wav: Uint8Array): Int16Array {
	const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
	let at = 12;
	while (at + 8 <= wav.byteLength) {
		const size = view.getUint32(at + 4, true);
		if (view.getUint32(at, false) === 0x64617461) {
			const end = Math.min(at + 8 + size, wav.byteLength);
			const bytes = wav.slice(at + 8, end - ((end - at) % 2));
			return new Int16Array(bytes.buffer, 0, bytes.byteLength >> 1);
		}
		at += 8 + size + (size % 2);
	}
	return new Int16Array();
}

export function wavOf(samples: Int16Array): Uint8Array {
	const wav = new Uint8Array(HEADER + samples.byteLength);
	const view = new DataView(wav.buffer);
	const word = (at: number, text: string) => {
		for (let n = 0; n < text.length; n++) view.setUint8(at + n, text.charCodeAt(n));
	};
	word(0, "RIFF");
	view.setUint32(4, wav.byteLength - 8, true);
	word(8, "WAVEfmt ");
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, RATE, true);
	view.setUint32(28, RATE * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	word(36, "data");
	view.setUint32(40, samples.byteLength, true);
	wav.set(new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength), HEADER);
	return wav;
}

/** The middle of the quietest breath in the last `within` samples: up to there it can be written down already. */
export function cutOf(samples: Int16Array, within: number): number {
	const from = Math.max(0, samples.length - within);
	const loud: number[] = [];
	for (let at = from; at + FRAME <= samples.length; at += FRAME) {
		let sum = 0;
		for (let n = at; n < at + FRAME; n++) sum += (samples[n] as number) ** 2;
		loud.push(sum);
	}
	if (loud.length <= BREATH) return samples.length;
	let sum = loud.slice(0, BREATH).reduce((all, one) => all + one, 0);
	let best = sum;
	let start = 0;
	for (let n = BREATH; n < loud.length; n++) {
		sum += (loud[n] as number) - (loud[n - BREATH] as number);
		if (sum < best) {
			best = sum;
			start = n - BREATH + 1;
		}
	}
	return from + Math.round((start + BREATH / 2) * FRAME);
}

/** What the model says, as a person would have typed it: on one line, without its remarks on what is no speech. */
export const tidy = (said: string): string =>
	said
		.replaceAll(/\[[A-Z_ ]+\]|\([a-z ]*(music|silence|applause|noise)[a-z ]*\)|♪/gi, " ")
		.replaceAll(/\s+/g, " ")
		.trim();
