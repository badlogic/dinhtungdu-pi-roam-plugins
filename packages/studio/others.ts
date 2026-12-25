// Whose a place is, by its kind's name. Plain data. What a place itself says it opens with (`opensWith`) would say it
// better, but a place made before its plugin said so has none, and its sessions would come to Home.

/** Whether a place of `kind` ("tung.tutor.space") is of a plugin with one of `apps` ("tung.tutor.app") of its own. */
export function isOthers(kind: string, apps: readonly string[]): boolean {
	const plugin = kind.slice(0, kind.lastIndexOf(".") + 1);
	return plugin !== "" && apps.some((app) => app.startsWith(plugin));
}
