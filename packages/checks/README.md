# Checks

Pi itself runs a project's checks, such as `npm run check` and `npm test`, so "it passes" is not only the agent's word.

- **Name the commands once.** In a session, **+** and then **Checks** shows what the project's `package.json` or `Makefile` suggests;
  change it and press **Use these**. They hold for every session in that folder, its worktrees too. Or ask Pi for checks: it
  proposes them, and nothing changes until you press.
- **One mark in the message box**, beside Send: a tick when they passed, "Failed" in red, a clock when something changed since, a
  ring before they ran; "Try 2" while Pi works towards a goal. Nothing where no commands are set. A press shows each command, what
  went wrong first (all of it is one press away), and Run. The pencil changes the commands.
- **A result is of exactly the files it ran on**, committed or not. Change one and it is out of date; put it back, or commit the
  same files, and it counts again.
- **A goal**: under the checks, **Give Pi a goal** and say what should be true when it's done. While the checks fail, that they pass
  stands there already. Whenever the agent's turn ends the checks run, and while one
  fails the agent gets its output and goes on. It ends when they pass, after 5 tries (or as many as you set), when you stop it or
  the agent, and when the same failure comes back twice. It goes on with no page open, and after a restart of Pi.

## Good to know

- A goal's end says that the commands passed, not that your words are true: what no command checks, nothing checks. An agent can
  also change what a command does (a script in `package.json`, a test). It is told not to; look at the changes.
- The files are those git doesn't ignore, so there has to be a git repository. A command that writes files of its own (a report, a
  snapshot) makes its result out of date at once: let git ignore them. What is changed inside a submodule isn't seen.
- Commands run one after another through the shell, with what the agent's own commands have around them, 20 minutes each at most.
  In a folder below the one the commands were named for, they run in that one.
- "The same failure" is the same commands with the same output, but for times, temporary folders and the order of lines.
- A goal waits while the agent's subagents work. Between two tries the session looks done for a moment.
- Each session runs its own: a pass in one is not one in another.
- Whoever may choose where a session works may set and run its checks. Not on Windows.
- The commands belong to the repository's folder on its machine, not to a project of Pi's: every session that works there has the
  same, in a worktree, in another project or in none. So they are set in the pane and are in no Settings. Whoever may set them can
  have a session run anything there anyway. A folder whose commands are taken away leaves nothing behind.

Not yet: running them by itself outside a goal, choosing among the commands, or keeping finished work off main while they fail.

## For agents

`tung__checks__propose({ commands })` puts commands before the person; `tung__checks__run({})` runs those in force and answers how
each went.

## For other plugins

`contract.server.ts`: `Checks.standing({ session })` says whether the files as they are now passed, `Checks.run({ session })` runs
the commands to their end and answers each result. It checks no caller. Copy the file's contract and hold the two to each other in a
test, as `packages/tasks/worktrees.ts` does.

With [`tung.replies`](../replies) on, **Run checks** may stand over the message box while the files as they are have not passed.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`rules.ts` decides (also what of an output shows first), `tree.ts` is git and the shell, `keeper.ts` runs, `goals.ts` goes on. `CHECKS_SHOTS=<folder>` keeps the browser
test's screenshots, `CHECKS_LOOKS=<folder>` a picture of every state in four sizes and themes (two minutes and more),
`CHECKS_BESIDE=studio` runs both with other plugins on.
