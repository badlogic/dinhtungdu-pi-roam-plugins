# Project

A list of tasks for a project that Pi works through by itself: each task gets a session of its own, in its own copy of the
project (`tung.worktrees`), several at once.

- **Tasks**, under the message box where you begin a session of a project, opens the list.
- **Plan with Pi**: say what you want. A session looks at the project, splits the work into tasks with you and starts them.
  It is told when a task needs a decision and when nothing is left to do, and tells you.
- Or **Add a task** yourself, and press **Start**. **Pause** begins nothing new; what is being worked on goes on.
- The list shows what **needs you** first. Answer there, or open the task's session and talk to it.

## How a task goes

1. It begins once the tasks it waits for are done and there is room (3 at once, up to 8: in Settings).
2. Its session gets the task's text and nothing else: what it should know has to be in there.
3. It says it is done, and its commits go on the main branch. At a conflict nothing changes: the session is told to sort it
   out and say so again. With **Push finished work to main** off, the task waits for your press instead.
4. A session that ends its turn without a word is reminded once. After that the task needs you.

Nothing checks the work but the session itself and the repository's own git hooks: what it couldn't check is in its note.

Each task is a whole session, with what that costs. A project without a git repository works too, but then the sessions share
its folder.

## For agents

`tung__project__tasks`: `make`, `read`, `add`, `change`, `remove`, `run`, `answer`, `land`, `done`, `again`. A task's own session
has `finish` and `need`. A list made in a session starts its sessions beside that one.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`worktrees.ts` is a copy of what `tung.worktrees` offers other plugins; a test holds the two to each other.
`PROJECT_SHOTS=<folder>` keeps the browser test's screenshots, `PROJECT_BESIDE=studio` runs it with other plugins on.
