# Worktrees

Gives a session its own copy of the project (a git worktree), so sessions never edit the same files.

- **Where you begin a session** in a project with a git repository, **Worktree** under the message box is a switch: while it
  is on, every new session of that project starts in a copy of its own. It stays as you leave it, for everyone in the project.
- **In a session**, the same place shows the copy's name, such as *swift-otter*. Press it to see what isn't on the main
  branch yet, and for the next step: ask the agent to commit, **Push to main**, bring in what's new, or delete the copy.
- A session that works in the project's folder can move to a copy of its own there too.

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

## Clearing away

An archived session's copy is deleted within the hour if everything in it is on the main branch, and made again when you
restore the session. One with work left in it stays. A copy made ahead goes after a week in which nobody used it.

The agent is told that it works in a copy, on which branch, and to leave the project's own folder alone. That is a request,
not a wall.

Tried on this device, a Mac. It is written for Linux and for machines over SSH too, but not tried there. Windows machines get
none.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`WORKTREES_SHOTS=<folder>` keeps the browser test's screenshots, and
`WORKTREES_BESIDE=studio,selection` runs it with those plugins on.
