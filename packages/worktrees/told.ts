/** What the agent working in `folder` is told of its worktree; `undefined` outside one of this plugin's. */
export function told(folder: string): string | undefined {
	const [, above, project, name] = /^(.*)\/\.worktrees\/([^/]+)\/([^/.][^/]*)/.exec(folder) ?? [];
	if (above === undefined) return undefined;
	const main = `${above}/${project}`;
	return `You work in a git worktree of ${main}, on the branch pi/${name}: a copy of the project that is this session's alone, with \
its dependencies installed. Stay in it: never change files in ${main}, where others work. Commit on this branch. \
The person puts your commits on the main branch, or in a pull request, with a button, so don't merge or push them, or \
open a pull request, unless they, or the project's own instructions, ask you to. Then rebase onto the newest origin branch first and push to the \
main branch with \`git push origin HEAD:<main branch>\`, never forced.`;
}
