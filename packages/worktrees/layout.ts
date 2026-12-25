// Where the worktrees lie and what their branches are called: the one place that knows, for whoever makes one and for
// whoever is told of the one it works in. Nothing here looks at a disk.

const last = (path: string) => path.slice(path.lastIndexOf("/") + 1);
const above = (path: string) => path.slice(0, path.lastIndexOf("/"));

/** Where the worktrees of the repository at `root` are: beside it, so no tool that reads the project finds them. */
export const homeOf = (root: string): string => `${above(root)}/.worktrees/${last(root)}`;

/** The worktree called `name` of the repository at `root`. */
export const placeOf = (root: string, name: string) => ({
	path: `${homeOf(root)}/${name}`,
	branch: `pi/${name}`,
});

/** The worktree `folder` is in, as `placeOf` places it; `undefined` outside one, and in what lies ready there. */
export function placeIn(folder: string): { readonly root: string; readonly branch: string } | undefined {
	const [, beside, project, name] = /^(.*)\/\.worktrees\/([^/]+)\/([^/.][^/]*)/.exec(folder) ?? [];
	if (beside === undefined || project === undefined || name === undefined) return undefined;
	const root = `${beside}/${project}`;
	return { root, branch: placeOf(root, name).branch };
}
