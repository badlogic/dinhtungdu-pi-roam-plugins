# How the app should look

For a session that polishes a plugin's screens and hasn't seen how this look came to be. **Tung:** marks his own words or a
choice he made. **Settled:** shipped after a remark of his; he saw it and didn't object. **Ours:** a conclusion, change it
for a good reason. Where nothing is said here he said nothing: decide, and say so.

The look is `packages/studio`, laid over Pi by Elanor's tokens. **Never copy its values into a plugin:** use Elanor's
(`--semantic-…`) and Pi's own parts, and your screen gets the look with Studio on and Pi's own without. Check both.

## The feel

- **Tung:** "something minimal, simple, no brainer to navigate and understand, then beautiful". In that order.
- **Tung:** "I like the level of polish from Rex" (the terminal app by Superlogical). "Make me wow", "refreshing", "more modern".
- **Tung:** "respect the primitive … elevate other plugins as well". "Consistent and unified look for everything."
- **Tung:** a bar is for "quick switching to what matters"; what is seldom needed goes out of the way.
- **Tung:** "Do schedule quietly", of a run whose whole prompt stood in the chat; "This is the noise I mentioned. Don't want
  that", of one that found nothing, down to its "All fine." What runs by itself is quiet in the chat: one line with its name
  and the time, a press for the rest. What brings him nothing takes no room at all, and nothing moves while it goes on
  (`automations/said-here.tsx` marks it, `studio/quiet-rules.ts` says what takes no room).
- **Tung** wants it as Amp has its lead chat. A project's chat holds three things: what he wrote, short answers, and one
  card a line high for each piece, which changes in place. What agents tell each other, their steps and wake-ups aren't there. How
  much shows is Pi's own Detail level: quiet at 1 and 2, all of it at 3 and 4, no switch of ours, and Studio alone decides it: a
  plugin only marks what it draws (Studio's README, "For other plugins").
- A quiet line is one line: icon, words and action on one row. **Tung** circled one whose icon, words and Undo stood in three.
  Icon 16 in the words' grey, a long name cut with "…", the action at the row's end, 28 high and 36 to the next
  (`tasks/did.tsx`; its test has names too long for a phone).
- **Tung:** "I like how ampcode handles the messaging and agent to agent messages. I like a calm, quiet chat with the ability to
  show the detail if needed." Two voices are in a chat: what the person wrote and the answer to them. Messages between agents,
  plugins' news and wake-ups take no room at all, in every session; a project's conversation has no steps of the agent's work
  either, only the sign that it works. What stands under an answer comes under the pointer or at a press.
- **Tung:** no second feature for what Pi has. How much a chat shows is Pi's own **Detail level** (Settings > Preferences >
  Transcript) and nothing beside it: Answers only and Standard are quiet, With thinking and Every step show it all, as quiet lines.
- **Tung:** no label for what is plain already, no button where the whole row can be pressed: a chevron is enough.
- **Ours:** if it needs explaining, cut it. One thing on a screen stands out, all else is quiet.

What he disliked, and what replaced it:

| Tung said | It became |
| --- | --- |
| "doesn't feel [like it] belong[s]", of the Apply changes button, New session, the hamburger icon | Same shape, size and quiet ink as what stands beside it. New session is a creature's tile, still empty |
| "unbalanced", "unify" (icons and buttons of different sizes in one bar) | One scale: see Values |
| "look at the spacing", "ratio of icon to the element", "too much space?" | Icon 16 in a control of 28 or 32 on a desktop, 22–24 in 44 on a phone; equal room on opposite sides |
| "not aligned?", "are these center aligned" (1px off) | Middles measured, a test holds them. He sees one pixel |
| "unbalanced and tight" (a two-line text on the next one) | The same room above and below each part, a hairline between two parts of one box |
| "the input and spacing around it looks ugly" (a field in a row) | It reads as its value at the row's end; a field only when pointed at or written in |
| "terminal panel needs more polished" | Drawn as a pane like the others, each named by its folder |
| "viewing document on phone. No padding?" | 16px at both sides of every view |
| An icon while writing "is not helpful and takes space" | Nothing under the field while a phone's keyboard is up |
| Sessions in the bottom bar: "belong to coding app, not global" | A part shows only what belongs to it |
| Names in that bar: "remove the text … compact" | Icons alone there. Elsewhere actions have words |
| "should have a max height for image" | At most about a third of a phone's screen; a press shows all of it |
| A house for Home: "I like the pie icon" | Pi's mark |
| "I thought I said I don't like this row?" (a row for the project's conversation in the sidebar) | None: the project is the conversation. Its own row is marked while that is open |
| "Hold the project line to go straight into the convo. Tap goes to project home" | So it is, with a finger on a phone and with a mouse (a tablet's long press is Pi's own menu, with the way there in it): the row presses in a little, and opens before the finger lifts. The same in words in the row's menu |
| "Archive should be an action, not a prompt." "I don't want to limit a pill to just a prompt, it can be a good next action as well" (a pill that sent "Archive this session") | What can simply be done is done by the press, with a sign of its own in place of the send arrow and one word. Words for the agent keep the arrow. Both in one row, the best first |
| "The home screen, I think right now it's focused too much on coding" (the big mark, a headline and Coding's sessions) | What is there in all of Pi, by what it wants of him: a project as itself, a failed automation, a review due, a document. The message box is on top without the mark and the headline, which stand only where there is nothing to list |
| "it leaves a big gap from the lock to the three dots icon" (a project's row pointed at, its creatures gone) | A lock says something of the name, so it stands right after it, and a long name is cut before it. Only what is at the row's end gives way to the dots, whose room is kept: nothing else moves |
| The fade, the arrow and the lock over "Drop files to attach" (he circled them) | What is laid over a whole pane covers all of it. A pane's content keeps its layers to itself (`isolation`), never a bigger number (`studio/ground.module.css`) |
| The message box at Home's foot, over the bar (a prototype): with the bar "I don't think it's look good" | It stays on top, "more balanced". Two buttons there, a keyboard and a microphone, looked "kind of better": to be looked at again later, not built |
| "Dont need the conversation title. Even the avatar maybe … Open button probably dont need. Chevron right is enough" | One line of the last words and a chevron, the whole row the press |
| "On mobile, when you are in a thread, how do you perform an action like Archive? … like a dead end. You have to open the sidebar" | What can be done with what is open is done from its own name: the usual three as a sign over a word, 58 high in the rows' box, and More, over the views (`studio/acts.tsx`). Never a list of our own: it is the menu Pi has for its row |

## Values

From `packages/studio/tokens.module.css` unless said. **Settled**, all of it; the table in Studio's README is the short form.

| | Desktop | Phone (under 48rem wide) |
| --- | --- | --- |
| Type | 12 a time or count, 13 around the work, 15 the work, 17 and 20 titles | 12, 14, 16, and Pi's titles |
| Weight | 400 words, 500 what is named or pressed, 600 a title | the same |
| Controls | 28 or 32 high, icon 16 | 44 to press, at least 36 high, icon 20–24 |
| A row with two lines (Home, a project) | 52 high, padding 9 by 12, gap 12 (`tasks/work.module.css`) | 60 high, padding 9 by 8 |
| A sidebar row | 30 high, 4 to the next | 38 high |
| Corners | 8 a control or row, 14 a card, pane or picture, 20 the message field | the same |
| Gaps | 8 between panes, 6–8 between buttons, 20–28 before a new group | the same |

- **Colour:** a ground, panes on it, ink. Second ink for lines under a name, times, headings. Edges are one hairline, no
  heavy borders. Colour means something: **amber** waits on the person, **blue** is links, focus and what is on, **red** deletes.
  The one main button of a screen is ink on the page, not blue. **Tung** asked for more contrast on Send's arrow: check yours.
- **Icons:** Pi's own from `/v1/web`, one size in a row, `--semantic-color-icon-secondary`. No emoji.
- **Motion:** `--studio-quick` 160ms for a state, `--studio-glide` 380ms for something that goes somewhere, both soft at the end.
  **Tung** wanted sheets and menus to move, and "one transitioned element is enough": only the thing just used moves.
  Nothing moves with `prefers-reduced-motion`. Nothing jumps because a text got longer: give it a steady height.
- **Creatures** stand for sessions, everywhere the same one; an egg is work with no session yet. Name `SessionFace` as
  `packages/tasks/face.tsx` does, with Pi's marks where Studio is off. Don't use them for anything but sessions.

## Phone first

- He looks at it on a phone (Safari and Chrome), in light and dark. **Settled:** 390–420px wide, nothing scrolls sideways.
- 44px to press. A row is one press as a whole; the rest of what it can do is behind one "…", which opens a sheet.
- **Tung**, of dictation: "we should have a second button like a send button, because most of the time I don't review the message. So
  the send button should be the primary action … just send it, and the server will process it … a stop button and a send button next to
  each other on the right. That will be faster." What he does most is the one ink button, where Send always is, and nothing is
  waited for after it: a quiet line stands for the message until it is there (`dictation/sent.tsx`).
- **Tung:** "Tap for default behavior, hold for the secondary one." A tap does the usual, a hold (450ms) the second thing,
  with a small sign while it is held and nothing done when the finger leaves it (Send: `packages/queue/hold.ts`).
- Nothing by hover alone: what a desktop shows under the pointer a phone has in the sheet.
- The bar at the foot (46px) is Pi's: Home, apps, Inbox. Put nothing there. The row under the message field has room for the
  model and one or two short things: add nothing without need. It is one line, however long a name in it is (**Tung** sent a
  picture of it in two): what a plugin has there is its icon alone, 44 to press, and as high as the row is without it, so the
  field doesn't jump. Its words show where the row, not the window, has room, cut with "…" (`worktrees/button.module.css`).
- A sheet's main button stays in sight however long the text: long text scrolls in a room of its own.
- With the keyboard up only the field and what is written show.

## The usual parts

Look at `packages/tasks` for each: `pieces.tsx` (rows, cards), `piece-sheet.tsx`, `settings.tsx`, `home-screen.tsx`.

- **List row:** mark or icon, name (500, one line, cut with …), one quiet line of what it is at, the time at the end. No
  border, no box; it lights up under the pointer, and its actions take the time's place there. One that only leads
  somewhere is its words and a chevron. What stands above or below it lines up with it: text on text, icon over icon.
- **What a row opens** (**ours**): what came of it, such as its last run's session. With nothing yet, the sheet behind its "…".
- **A list across the apps (ours)**, Home (`studio/agenda.ts`): what needs him, what is at work, what comes up today, and five last things, at most
  three of a kind while there are others. One row for one thing: a project stands for its sessions, an automation for its run. A session is its creature,
  all else its icon, 18 in a tile as large, tinted amber where it waits on him. A group has its name only beside another, nothing is
  counted, and the time at the end of what is to come is a clock's. It shows once it is whole, and while a finger or the pointer is at it nothing
  changes places: that waits 1.2 s (`studio/home-still.ts`). On a phone signs, headings and times begin and end at the field's own edge,
  on a desktop at that of the words in it.
- **Tung**, of the menu at selected words: "Reply with Dictation: having the dictation turned on right away, it will be quicker. Dictation is the
  main way of input we have while working with the agent, so we need to prioritize that." Speaking comes first wherever a person answers.
  On a phone that menu has five signs at most, 44 each, the first with its word; it stays clear of the phone's own menu and handles.
- **Two buttons side by side** are a pair, 8 between them, on a phone too: **Tung**, of Stop and Send set 28 apart for a thumb, "Why is there
  so big space between the stop and the send button now?" Both are round, one in ink. Each has 44 to press all the same, by reaching further
  at its other side: the two meet in the middle. That is any coarse pointer, not only a narrow page: a turned phone is wide.
- **What a press unfolds in a chat (ours)** stays where it was pressed, or goes up to 40 under the list's edge where its text is longer than
  the page (`studio/in-sight.ts`, the same file in three plugins).
- **Card:** only for what waits on the person: amber tint, their choices on it as buttons. Not for lists.
- **Decision** (`tasks/decision.tsx`): the card of what only he can decide, after Conductor's. The question 500, one or two sentences;
  the recommended answer first, the one main button, "Recommended:" and half a line why beside it; the others secondary, "Something
  else" as words, all in one row that wraps. **Ours:** answered it is a quiet line, question and answer, the question cut first; the
  answer isn't said a second time as a message. On amber a secondary button's ground is ink at 8 to 12%, by Elanor's token. Pi's
  own request carries it: a new kind of question to a person is one of those, never a card with a list of its own.
- **Way back (ours):** to something that waits and is scrolled away, amber words with an arrow in the row under the message field, only
  while it is out of sight.
- **Sheet:** Pi's `RowSheet`. Name and state, what there is to know, **one** full-width button for the next step, then rows with
  icons for the rest, what deletes last and red.
- **Form:** Pi's rows (`SwitchRow`, `ValueRow`) with one short line under the label; a longer text in a field that grows.
  Save shows once something changed. **Ours:** where the fields make up a plan, one line over the button says it back in plain
  words ("Weekdays at 09:00, first tomorrow"). Several of a set that are on are tinted blue, as ink is the main button's.
- **Empty state:** say in one line what will be here, and one button if there is something to begin. No row of disabled buttons.
- **Offer (ours):** something new a person might want is offered once, where it would have helped, as a quiet line under the message
  box: icon, a short question, the word to press, a cross. Either answer ends it; the settings have it from then on (`notify/offer.tsx`).
- **Steps to do elsewhere (ours):** two or three rows of a sheet with a number for the icon, so words stand under the title's; the one
  button is what has to be pressed here (`notify/steps.tsx`).
- **On a lock screen (ours):** the session's name, then one plain sentence of what it says. No plugin's name, no "New message from".
- **Pi's own question or request (ours)** is the same card in a chat (`studio/asks.module.css`): the question 500, why under it, its answers, and
  no word for what the card is or that it waits. Over, it is one line of 28: sign, question, how it ended in ink. A failure is a card
  of the same measure in red, said once.
- **Quiet line**, for what comes into a chat from anyone but a person, where the Detail level shows it: one grey line, icon 16,
  who and in a few words what, " · " and the time, a chevron. A press unfolds the whole of it under the line in a soft box, with
  "Open" at the line's end as the way to its session; a second folds it. Several in a row are one, "4 updates". What a session was
  begun with has its line at every level. What needs the person, a question, an approval or a failure, is never one and always
  shows. Studio does it for messages (`studio/quiet.tsx`); a plugin that draws its own has the same file
  for it (`quiet-line.tsx` in `tasks` and `automations`), marked `data-quiet-line`. **Ours**, seen in Amp: its lead's chat holds what the person wrote,
  answers without a box and a card for each thread, and an ordinary one a stretch of work as "Worked for 6 minutes".
- **What takes long (ours)** (`limits/long-run.tsx`): from a minute on, what it is about and how long, "Runs tests, 3 min": on a card in the
  place of its state, in a session on the row over the message field where Coding has its icons at the other end. It is laid over
  that row, so the field stays where it is.
- **What waits (ours)**, over the message field (`queue/waiting.tsx`): lines without a box, 32 high and 44 on a phone, a sign over the
  field's first button and a cross over its last. More than four scroll and fade out where they go on. The one at work in the
  field is tinted blue, with "Cancel" at its end. Six dots are a handle, and only where there is something to change places with.
- **Pictures of a result** (`tasks/pictures.tsx`), after Superconductor's: with the answer, at most three side by side, equally high
  (18rem, a third of a phone's screen at most), corner 14, one hairline over their edge, 8 between. "Before" and "After" under them and
  no other word, no file name. Large at a press in Pi's own viewer, swiped through. A video is its still with a play mark of 40, plays in
  its place at a press, silent, and is large at a second. They keep their room before they are loaded; one that is gone takes none.
- **Pictures in an answer** (`visuals/shown.tsx`): the same measures. The words the agent gave one are under it, in the middle, or from the
  left where it stands alone. One that isn't there is a grey line, its words, " · " and why (**ours**), not a hole. A press on one leaves the
  focus where it was, or what comes under an answer moves the chat (**ours**).
- **Done (ours)** (`replies/done.tsx`): what a press did, where it leaves nothing to see: a word and **Undo**, at the top of the page for seven seconds, longer under the mouse. Not where the result shows by itself.
- **Error:** Pi's `ErrorLine` where it happened, in words for a person: what went wrong and what to do.
- **Under the field (ours)** a desktop says no more than a phone: model, a plugin's sign, where it works, how full, what it cost. Figures are a press away.
- **A row in anything that opens** over the page is 44 on a phone (**ours**), also in a menu made for a mouse.
- **Nothing gives way while it is made (ours):** what takes another's place, as a drawing its source's, keeps that height until it stands, and
  what comes under an answer has its room from the first word. A chat that lost its height for a moment opens in the middle.
- **How something was found (ours)** (`tasks/proof-part.tsx`): one sign before the word for its state, a green tick, a red cross, a ring with a
  bar for what couldn't be checked, an empty ring for what wasn't; never a count on a card. In a sheet each point is its sign over the rows'
  icons, its sentence over their words, what was seen in grey under it, and its picture.
- **Mark or status:** a small icon or dot and a word or two, beside the thing itself. Nothing when all is well (**ours**).
  Where it is also the way in, as the checks' beside Send, a sign alone then, and its word only when something is wrong (**ours**).
- **Long output:** what went wrong first, about 12 lines, and "Show all" on the page itself: no small window to scroll in on a
  phone (**ours**).
- **Code (ours):** a long line goes on under itself, a little further in, never sideways. On a phone it runs from edge to
  edge without a box, and the file's name stays over its lines.
- **One of several (ours):** "3 of 5" and a thin line in as many parts, the one shown in ink; the next is the one main button.
- **A page's name (ours):** an app's own page is called by its name alone: 22 on a phone and 20 on a desktop, 600, no picture and no line
  under it. Its middle is 38 under the pane's edge on a phone, 54 on a desktop, its words 16 from the pane and at the edge of what is
  listed under it; how it stands or its one button is at the same line's end. The words' column is 40rem wide. A place or a thing in
  Settings keeps its picture, which says what kind it is (`studio/test/pages.test.ts`).
- **Edges (ours):** in a list without a box the rows' words begin under the name, and light up 12 past them. A box begins where the name
  does, its rows' words and the headings over it 12 further in.
- **A row that does something (ours)**, "New here", "Add plugin", is ink with a grey sign, as an act in words is. What a row is set to stands
  whole at its end, clear of the "…"; what explains it wraps. A field's words begin where a row's do, 12 in, and so does what is said over it.
- **One of several with an act of its own (ours)**, a topic with Continue: a row like any other, the act a quiet button at its end. The page's
  one ink button is the one that makes a new one (`tutor/topics-screen.tsx`).
- **What unfolds in place (ours)** has the lines' chevron, which turns down; never a browser's triangle.
- **Amber words (ours)** stand on their own tint: `#965608` in the light, 4.5 to 1 at least (`tasks/test/amber.test.ts`).
- **The way back (ours)** at the top of a page is grey words behind a chevron, no line under it, in every app.
- **What is over (ours):** how it ended is words in the row's quiet line, never a pill. A count beside a list's name is quiet, only the bar's calls.
- **The other answer (ours)**, "Decline" or "Cancel" beside the one button, is ink of its height and type. Blue would be a link.
- **Header:** what is shown, by name, at the top left; settings of it a small gear beside the name. No second title below.

## Words on screen

**Ours**, from what he asks of answers here: plain and short. Name the thing, not the mechanism ("Open", "Start all 3", "took 12m").
Verbs on buttons, one to three words. No jargon, no exclamation marks, no "successfully". A hint is one sentence or none.

## A polish pass

1. Take the screenshots, below. Put yours beside `packages/tasks`' at the same size and look for what doesn't belong.
2. Can someone new tell in three seconds what this is and what to press? If not, cut before you decorate.
3. One main button? One size of icon, control and corner? Nothing in a box that needn't be?
4. Edges and middles: measure with `getBoundingClientRect`, don't trust the eye. Same room on opposite sides.
5. Try it with real, long content: two lines, 1,400 characters, no content, twenty rows, an error.
6. Each state: hover, focus by keyboard, pressed, disabled, working, done.
7. Phone and desktop, light and dark, with Studio and without. Nothing wider than the screen.
8. Hold what you fixed with a test that fails without it.

Screenshots come from the package's browser test (`AGENTS.md`, Browser tests), as `packages/tasks/test/browser.test.ts` takes them:
`TASKS_BESIDE=studio,selection TASKS_SHOTS=<folder>` for the look with Studio, without `TASKS_BESIDE` for Pi's own. Give your test
the same two variables. For what he is shown, a phone's view at twice the pixels, and a film where something moves:
`packages/tasks/test/film.ts` (`sharp`, `film`; the film needs `ffmpeg`, which is installed). **He judges from pictures:** look at every one yourself first, at full size.
