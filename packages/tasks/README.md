# Tasks

Makes a project's home the place you work from: one ongoing conversation, and under it everything it has going.

- **Open a project** and say what you want. It goes to the project's one conversation, which never ends. The box shows what was
  said there last; press that to open it. In the sidebar it is the first row under its project, called Conversation. Everywhere
  else it has the project's name, also after you rename the project. Rename the conversation itself and your name stays.
- **Pi decides what your words need.** A question is answered in the conversation. Work gets a session of its own, in its own
  copy of the project (`tung.worktrees`), several at once. You see each as a live card, in the conversation and on the home.
- **It asks before big work**: more than two pieces, or something large, wait for your **Start**. Smaller work begins at once.
- **What waits on you comes first** on the home. A question comes with answers to press.
- **Stop** and **Go on** work on one piece or on all of them. A piece's own session is a session like any other: open it and talk to it.

Sessions you begin with **New session** stay outside all this.

## How a piece goes

1. It begins once what it waits for is done and there is room (3 at once, up to 8).
2. Its session gets what the conversation wrote for it, the rules kept for the project, and nothing else.
3. It says it is done, and its commits go on the main branch. At a conflict nothing changes: the session is told to sort it out.
4. The conversation hears of it, with everything that happened within a few seconds in one message, and tells you what matters.
5. A session that ends its turn without a word is reminded once. After that it waits on you.

The gear at the foot of the home has the rest: whether you are asked, whether finished work goes on main by itself, how many at
once, and the rules every session reads. Say "from now on …" in the conversation and Pi keeps it there.

## Good to know

- Nothing checks the work but the session itself and the repository's own git hooks. What it couldn't check is in its note.
- Each piece is a whole session, with what that costs, and the conversation answers each time it hears something.
- Without a git repository the sessions share the project's folder.
- A project opens with this home unless you chose another view for it (its Settings, Opens with). Turn the plugin off and
  Pi's own start screen is back.
- The conversation's row is there from your first message on. Pi sorts the sidebar's sessions by when they were last used and lets
  no plugin change that, so only a style puts this row first. In Chrome the Tab key and screen readers follow it; in Safari and
  Firefox, on an iPhone too, they still meet the row where Pi has it. Pinned, it stands under Pinned instead, as any session does.
- The conversation of a project inside another place takes a new project name with your next message from its home, not at once.
- Two aims that don't belong together: make a second project on the same folder.

## For agents

`tung__tasks__list`, in any session of a project: `start`, `read`, `tell`, `stop`, `set`, `land`, `again`, `done`, `remove`. A piece's own
session has `finish` and `need`. What the conversation's agent is told is in `said.ts`.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`worktrees.ts` is a copy of what `tung.worktrees` offers other plugins; a test holds the two to each other.
`TASKS_SHOTS=<folder>` keeps the browser test's screenshots, `TASKS_BESIDE=studio` runs it with other plugins on.
