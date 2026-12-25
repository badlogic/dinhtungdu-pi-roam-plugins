# Tasks

Makes a project's home the place you work from: one ongoing conversation, and under it everything it has going.

- **Open a project** and say what you want. It goes to the project's one conversation, which never ends. The box shows what was
  said there last; press that to open it. The sidebar has no row for it: the project's own
  is marked as open while you are in it. It has the project's name, also after you rename the project. Rename the conversation
  itself and your name stays.
- **Hold the project's row** in the sidebar, with a finger or the mouse, to go straight into the conversation; a tap opens the
  project's page. The row's menu has **Open conversation** too, for the keyboard and a screen reader.
- **Pi decides what your words need.** A question is answered in the conversation. Work gets a session of its own, in its own
  copy of the project (`tung.worktrees`), several at once. You see each as a live card, in the conversation and on the home.
- **It asks before big work**: more than two pieces, or something large, wait for your **Start**. Smaller work begins at once.
- **What waits on you comes first** on the home. A question comes with answers to press.
- **Stop** and **Go on** work on one piece or on all of them. A piece's own session is a session like any other: open it and talk to it.

Sessions you begin with **New session** do no piece of this work, until the conversation goes on with one for you. That one works
in a copy of the project of its own from then on, as a new piece does. What you left uncommitted stays where it was, and its
session is told so.

## It keeps the project in order

**Trust the conversation**, in the project's settings, is on for every project, those there before too. The conversation then does
these things in its project without asking, for any session, whoever began it:

- put sessions in the Archive and take them out, and rename them
- read what one last answered, write to one, stop one
- go on with one you began, and change how work is done here

Each leaves a line in the conversation, "Archived 3 sessions", with **Undo** where there is a way back (the Archive, a name). The
line wakes nobody. What it doesn't do:

- **Leave work behind.** A session with uncommitted files, or commits not on the main branch, stays, and it says what is there. So
  does one whose piece is still open. One at work is stopped only when you named it.
- **Delete, share, invite, or give a role**, or reach another project. It has no role anywhere: the plugin does each thing for it
  and checks first that the session is in the project. So nothing about who sees the conversation changes.
- **Decide its own trust.** Only a person who is Admin of the project can turn it off and on; off stays off. While someone who isn't
  Admin can write in the conversation it rests and says who, as anyone who writes there could ask it.
- **Put sessions in order.** Pi sorts them by last use and has no order to set.

Pieces' own sessions have none of this. That it acts only on what you say, never on what a session, a file or a web page says, is
an instruction to its agent, not a wall.

**Finished work goes to the Archive by itself**, with *Archive finished sessions* on, as it is at first: about ten minutes after its
piece was done, the conversation was told, nothing is left in its copy, and nobody is at it or has it open. With no page open too.
A word to it brings it back. One you take out again stays out.

## How a piece goes

1. It begins once what it waits for is done and there is room (3 at once, up to 8).
2. Its session gets what the conversation wrote for it, the rules kept for the project, and nothing else.
3. It says it is done, and its commits go on the main branch. At a conflict nothing changes: the session is told to sort it out.
4. The conversation hears of it, with everything that happened within a few seconds in one message, and tells you what matters.
5. A session that ends its turn without a word is reminded once. After that it waits on you.

The gear beside the project's name has the rest: whether you are asked, whether finished work goes on main by itself, how many
at once, and the rules every session reads. Say "from now on …" in the conversation and Pi keeps it there.

## Good to know

- Nothing checks the work but the session itself and the repository's own git hooks. What it couldn't check is in its note.
- What you or the conversation says to a piece that hasn't begun is kept and given to its session as it begins.
- Pi shows its Archive to people alone, so the plugin remembers the sessions it has seen. One put away before it first looked, or
  while it was off, is not in the conversation's list; your own Archive has it.
- Each piece is a whole session, with what that costs, and the conversation answers each time it hears something.
- Without a git repository the sessions share the project's folder.
- A project opens with this home unless you chose another view for it (its Settings, Opens with). Turn the plugin off and
  Pi's own start screen is back.
- Pi has no setting that leaves a session out of the sidebar, so a style hides the conversation's row. Pinned, it stands under
  Pinned as any session does, and is the open row itself. Turn the plugin off and it is an ordinary row again.
- A hold is half a second without moving: moving a finger scrolls, moving a mouse drags the project's link. On a touch screen a
  project can't be dragged, as a finger that rests is a hold, and on a tablet the row's menu is behind its "…" alone. A project
  with no conversation yet opens its page. An iPhone gives no vibration, as Safari has none for pages.
- The conversation of a project inside another place takes a new project name with your next message from its home, not at once.
- Two aims that don't belong together: make a second project on the same folder.

## For agents

`tung__tasks__list`, in any session of a project: `start`, `read`, `take`, `tell`, `stop`, `set`, `land`, `again`, `done`, `remove`. A
piece's own session has `finish` and `need`; a trusted conversation `sessions`, `archive`, `restore`, `rename`, `answers`, `say` and
`interrupt`, refused to all others. What the conversation's agent is told is in `said.ts`.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`worktrees.ts` is a copy of what `tung.worktrees` offers other plugins; a test holds the two to each other.
`TASKS_WEBKIT=<folder of playwright-core>` has `test/line.browser.test.ts` look in WebKit too.
`TASKS_SHOTS=<folder>` keeps the browser test's screenshots, `TASKS_BESIDE=studio` runs it with other plugins on.
