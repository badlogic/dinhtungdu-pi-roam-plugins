// Pictures and videos of a page under test, as a piece's session gives them to its finish: a phone's, twice as sharp, and
// a video made of frames by the ffmpeg of the machine (brew install ffmpeg). Playwright's own has no H.264.
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

type Page = { call(method: string, params?: object): Promise<unknown> };

/** The page as a phone shows it (390 wide) at twice the pixels, until its size is set anew. */
export const sharp = (page: Page, width = 390, height = 844) =>
	page.call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: true });

/**
 * Films `page` into `file` (mp4) while `act` runs, and `after` ms more. `act` presses by the page's own `click()`: a
 * mouse's press is lost while a frame is taken.
 */
export async function film(page: Page, file: string, act: () => Promise<unknown>, after = 900): Promise<void> {
	const folder = await mkdtemp(join(tmpdir(), "film-"));
	try {
		const frames: { readonly at: number; readonly data: string }[] = [];
		let on = true;
		const camera = (async () => {
			while (on) {
				const shot = await page.call("Page.captureScreenshot", {
					format: "jpeg",
					quality: 85,
					optimizeForSpeed: true,
				});
				frames.push({ at: Date.now(), data: (shot as { data: string }).data });
			}
		})();
		await act();
		await new Promise((resolve) => setTimeout(resolve, after));
		on = false;
		await camera;
		// Each as long as it stood: a busy machine takes fewer, and the film stays as fast as the page was.
		const list = await Promise.all(
			frames.map(async ({ at, data }, nth) => {
				await writeFile(join(folder, `${nth}.jpg`), Buffer.from(data, "base64"));
				return `file ${nth}.jpg\nduration ${((frames[nth + 1]?.at ?? at + 40) - at) / 1000}`;
			}),
		);
		await writeFile(join(folder, "list.txt"), `${list.join("\n")}\nfile ${frames.length - 1}.jpg\n`);
		await promisify(execFile)(
			"ffmpeg",
			`-y -loglevel error -f concat -i ${join(folder, "list.txt")} -vf fps=30,scale=out_range=tv:out_color_matrix=bt709,format=yuv420p -color_range tv -colorspace bt709 -c:v libx264 -crf 24`
				.split(" ")
				.concat(file),
		);
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
}
