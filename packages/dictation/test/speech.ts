// A browser that hears a voice: Chromium's pretended microphone plays what macOS' `say` said. Imported before Pi's test
// kit, which reads CHROMIUM_BIN once.
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const folder = mkdtempSync(join(tmpdir(), "dictation-voice-"));
export const RECORDINGS = join(folder, "recordings");
process.env.DICTATION_FOLDER = RECORDINGS;

const real = process.env.CHROMIUM_BIN;
const model = `${process.env.DICTATION_MODELS ?? `${homedir()}/.cache/whisper.cpp`}/ggml-large-v3-turbo-q5_0.bin`;
export const NO_VOICE =
	existsSync("/usr/bin/say") && existsSync(model) ? false : "no macOS voice, or whisper.cpp isn't set up";

if (real !== undefined && process.env.PI_ROAM_BROWSER_TESTS === "1" && NO_VOICE === false) {
	const voice = join(folder, "voice.wav");
	const words = "Rename the button in the settings, then run the browser tests again.";
	execFileSync("/usr/bin/say", ["-o", voice, "--data-format=LEI16@48000", words]);
	const browser = join(folder, "browser");
	writeFileSync(
		browser,
		`#!/bin/sh\nexec "${real}" --use-fake-device-for-media-stream --use-fake-ui-for-media-stream --autoplay-policy=no-user-gesture-required "--use-file-for-fake-audio-capture=${voice}" "$@"\n`,
	);
	chmodSync(browser, 0o755);
	process.env.CHROMIUM_BIN = browser;
}
