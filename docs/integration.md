# How our plugins stand to Pi, and to each other

Read [`pi-core.md`](pi-core.md) first: what Pi has already. This says who owns what here, what one plugin may use of another, and
what we found on 25 December 2026 when all of it was held against Pi 1.10.0. Change it with the code.

## Who owns what

One concern each. Something that belongs to another's concern is built there.

| Plugin | Its concern | Not its concern |
| --- | --- | --- |
| Automations | Time: a prompt that runs at its times, and how each run went | How quiet a chat is; what a project should do next |
| Checks (on screen: Proof) | Whether it is true that it works, for the files as they are: the points of a session's work, who proves them and their proofs, and the project's own checks | How an app is started and used; what a piece's points are |
| Claude Agent | Claude through this machine's Claude Code, as a model provider | Which model a job takes |
| Dictation | Speech into the message field, and sent from there if asked, by Pi's own Send | Other ways to send: holding Send, what waits |
| Drive | Running a project's app apart from everything else, and using it as a person does | What a run proves, and what is done about it |
| Limits | That whatever an agent waits for has an end | What a piece is worth waiting for: whoever knows says so |
| Next | The one thing to press next | What a button does |
| Notify | What reaches the phone, and when | What another's words mean: whoever writes them says so |
| Queue | What waits to be sent, and changing it | How it looks beyond its own lines |
| Replies | The best next step for the person: words to say, or something a press does | What a session is: whoever knows says so |
| Selection | What is done with words selected in a chat | |
| Studio | The look, the way around, Home's list, and how calm a chat is | What any other plugin's lines mean, or what it has for Home |
| Tasks | A project's work: its pieces, its conversation, its decisions | Time in general, worktrees, the look |
| Titles | A session's name | |
| Tour | A change, explained in steps | Reading or commenting on it line by line (Pi's Changes) |
| Tutor | Topics, levels and lessons | |
| Visuals | An answer that is drawn | Where next steps go |
| Web | What an agent looks up outside: searching, reading a page, whose words those are | Research of many steps; what an answer makes of it |
| Worktrees | A session's own copy of the files, and its way back to main | The row its button stands in |

## What one may use of another

All of it, with how, stands under "For other plugins" in the owner's README. Nothing else is used: `test/apart.ts` sees to it.

| Owner | Offers | Used by |
| --- | --- | --- |
| Replies | `SessionLines`, `SessionActions` with `PillAction`, `ArchiveHolds`, `OffAtFirst`, `AnswerOffers` to give to; `data-tung-next-steps`, `--replies-row` on the page | Tasks, Worktrees, Checks, Automations, Tour, Tutor, Visuals; Studio |
| Notify | `Origins` to give to: what an answer to your words means for the person | Tasks, Checks |
| Studio | `homeRows` to give to: rows for Home; marks for a quiet chat (`data-quiet-…`), `data-studio-ends`, `SessionFace`, the event `tung-sidebar-relisted` | Tasks, Automations, Tutor give rows; they, Worktrees and Tour use the marks |
| Limits | `Rules` and `Silences` to give to and hear from, `LongRun` on the page | Tasks |
| Dictation | `BeginDictation`: a button that begins one with a quote | Selection |
| Next | `data-next-from`: where the arrow begins | Replies |
| Worktrees | `begin`, `land`, `standing` | Tasks, which needs it |
| Drive | `find`, `start`, `use`, `record`, `stop`; its agent tools | Checks reads `record`; its prover has the tools |
| Checks | `Checks`: `standing`, `run` | Tasks |
| Checks | `Proof`: `say`, `points`, `prove`, `on`, `finished`, `settled`, `stop` | Tasks: a piece is done once it is proven |

**Who needs to know, owns the registry; who knows, gives to it.** So nobody asks whether another is there, and an update of one
doesn't stop the other: while the owner is off, what was given lies unread.

**The same file in several packages**, as a plugin's build takes nothing from beside it: `cheap.ts` and `turns.ts` (Replies, Titles,
Next, Checks), `hush.ts` and `quiet-line.tsx` (Tasks, Automations), `where.ts` (Worktrees, Checks, Drive), `doing.ts` (Tasks, Studio),
`shots.ts`, `gallery.tsx` and `gallery.module.css` (Tasks, Checks). Change all, a test
compares them. A shared folder would need all plugins in one source, and so a change to every `package.json` and a restart.

## By package, worst first

**Doubled**: Pi or another of ours has it. **Fought**: it worked against a part of Pi's. **Reached**: it knew another's inside.

| Package | What was found | What it is now |
| --- | --- | --- |
| Tasks | **Fought:** a project's page had a bare message box: no `/compact`, no chat between people, no dropped files, no sign-in where no model is, none of the project's commands in Cmd+K | Pi's own session message box, and Pi's commands for the place |
| Tasks | **Fought:** "Opens with: Default" was set back to our page at every start | Set once for a project; what is chosen after stays |
| Tasks, Automations, Studio | **Doubled:** three plugins hid rows of the same chat, each by its own reading of Pi's rows | Studio alone. The others mark what they draw |
| Tasks | **Doubled**, and weaker than Automations: ending a turn without a word. A person's message could go unanswered | One file for both: never where a person wrote or a step failed |
| Tasks | Its settings were behind a gear only | In the project's Settings too, the same form |
| Tasks | **Fought:** watched the whole page to mark a row of the sidebar; took a tablet's long press from Pi | Watches the sidebar; the hold is a phone's and a mouse's |
| Replies | **Reached** into Tasks' store and Worktrees' contract, and read Visuals' language by itself | Owns three registries; names nobody |
| Replies, Visuals | An answer's own next steps could show nowhere | They leave the answer only where Replies shows them, or where the person turned replies off |
| Notify | **Reached** into what Tasks writes. A project's conversation that failed as it woke was never told | Owns a registry; Tasks says what its words mean |
| Studio | Held the queue, which is no look | A plugin of its own, Queue |
| Studio | **Reached:** named classes of five of ours | One documented mark, `data-studio-ends` |
| Studio | **Fought:** "New" left out what other plugins offer there; a phone's tabs, senders' names and words lost some of Pi's | Offers what Pi's do, in Pi's translated words |
| Worktrees | **Doubled** Pi's place for a project's settings by tables of its own | A thing in the project's Settings; the switch under the field is the short way to it |
| Worktrees, Studio | Both laid out the row under the message field | Studio does |
| Worktrees | A copy could be cleared away under a working agent; its sheet spoke to a subagent | Neither |
| Automations | A failed quiet run was hidden once its automation was deleted; one run's answer could pass for another's | Each run is known by its own message, and a failure writes its line into the chat |
| Automations | Pi's Settings of an automation said nothing of its plan | The same form there |
| Titles, Next, Replies | **Doubled:** finding a cheap model, three times | One file |
| Next | Asked and paid again for the same answer; could point at Allow or Delete in a request | Three times at most; never into a request |
| Tutor | **Reached:** hid Replies by its attribute, while a model was still paid for; its note keeper spoke as the person, so the phone rang | Says that replies are off at first there; the keeper speaks as Tutor |
| Visuals | **Doubled** Pi's storage on a device | Pi's own, for each person |
| Selection | Quoting a file's chip lost its path | Whole path |
| Tour | Read every change after each turn, seen or not | Only while it is seen |
| Checks | Left empty entries behind; leaned on Elanor's class names | Neither |

## Left as it is, and why

Doubled or fought on purpose. Look here again when Pi changes.

- **Rows of a chat are hidden by Studio** (`studio/quiet-rows.ts`), by keys and attributes Pi promises nobody. Pi has no way to say "this turn
  is quiet". A test names every one of them that a new Pi no longer has; until it is mended, everything simply shows.
- **Studio styles Pi's parts by their class names.** Tokens carry colours, type and corners, but not height, edge and spacing.
  `studio/test/names.test.ts` finds each name in Pi's sources; `PI_ROAM_AT=<folder>` tries another version before he updates.
- **Pi's Home isn't reached with Studio on.** Studio's Home stands in for it, as Tung wants; "Show me around" is on it, the apps are in the bar.
- **A project's row and a tutor's place are left out of the sidebar by style.** Pi has no "don't list".
- **Holding a project's row opens its conversation** (Tung's wish). Pi's long press for its menu is given up there, on a phone only.
- **Queue writes into Pi's own inbox** (`queue/inbox.ts`, that one file). Pi can't change places or send one now. A test compares a changed
  message with the same one sent fresh.
- **Tasks and Automations each have a timer.** Pi has no alarm. Tasks' looks after its pieces; its one wake-up is the conversation's note to
  itself, no automation. The tools say which is for what.
- **Tasks' own archive, rename and list of sessions** stand beside Pi's tools: Pi's need a role that makes a session private when an agent has
  it. Ours check the project, who may, and what is left behind.
- **Tasks' request card** takes the frame off Pi's own by style: Pi has no slot for one kind of request.
- **Who turned Replies off** is in a table and not a mark of Pi's: marks are private to a person, and the server has to know.
- **Tasks and Checks each keep pictures of their own**, on a shelf in Pi's uploads: a piece's before and after go with its finish, a point's
  with its proof, and each has to work with the other off. Of a piece's proof Tasks keeps copies, as Checks' go with the session. How they are made small and drawn is one file in both.
- **Checks begins a subagent itself** (`checks/bench.worker.ts`), as Pi lets only an agent's own tool do it: a conversation owned by a background
  task, registered by the agent thing's `addAgent`, as Pi's tool does. Its cost is moved to the main conversation, whose figure Pi shows.
- **Checks' commands are kept by repository and folder**, not in the project's Settings: they belong to the files, also for a session outside a
  project. Whoever may configure one session there sets them for all, which matters once others work in the same Pi.
- **Titles repeats Pi's rule for a first name**, to know which names are still Pi's. A test compares the two.
- **Studio's Home knows whose a session is by its place's plugin**, not by what the place opens with: Tutor's older places don't say.
- **A small model is chosen by price**, as Pi has no setting for one.
- **Studio's Home isn't Pi's `HomeParts`.** That takes one tile, without a word of what waits. So Studio has a contract of its own (`homeRows`), and
  the tiles stay for a Pi without Studio.
- **A document or board stands on Home by when it was made**, as Pi doesn't note when one is changed.
- **Web starts programs by `node:child_process`**, not through a machine's `ExecutionEnv`: they are parts of the plugin on Pi's own machine, need an
  empty environment and Node's permission flags, and are no command of a session.
- **Web has the rule of whose session it is twice**, from Claude Agent's `whose.ts`: both use a sign-in that is one person's. A test compares them.
- **Automations' tile and Tutor's both ask for Home's one place.** Pi shows the first. Without Studio, Tutor's isn't seen.

## What Pi would have to offer

An entry that says "this turn is quiet"; leaving a row out of the sidebar; changing what is queued; a place above the message field; a small
model for small jobs; `detail` exported. Each would let us take code out.
