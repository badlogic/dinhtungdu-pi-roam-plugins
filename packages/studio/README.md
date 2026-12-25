# Studio

A simpler Pi to go around in, and a calmer one to look at.

- **The apps are always there**, by name, at the top right of every page. One press goes to an app, back to where you
  left it.
- **A phone goes between them at its foot**, on every page: Home under the Pi mark at one end, the Inbox with how many wait
  in it at the other, the apps between, which go along under the finger once there are many. By icon alone and low, as it
  is for going quickly between what matters; what is seldom needed (the profile, Settings) is under the person at the head.
  An app's own stays in it: a press on Coding when it is shown already opens its list. It makes room for a keyboard.
- **The Inbox and Settings are no app's**: they stand after the apps, each a place of its own from wherever you are.
- **The session's name stands at the top** and stays there, however the views below it are opened, split and dragged.
  Those have tabs that say what they are: Chat, Files. A conversation alone has none.
- **Home** is the composer and Coding's sessions: the ones that need you, the ones at work, then the rest. Cmd+J
  (Ctrl+J) goes there from anywhere, and back.
- **A picture you send is seen**, by itself over the bubble of your words, where Pi shows its file's name; a press shows it
  full screen.
- **A session is put away with one press**: pointing at it shows Archive. Its whole menu is a right click away, and a
  phone keeps its button.
- **The sidebar's foot is about the sidebar**: how much of a place it shows, a layer more at each press (sessions only,
  with documents, everything), and hiding it.
- **Needs you** shows at the top while a session has an answer you haven't seen, or failed. A press goes to the one that
  has waited longest (Cmd+Shift+J); it is gone once you have been to all of them.
- **Every session is a creature**, drawn from its id, the same everywhere it shows: grey and asleep, walking while its
  agent works, lit on its own colour when it needs you. A folded project shows who is awake in it. With the sidebar
  hidden, its sessions stay beside the page as their creatures: the same ones, in the same order.
- **And it is one creature.** Going from Home to a session and back, it goes from its row to the title bar and back to
  that row, with its name. With less motion asked for, it is simply there.
- **One thing moves, the one that was used.** A message that begins a session takes its field along, from the middle of the
  page down to the conversation, and the creature stays put.
- **Tap Send, or hold it.** A tap does what it does in Pi: while an agent works, the message goes into the work under way.
  Held for half a second it is queued instead, and waits until Pi is done; a ring fills round the arrow, with the word,
  and moving off before it is full does nothing. With no agent at work both send. Holding Stop stops nobody. Where a
  person took Pi's key for Queue away, a long press opens Pi's own menu, which has it. A finger's long press no longer
  opens that menu otherwise: to send to people, press the chat button; a right click has all of it.
- **What you queued waits over the message field**, a line each, and nothing stands there when nothing waits. A press opens
  one in the field, and Send puts it back in its place; Cancel or Escape leaves it as it was, and what stood in the field
  before is there again. Dragging its handle moves it, or "Move up" behind its dots; "Send now" gives it to Pi in the middle
  of the work, as a tap on Send would have; the cross takes it back, its words into the field if that is empty, else to be
  had for a moment. If Pi took it while you were at it, the line says so, nothing is sent, and your words stay in the field.
  When Pi fails, all of it is kept and one press sends it. Only your own are here: what other people and agents queued
  stands in the chat, as Pi has it.
- **The chat is calm.** It holds what people wrote and the answers. Messages of other sessions' agents, subagents' reports,
  plugins' news and wake-ups take no room, and Copy, Quote and the time under an answer come under the pointer, or at a press on
  the answer. What a session was begun with stays as one line at its top. A person's message, a question, an approval and a
  failure always show. Pi's own **Detail level** (Settings, Preferences, Transcript, or "Detail level…" in the command menu)
  decides: Answers only and Standard are calm; With thinking and Every step show each as a grey line, "Message from Polish ·
  14:02". A press unfolds the whole of it where it stands, with Open, the way to its session; several in a row are one line,
  "4 updates". A link or a search hit in one that isn't shown shows it. Pi keeps that level for all chats together, so it can't
  be another one in a single chat.
- **New session is the next of them**: the first row, with a creature's tile that is still empty.
- **What lies over the page moves**, any plugin's too: a sheet comes up from the edge and goes back down, a dialog comes
  out of the page.
- **What you work in lies as panes on a quiet ground.** Any plugin's view or app gets a pane, colours and corners.

Another app's sessions stay in that app: a place made by a plugin with an app of its own (Tutor's) is not listed here,
as Coding's sidebar leaves it out.

Pi's own Home shows until there is a first session, as it sets a new Pi up; then this one stands in for it. Turning the
plugin off gives Pi's own everything back: it stores nothing but, on each device, where each app was left and which waiting
message is being changed.

**What it leaves to Pi:** stopping Pi yourself gives what you queued back to the message field, all of it in one, to send or
change from there. A widget's press that waits stays in the chat, as it has no words to change. A message being changed isn't
held back: Pi takes it as it was if it is done first. On a project's own page, whose field writes to its conversation, what
waits is a press away, in that conversation.

## How it is made

Nothing here is written for another person's plugin by name, and nothing should be; Pi's own parts are what it is for.

| Part | How |
| --- | --- |
| Title bar, sidebar, its foot, the tabs over panes, a phone's tabs, the working mark | Pi's component tokens, replaced (`web.tsx`). The sidebar is Pi's model with another look: its sections, menus, folds and drags are untouched |
| A phone's bar | Drawn beside Pi's title bar by what replaces it (`dock.tsx`), so it is wherever that bar is |
| Home | An app of its own (`home.tsx`) around Pi's start composer |
| Colours, type, corners, shadows | Elanor's tokens (`tokens.module.css`), which every plugin draws with |
| Send, held | Any press can be held (`hold.ts`). Pi has no call to queue for a plugin, so the field gets the key of Pi's own Queue, whichever it is (`queue.ts`). Whether an agent works is told by a part in the composer's `attach` slot that attaches nothing, the one place in every composer of a session that takes no room (`in-composer.tsx`) |
| What waits | The queue is Pi's: read from the conversation as Pi's chat reads it, so it is the same on every device and over a reload or a restart, and taken back by Pi's own call. For the rest Pi has no call, so the session's worker does it (`worker.ts`), on Pi's inbox where it stands, each change in one commit: a message is there or taken, never lost or twice. `waiting.tsx` draws it over the field, `waiting-field.ts` has Send mean the message being changed, and the chat's rows of the same messages take no room |
| Quiet lines | Pi's part for who sent a message, replaced (`quiet.tsx`): it stands in the message, so a few rules make its bubble a line. Which take no room and which stand together is read from the rows (`quiet-runs.ts`), as only the page knows what every plugin drew in them. Pi exports its Detail level to no plugin: `detail.ts` names it, and a test holds it to Pi's |
| Sheets and dialogs that come and go in a frame | Found as they are put on the page open, and as they are taken off it (`sheets.ts`); one that moves by itself is left to it |
| Ground and panes, Elanor's parts, the places | Style sheets (`ground`, `parts`, `places`), found by data attributes and by the component's name in a class |

The scale (`tokens.module.css`) is small on purpose; anything new takes its sizes from it:

| | Desktop | Phone |
| --- | --- | --- |
| Type | 12 a time, 13 around the work, 15 the work, 17 and 20 titles | 12, 14, 16 and Pi's titles |
| Weight | 400, 500 what is named or pressed, 600 a title | the same |
| Corners | 8 a control or a row, 14 a surface, 20 the field a person writes in | the same |
| Controls | 28 or 32 high, their icons 16 | 36 or 44 |
| A sidebar's row | 30 high and 4 to the next, 13, its last mark in one column | 38 high, 16, the same |
| A field in a row | its value, at the row's end; a field once pointed at or written in, a quiet slot while empty | the same, 16 |
| What stands round rows | starts where their words do, 12 from their edge | the same |
| Focus | one ring, 2px, just inside the edge | the same |

A class name is no promised API: `test/browser.test.ts` fails when an update renames one the look leans on. Until it is
fixed, that part looks as Pi draws it.

## For other plugins

Colours, type and corners come by Elanor's tokens, without asking. A plugin that lists sessions can also show each as its
creature: `SessionFace` (`session-face.ts`), `{ session, mood, size? }`, an egg for work with no session yet. Name it by a copy
of its one line and ask `useComponent` for it: nothing is needed from this folder, and while Studio is off it is `undefined`.

A plugin that draws its own entries in a chat can have a quiet line of its own: it marks the line's element `data-quiet-line`, and
unfolds it by a button with `aria-expanded`. Its row then takes no room while Pi's Detail level is low, and joins the others in a
row at a high one, so the mark is for a row that holds nothing else. `data-quiet-line="stays"` keeps it at every level. What it
draws without the mark stays as it draws it, and stands by itself.

## Changing it

```sh
npm run format && npm run check
PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<Chromium> npm test
PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<Chromium> test/only.sh "phone's foot"   # the tests with these words in their name
node aurora.mjs   # draws the start screen's aurora again
```

`test/rig.ts` holds a Pi with work in it open to look at, driven over HTTP.
