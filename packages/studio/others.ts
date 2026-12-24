// Whose a place is, by its kind's name. Plain data.

/** Whether a place of `kind` ("tung.tutor.space") is of a plugin with one of `apps` ("tung.tutor.app") of its own. */
export function isOthers(kind: string, apps: readonly string[]): boolean {
	const plugin = kind.slice(0, kind.lastIndexOf(".") + 1);
	return plugin !== "" && apps.some((app) => app.startsWith(plugin));
}
