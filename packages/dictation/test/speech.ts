// A browser that hears a voice: Chromium's pretended microphone plays what macOS' `say` said. Imported before Pi's test
// kit, which reads CHROMIUM_BIN once.
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { BACKGROUND_CONTEXT } from "@earendil-works/pi-roam/v1";
import { NodeExecutionEnv } from "@earendil-works/pi-roam/v1/server";

const folder = mkdtempSync(join(tmpdir(), "dictation-voice-"));
export const RECORDINGS = join(folder, "recordings");
process.env.DICTATION_FOLDER = RECORDINGS;

/** A folder of models that a test may take away: links to the real ones. */
export const AWAY = join(folder, "models");
if (process.env.DICTATION_AWAY !== undefined) {
	const from = process.env.DICTATION_MODELS ?? join(homedir(), ".cache/cohere-transcribe");
	mkdirSync(AWAY);
	if (existsSync(from)) for (const name of readdirSync(from)) symlinkSync(join(from, name), join(AWAY, name));
	process.env.DICTATION_MODELS = AWAY;
}
// It reads where the models are as it is loaded.
const { Hearing } = await import("../hearing.ts");

const real = process.env.CHROMIUM_BIN;
const hearing = new Hearing(new NodeExecutionEnv({ cwd: folder }));
const missing = await hearing.missing(BACKGROUND_CONTEXT);
const VOICES = [
	["Samantha", "Rename the button in the settings, then run the browser tests again."],
	["Linh", "Đổi tên cái nút trong phần cài đặt rồi chạy lại các bài kiểm tra."],
] as const;
const voices = existsSync("/usr/bin/say") ? execFileSync("/usr/bin/say", ["-v", "?"], { encoding: "utf8" }) : "";
export const NO_VOICE =
	missing !== null
		? `${missing} isn't installed`
		: VOICES.every(([name]) => voices.includes(`${name} `))
			? false
			: "no English and Vietnamese voice of macOS";

if (real !== undefined && process.env.PI_ROAM_BROWSER_TESTS === "1" && NO_VOICE === false) {
	const voice = join(folder, "voice.wav");
	const said = VOICES.map(([name, words]) => {
		const file = join(folder, `${name}.wav`);
		execFileSync("/usr/bin/say", ["-v", name, "-o", file, "--data-format=LEI16@48000", words]);
		return ["-i", file];
	});
	// Whoever changes the language takes a breath first.
	const how = "[0]apad=pad_dur=0.6[a];[1]apad=pad_dur=0.6[b];[a][b]concat=n=2:v=0:a=1";
	execFileSync("ffmpeg", ["-loglevel", "error", ...said.flat(), "-filter_complex", how, voice]);
	const browser = join(folder, "browser");
	writeFileSync(
		browser,
		`#!/bin/sh\nexec "${real}" --use-fake-device-for-media-stream --use-fake-ui-for-media-stream --autoplay-policy=no-user-gesture-required "--use-file-for-fake-audio-capture=${voice}" "$@"\n`,
	);
	chmodSync(browser, 0o755);
	process.env.CHROMIUM_BIN = browser;
}
