# Tasks

Makes a project's home the place you work from: one ongoing conversation, and under it everything it has going.

- **Open a project** and say what you want. It goes to the project's one conversation, which never ends. The box shows what was
  said there last; press that to open it. Under that it is Pi's own message field of that session, with all it has there: the model,
  files (dropped anywhere on the page too), `/compact`, talking to people, what waits and Stop. The sidebar has no row for it: the project's own
  is marked as open while you are in it. It has the project's name, also after you rename the project. Rename the conversation
  itself and your name stays.
- **It is still the project's page.** Cmd+K renames, archives and deletes the project there and sets what new sessions start with. Where no
  model is there yet your first message stays, and the sign-in shows over it. Who may only look is told so.
- **Hold the project's row** in the sidebar, with a finger on a phone or with the mouse, to go straight into the conversation; a tap opens the
  project's page. The row's menu has **Open conversation** too, for the keyboard and a screen reader.
- **Pi decides what your words need.** A question is answered in the conversation. Work gets a session of its own, in its own
  copy of the project (`tung.worktrees`), several at once. You see each as a live card, in the conversation and on the home.
- **Work starts at once.** *Ask before big work*, in the project's settings, has more than two pieces wait for your **Start**.
- **What waits on you comes first** on the home. A decision comes as a card with its answers to press.
- **On [Studio](../studio)'s Home** the project is one row by its own name, not its sessions: its question, what waits for you, or what is
  at work. A press opens the project.
- **Stop** and **Go on** work on one piece or on all of them. A piece's own session is a session like any other: open it and talk to it.

Sessions you begin with **New session** do no piece of this work, until the conversation goes on with one for you. That one works
in a copy of the project of its own from then on, as a new piece does. What you left uncommitted stays where it was, and its
session is told so.

## The chat is quiet

A project's conversation holds what you wrote, Pi's short answers, and one card for each piece of work: its name, a word for how it is,
how long. The card changes in place, and a press opens its session. A question stands there with its answers while it is open. What
changed on screen comes as pictures with the answer about it.

- **What Pi is told, you don't see**: news of the pieces, its own wake-ups, and the steps it takes about them have no line and no gap,
  while they go on too, with [Studio](../studio) on. Only what it has to say to you comes of them, as one answer for all that ended close together.
- **With nothing for you there is nothing**: no answer, nothing unread, no notification. Pi says so by a step of its own, not by words
  somebody has to guess at.
- **Without Studio** each of these is one grey line, over the steps Pi draws: the plugin only marks what it draws as quiet, and how
  calm a chat is, is Studio's to say.
- **To see all of it**, raise Pi's own *Detail level* (your settings, Transcript) to 3 or 4. The bottom of the project's page says when
  Pi looked after the work, and why.
- In a piece's session what the project's conversation said to it isn't shown either; its work is.

## What you can say to the conversation

It can do all of this from there, and shows you what comes of it. You can also open a piece's session and talk to it there: it
answers you, nobody nags it meanwhile, and the conversation hears once it is done again.

- "Prices in euro, please": a correction reaches the piece while it works. "After that, …" waits until it is done; "no, stop, do …
  instead" stops what it is at.
- "Do the shipping first", "wait with that until Friday", "start it now", "call it …".
- "DHL": the answer to a decision, see below. What a session asks for through Pi itself, a permission say, stands there too and is
  answered there.
- "What is going on?", "what happened since I was last here?", "what did that cost?"
- "Show me": brings the newest pictures again.
- "Take that back": undoes what a piece put on main, by a new commit. Only when you say so.
- "When this is done, then …", kept over a restart.
- "Use another model for this", "think harder about it".
- "From now on …", kept for all work here.

## Done means proven

With [`tung.checks`](../checks) and [`tung.drive`](../drive) on, nobody takes a piece's word for it.

- **What done means is said first.** The conversation writes a few points a person could check; without them they come from the brief. They
  stand in the piece's sheet from the start.
- **Then it is tried.** A piece that says it is done isn't yet: another agent uses the running app and tries each point. Its card says
  **Being tried** meanwhile, and nothing is on the main branch before.
- **What failed goes back** to its session by itself and is tried again once it is mended. You hear of it only if it can't be mended: then
  the piece waits, with what is wrong, and isn't on main.
- **What can't be checked holds nothing up**, and the answer says it in plain words with why. If trying it breaks, the piece ends as not
  proven, and that is said too.
- **One sign on the card**: a tick for all proven, a ring with a bar where something wasn't checked, an empty ring for not proven. The sheet
  has each point with what was seen, its picture and the way there as a film.

Words, tests and other changes nobody can see, press, run or call land at once. With one of the two plugins off, or **Prove finished work**
off in the project's Settings, all of it goes by the piece's own word, as before.

## See the result

When a piece changed something on screen, the answer about it comes with pictures: at most three side by side, **Before** and
**After** where there are both. They are those of whoever tried it; where nothing is proven, its session takes them itself.

- **Press one** and it is as large as the screen; swipe to the next.
- **A video plays in its place** at a press, without a sound; press it again to see it large. It is 20 seconds at most.
- **The conversation looks at them before you do.** What is plainly wrong goes back to its piece, and you aren't shown it.
- The piece's sheet, behind its "…" on the project's page, has them too. Work nobody sees has none.
- They are made on content that looks real, never from your own data or your running Pi. Where its session takes them it is told that, and
  to take them at all; nothing makes it.

They are kept as Pi keeps what you attach to a message, in the conversation's folder of the machine's uploads: made small (a picture
under half a megabyte, a video under 6 MB), never in the repository, and cleared away after four weeks. The chat then has no
gap where they were. A session's film becomes a video any phone plays by `ffmpeg` on that machine; without it only an mp4 or webm
that is small already is taken, as it is.

## When only you can decide

What the conversation, or a piece through it, can't decide itself stands in the chat as one card: the question in a sentence or two,
up to four answers to press, the recommended one first with half a line why. Where it matters it says what happens if you don't answer.

- **One press** and it goes on at once. The card folds to one line, the question and your answer.
- **Something else** puts the cursor in the message field: write it in your words.
- **Ask about it first** ("what does the second mean?"): it is explained, and the card stays open.
- **Change** stands on the line until something was built on the answer: a file its session changed, or work the conversation began.
  After that, say in the chat what should be different.
- **Several** are a card each, the oldest first. The project's page says "2 decisions". Scrolled away, **To the decision** under the
  message field leads back.
- **It is one of Pi's own requests**, so it waits in the Inbox too, counts there, and can be answered there; with
  [`tung.notify`](../notify) your phone hears of it as of any other. Declined there, Pi takes what it would recommend.

One nobody answers in 90 days, as long as Pi keeps a request, is Pi's to decide too. In a project without a git repository an answer to
a piece can't be changed, as nothing tells whether it was built on.

## It looks after the work by itself

- **What runs when** is its to decide, with no number to set: by which pieces would touch the same files, and by what the machine
  carries at that moment. While the machine has had far too much to do for minutes, nothing more begins by itself, and goes on one by
  one once that eases. A piece that waits says why: "Your Mac is busy", "After Replies".
- **It wakes itself** when the next thing should have happened, with no page open and after a restart too. The project's page says when
  it looks again. The chat shows nothing
  of it but what it has to tell you. Where it set none and a piece shows no sign
  of life for 20 minutes, or takes far longer than usual, it is woken all the same, twice an hour at most.
- **A failure** comes with why, and it sorts out what it can.
- **A start without end is stopped**: after 40 pieces with no word from you, the next ones wait for your Start and you are told.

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
- **Take back or begin a proposal unasked.** Undoing a landed piece, and starting one that waits for your yes, works only in answer to a
  message of yours.

Pieces' own sessions have none of this. That it acts only on what you say, never on what a session, a file or a web page says, is
an instruction to its agent, not a wall.

**Finished work goes to the Archive by itself**, with *Archive finished sessions* on, as it is at first: about ten minutes after its
piece was done, the conversation was told, nothing is left in its copy, and nobody is at it or has it open. With no page open too.
A word to it brings it back. One you take out again stays out.

**A finished piece's session opens with one press**, in the Archive or not: its row, its card, its sheet, a link, a notification, the
back button, its address. Pi can't show a session that is in the Archive, so it is taken out first, as a press on its row in the
sidebar's Archive does, by your own rights. It then stays out until you archive it, or its piece is worked on again and done. One
that was deleted is no link any more, within a minute or so, and its sheet says so.

## How a piece goes

1. It begins once what it waits for is done, unless the conversation holds it back or the machine has too much to do.
2. Its session gets what the conversation wrote for it, the rules kept for the project, and nothing else.
3. It says it is done, is tried in the running app, and its commits go on the main branch. At a conflict nothing changes: the session is told
   to sort it out, and what it changed for that is tried anew.
4. The conversation hears of it, with everything that happened within a few seconds in one message, and tells you what matters.
5. A session that ends its turn without a word is reminded once. After that it counts as stuck.
6. Said more after it was done, it works again, and what comes of that is news again.

The gear beside the project's name has the rest, and so has Pi's own Settings of the project, under *Work*, whatever view the project
opens with: whether you are asked, whether finished work goes on main by itself, and the
rules every session reads. Say "from now on …" in the conversation and Pi keeps it there.

## Good to know

- Without a proof nothing checks the work but the session itself and the repository's own git hooks. What it couldn't check is in its note.
- One proof at a time on a machine: with several pieces done at once the others wait, a few minutes each, and three hours at most.
- What was tried are the piece's files as it left them. What others put on the main branch meanwhile is joined to them as it lands, and that
  isn't tried again. So the proof in its session may say that something changed since; the piece's sheet keeps how it was found.
- Four pictures and films of a proof are kept at most, copied to the conversation's folder.
- What you or the conversation says to a piece that hasn't begun is kept and given to its session as it begins.
- The plugin remembers the sessions it has seen, as Pi's list of the Archive answers people, and agents with a role of their own, but not
  the plugin. One put away before it first looked, or while it was off, is not in the conversation's list; your own Archive has it.
- Each piece is a whole session, with what that costs, and the conversation answers each time it hears something.
- While Pi looks after the work by itself its session still counts as at work: Stop stands in the message field, its mark moves in the
  sidebar. That is Pi's own and true.
- Pi keeps what was said as it was: an answer can't be changed later, so a small addition is an answer of its own.
- Costs are at list price, as Pi counts them, also where a subscription pays.
- Heavy runs (whole test sets) of all pieces take turns, as many at once as the machine carries at that moment. A session that has no
  turn is told so at once, instead of waiting inside a command where nobody sees it, and may begin in any case after three minutes.
  They are known by their command (`npm test`, `playwright test`, …); one by another name takes no turn.
- That no session hangs is [`tung.limits`](../limits)' work, which holds for every session. With it on, a piece's commands have 5
  minutes, 15 at most; a card says what a command is about that runs for longer than a minute; and a piece whose model gave no
  answer twice is told to the conversation as a failure, with why.
- How busy a machine is, is read by a few commands on it (macOS, Linux). One that can't be read counts as calm.
- An undo that later work is in the way of is done by a session, as a piece of its own.
- Without a git repository the sessions share the project's folder.
- A project opens with this home from the first time the plugin sees it. What you choose after that (its Settings, Opens with) stays, Pi's
  own default too. Turn the plugin off and
  Pi's own start screen is back.
- Pi has no setting that leaves a session out of the sidebar, so a style hides the conversation's row. Pinned, it stands under
  Pinned as any session does, and is the open row itself. Turn the plugin off and it is an ordinary row again.
- A hold is half a second without moving: moving a finger scrolls, moving a mouse drags the project's link. On a tablet a finger's
  long press is Pi's own: it opens the row's menu, which has **Open conversation**, and drags the project. On a phone a project can't be
  dragged, as a finger that rests is a hold. A project
  with no conversation yet opens its page. An iPhone gives no vibration, as Safari has none for pages.
- Two aims that don't belong together: make a second project on the same folder.

## For agents

`tung__tasks__list`, in any session of a project: `start`, `read`, `look`, `take`, `tell`, `change`, `stop`, `set`, `land`, `again`, `done`,
`remove`. A piece's own session has `finish`; it and the project's conversation have `need`, which asks the person for a decision, and
`decide`, which keeps what they answered in words; the project's conversation `wake`, `undo` and `show`; while it is trusted also
`sessions`, `archive`, `restore`, `rename`, and `tell` and `stop` for any session. What its agent is told is in `said.ts`.

## For other plugins

Nothing is offered: no store, entry or attribute here is for others. What they need to know of a project's sessions and words this
plugin tells them itself, by what each of them offers (`replies.ts`, `notify.ts`, `at-home.ts`, Studio's marks).

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`contract.ts` is the project's work as others hold it, `shapes.ts` what it is made of, `history.ts` its versions of before, `work.ts` what a
session asks of it, `entries.ts` what transcripts keep.
`proving.ts` asks `tung.checks` for a piece's proof, `points.ts` decides what is kept and said of it, `proof-part.tsx` draws it.
`worktrees.ts` and `checks.ts` are copies of what those plugins offer others, `replies.ts` tells `tung.replies` what this one knows of a
session, `notify.ts` tells `tung.notify` whom an answer is for, and `on-pis-home.tsx` tells Studio's Home how each project stands (`at-home.ts`, `stands.ts`); a test holds them to each other. `quiet-line.tsx`, its
style sheet and `hush.ts`, by which a turn ends without a word, are the same files in [`packages/automations`](../automations), held by
a test too. What is quiet carries the marks in Studio's README.
`crew.ts` does the work, one step after another in each project, on `desk.ts`, with a part for each thing beside it: `questions.ts` what
only the person can answer, `shelf.ts` the pictures, `reading.ts` how it all stands, `finished.ts` what goes to the Archive. `clock.ts` has
it looked after, `load.ts`, `turns.ts` and `report.ts` decide by numbers handed in.
The home is `home-screen.tsx`; `talk-box.tsx` lays the last words over Pi's own message field, `first-words.tsx` has the one before there is a
conversation.
Pictures: a session's `finish` has them made small and put on their shelf by its own worker (`proof.worker.ts` and `shots.ts`, with Pi's image
processor), `proof.ts` says which the chat shows and how long they stay, `pictures.tsx` and `gallery.tsx` draw them in Pi's own viewer, from the address
Pi's Files gives. `test/film.ts` takes pictures and films of a page under test.
A decision is Pi's request `tung.tasks.decision` (`request.ts`), raised by the session that asks (`worker.ts`) and followed by the server
(`settling.ts`); `decision.tsx` draws it, in Pi's own card and elsewhere. Its answers are one row that wraps, on amber with a ground of ink
at 8 to 12%, "Something else" as words at the end; answered, the question is cut before the answer is.
`test/proven.test.ts` and `test/proven.browser.test.ts` have pieces proven by the real plugins (`test/voices.ts`).
`TASKS_WEBKIT=<folder of playwright-core>` has `test/line.browser.test.ts` look in WebKit too.
`TASKS_SHOTS=<folder>` keeps the browser test's screenshots, `TASKS_BESIDE=studio` runs it with other plugins on.
