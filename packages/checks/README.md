# Proof

Shows whether what an agent built is true: what should be so when the work is done, each point tried in the running app by another
session than the one that built it, with pictures, films and what was read underneath. Its plugin name is `tung.checks`.

- **Points first.** The agent says in a few plain sentences what will be true when it is done. They stand in the panel **Proof**
  (**+** in a session, or the mark beside Send), under one line that says how it stands: "2 of 5 proven, 1 failed, 1 not checked".
- **Press a point** for the way there, step by step: what was done, what was seen, a picture or a film (large at a press), and what
  was read underneath, such as the row in the database. For a mended fault each step stands beside the same step from before.
- **Who did the work never proves it.** Pi takes a proof only from a session that was asked for it and has no points of its own. While
  it proves it can't change a file: then nothing it saw counts.
- **"Proven" is worked out from the steps**, never taken from an agent's word: one step that went wrong is a failure, and without
  anything to look at there is no proof. **Not checked** says why, and never counts as proven.
- **A proof is of exactly the files it was on**, committed or not. Change one and it is out of date; put it back and it counts again.
  A point that failed can't be taken off the list or worded anew until it is proven.
- **One mark in the message box** says the whole of it, points and commands: a tick when all is proven and passed, "Failed" in red, a
  clock when something changed since, a ring while something wasn't tried. Nothing where there are neither.

Not yet: **no agent proves by itself.** Points are said and shown, and a proof is taken from a session another plugin asks for one (see
"For other plugins"). A person can't write points in the panel; they tell the agent.

Good to know:

- A session's points are its own, and go with it. Of each point the last four tries are kept, four weeks at most, with small pictures
  and films of 20 seconds. After that the point wasn't tried.
- What looks like a password, a key or a cookie is left out of words and printed text. In pictures and films nothing is looked for: who
  makes them sees to that.
- A film needs `ffmpeg` on the machine, or has to be a small mp4 or webm.
- What a point is worth is what its words are worth: read them.
- The files are those git doesn't ignore, so a proof needs a git repository. Not on Windows.

## The project's commands

Under the points, on one line until one fails: Pi itself runs the project's checks, such as `npm run check` and `npm test`, so "it
passes" is not only the agent's word.

- **Name the commands once.** **Commands that check the project** shows what the project's `package.json` or `Makefile` suggests;
  change it and press **Use these**. They hold for every session in that folder, its worktrees too. Or ask Pi for checks: it
  proposes them, and nothing changes until you press.
- **A press shows** each command, what went wrong first (all of it is one press away), and Run. The pencil changes the commands. While
  Pi works towards a goal, the mark beside Send says "Try 2".
- **A result is of exactly the files it ran on**, committed or not. Change one and it is out of date; put it back, or commit the
  same files, and it counts again.
- **A goal**: under the commands, **Give Pi a goal** and say what should be true when it's done. While the checks fail, that they pass
  stands there already. Whenever the agent's turn ends the checks run, and while one
  fails the agent gets its output and goes on. It ends when they pass, after 5 tries (or as many as you set), when you stop it or
  the agent, and when the same failure comes back twice. It goes on with no page open, and after a restart of Pi.

### Good to know

- A goal's end says that the commands passed, not that your words are true: what no command checks, nothing checks. An agent can
  also change what a command does (a script in `package.json`, a test). It is told not to; look at the changes.
- A command that writes files of its own (a report, a
  snapshot) makes its result out of date at once: let git ignore them. What is changed inside a submodule isn't seen.
- Commands run one after another through the shell, with what the agent's own commands have around them, 20 minutes each at most.
  In a folder below the one the commands were named for, they run in that one.
- "The same failure" is the same commands with the same output, but for times, temporary folders and the order of lines.
- A goal waits while the agent's subagents work. Between two tries the session looks done for a moment.
- Each session runs its own: a pass in one is not one in another.
- Whoever may choose where a session works may set and run its checks.
- The commands belong to the repository's folder on its machine, not to a project of Pi's: every session that works there has the
  same, in a worktree, in another project or in none. So they are set in the pane and are in no Settings. Whoever may set them can
  have a session run anything there anyway. A folder whose commands are taken away leaves nothing behind.

Not yet: running them by itself outside a goal, choosing among the commands, or keeping finished work off main while they fail.

## For agents

`tung__checks__points({ points })` says what should be true, the whole list each time; without `points` it reads how they stand.
`tung__checks__prove({ point, steps, before, unchecked })` is for the session that was asked to prove another's: how one point went. It is
refused, in words, for any other, without anything to look at, and on files that changed since it first read the points.

`tung__checks__propose({ commands })` puts commands before the person; `tung__checks__run({})` runs those in force and answers how
each went.

## For other plugins

`contract.server.ts` checks no caller. Copy the contract you need and hold the two to each other in a test, as
`packages/tasks/worktrees.ts` does.

`Proof`, what done means for a session's work:

- `say({ session, points })`: the whole list, in order. A point keeps its proof while its words stay the same.
- `points({ session })`: each with how it stands for the files as they are now (`untried`, `proven`, `failed`, `unchecked`, `stale`) and
  a `note`, what went wrong or why it wasn't checked.
- `prove({ session, by })`: asks the session `by`, begun for that, to prove them. Its agent then reads them with `tung__checks__points` and
  puts each down with `tung__checks__prove`; what to say to it is yours. To have it done again after a change, ask again.

`Checks`, the project's commands: `Checks.standing({ session })` says whether the files as they are now passed, `Checks.run({ session })` runs
the commands to their end and answers each result.

With [`tung.replies`](../replies) on, **Run checks** may stand over the message box while the files as they are have not passed.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`points.ts` decides what a try shows and how points stand, `proofs.ts` keeps them and says who may prove, `evidence.worker.ts` takes the files
an agent names. `rules.ts` decides about commands (also what of an output shows first), `tree.ts` is git and the shell, `keeper.ts` runs,
`goals.ts` goes on. `shots.ts` (pictures and films made small), `gallery.tsx` and its styles are the same files as in `packages/tasks`. `CHECKS_SHOTS=<folder>` keeps the browser
test's screenshots, `CHECKS_LOOKS=<folder>` a picture of every state in four sizes and themes (two minutes and more),
`CHECKS_BESIDE=studio` runs both with other plugins on.
