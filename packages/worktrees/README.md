# Worktrees

Gives a session its own copy of the project (a git worktree), so sessions never edit the same files.

- **Where you begin a session** in a project with a git repository, **Worktree** under the message box is a switch: while it
  is on, every new session of that project starts in a copy of its own. It stays as you leave it, for everyone in the project.
  The same switch is in the project's Settings, under **Worktrees**.
- **In a session**, the same place shows the copy's name, such as *swift-otter*; on a phone its sign alone. Press it to see
  what isn't on the main branch yet, and for the next step: ask the agent to commit, **Push to main**, bring in what's new,
  or delete the copy.
- A session that works in the project's folder can move to a copy of its own there too.

## The settings

**Worktrees** in a place's Settings has both choices: whether new sessions start in a copy, and where finished work goes. It
works as Pi's own settings do: the nearest at or above a session counts, so what is set in Global holds for every project
without its own, and a project gets its own with **Override here** or the first press on the switch. **Disable here** means:
in the project's folder, and straight to the main branch.

People who may start sessions there (Editors) change them, everyone else there reads them, and an agent changes them only as
an Admin, as with Pi's session defaults. They are removed with their project. What was set before they were in Settings is
carried over by itself, an archived project's once it is restored. Until then a choice made for the sessions right in Global
was theirs alone; from then on it holds for projects without a choice of their own too.

## Why it is quick

A new checkout has no `node_modules`, `.env` or build. Those are cloned from the project's folder, copy on write: they take
no space until something changes them. On a Mac whole folders are cloned in one step (`clonefile`).

One copy is always made ahead. Taking it is a rename and a new branch: about 50 ms for this repository with its 755 MB of
dependencies, against 1.5 s without one ready and 14 s for `cp -Rc`. The next one is made behind it. `node test/bench.ts
<repository>` (with the register, as `npm test` runs it) measures yours.

## What goes where

- The copies are in `.worktrees/<project>/` beside the project's folder, not in it, so no tool reads them twice and no
  AGENTS.md is found twice. Their branches are `pi/<name>`.
- A copy starts from what the project's folder has **committed**. What isn't committed there stays there.
- Everything git ignores comes along, but logs and other tools' worktrees. Each copy has its own from then on, also a local
  database. A Python `.venv` keeps paths of the first folder in it: make a new one in the copy if you change what is installed.

## Push to main

It puts the commits on top of the newest main branch and pushes them. Never forced. Then it moves the project's own folder on
to them. Without a remote named `origin` it only does that last part.

- A **conflict** changes nothing: it names the files and offers to have the agent sort it out.
- When something not committed in the project's folder is in the way, the push stands and that folder is left alone.
- It runs no tests of its own: the repository's git hooks do run.

The branch is the one the project's folder was on when the session began.

## Or through a pull request

For a project that doesn't push straight to main: in the worktree's sheet, **Finished work** → **Open a pull request**. It
holds for every session of the project, and is in the project's Settings too.

- The sheet's button then pushes the copy's branch and opens the request, with the commits' own words for its title and text.
- After that the sheet shows it as one row, pressed to see it on GitHub: green when it can be merged or is, red when a check
  failed, amber when it waits on you. Under it stand the failed checks and the new comments, and one button for what fits:
  push newer commits, have the agent fix a failed check or sort out a conflict, send it the new comments, or merge.
- **Merge** is there only while GitHub allows it, and merges only what you saw: with a newer commit in the request it says
  so instead. It merges the way the repository is set to, then moves the copy and the project's folder on.
- After a rebase the branch is pushed with `--force-with-lease`, and only over commits that were this copy's own. When
  someone else added to the branch on GitHub, nothing is pushed and the sheet says so.

It works through GitHub's own program, [`gh`](https://cli.github.com), on the session's machine, as whoever is signed in there
(`gh auth login`). When `gh` is missing or not signed in the sheet says so, and its button has the agent set it up and
tell you what to do. When `origin` isn't on GitHub, the button leads to pushing instead. A company's own GitHub
works once `gh` is signed in to it.

What it doesn't do:

- Tell you by itself that a check failed or somebody wrote: it asks GitHub while the sheet is open.
- Know which comments were answered. New means not sent to the agent from here yet; anyone's count, so read who wrote.
- Open drafts, ask for reviewers, use a request template, or propose a fork's work to the repository it came from.
- Delete the branch on GitHub after a merge: the repository's own setting does that.
- Change where the pieces of a project's work go (`tung.tasks`): those still go to main.

Tried against a stand-in for `gh`, not against GitHub itself.

## Clearing away

An archived session's copy is deleted within the hour if everything in it is on the main branch or in a merged pull request, and made again when you
restore the session. One with work left in it stays. A copy made ahead goes after a week in which nobody used it.

The agent is told that it works in a copy, on which branch, and to leave the project's own folder alone. That is a request,
not a wall.

Tried on this device, a Mac. It is written for Linux and for machines over SSH too, but not tried there. Windows machines get
none.

## For other plugins

`contract.server.ts`, for server code: `Worktrees.begin({ session })` moves a session into a copy of its own,
`Worktrees.land({ session })` puts its commits on the branch they came from, and `Worktrees.standing({ session })` says what it
has that this branch doesn't. It checks no caller. Copy the file's contract and hold the two to each other in a test, as
`packages/tasks/worktrees.ts` does. Nothing else in here is for others: no attribute, no table, no file.

With [`tung.replies`](../replies) on, a finished session has **Land and archive** over its message box, and one with a pull request **Open #12**.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`replies.ts` tells `tung.replies` what a session's copy still holds, by a copy of what that plugin takes; a test holds the two
to each other. `WORKTREES_SHOTS=<folder>` keeps the browser test's screenshots, and
`WORKTREES_BESIDE=studio,selection` runs it with those plugins on.
