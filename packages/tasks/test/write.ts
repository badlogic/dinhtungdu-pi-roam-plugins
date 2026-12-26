// Writes into a conversation's message box as a person does: with Studio on a phone it is small until its keyboard sign is pressed.
import type { Browser } from "@earendil-works/pi-roam/v1/testing";

export async function write(browser: Browser, text: string): Promise<void> {
	const small = await browser.evaluate<boolean>(`document.querySelector('[data-studio-chat="rest"]') !== null`);
	if (small) await browser.click("[data-studio-write]");
	await browser.type("[data-coding-session] [data-message]", text);
}
