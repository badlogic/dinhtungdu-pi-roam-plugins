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

Another app's sessions stay in that app: those in a place made by a plugin with an app of its own (Tutor's) are not on Home,
and don't ask for the person here.

Pi's own Home shows until there is a first session, as it sets a new Pi up; then this one stands in for it. Turning the
plugin off gives Pi's own everything back: it stores nothing but, on each device, where each app was left.

## How it is made

Nothing here is written for another person's plugin by name, and nothing should be; Pi's own parts are what it is for.

| Part | How |
| --- | --- |
| Title bar, sidebar, its foot, the tabs over panes, a phone's tabs, the working mark | Pi's component tokens, replaced (`web.tsx`). The sidebar is Pi's model with another look: its sections, menus, folds and drags are untouched |
| A phone's bar | Drawn beside Pi's title bar by what replaces it (`dock.tsx`), so it is wherever that bar is |
| Home | An app of its own (`home.tsx`) around Pi's start composer |
| Colours, type, corners, shadows | Elanor's tokens (`tokens.module.css`), which every plugin draws with |
| Quiet lines | Pi's part for who sent a message, replaced (`quiet.tsx`; `sender.tsx` is Pi's line once more, where it stays): it stands in the message, so a few rules make its bubble a line. Which take no room and which stand together is read from the rows (`quiet-runs.ts`), as only the page knows what every plugin drew in them. Pi exports its Detail level to no plugin: `detail.ts` names it, and a test holds it to Pi's |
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

A class name is no promised API, nor is a data attribute: `test/names.test.ts` fails, by the name, when an update renames one the
look leans on (`PI_ROAM_AT=<folder of @earendil-works/pi-roam>` asks another Pi). Until it is fixed, that part looks as Pi draws it.

What is drawn in place of Pi's offers what Pi's does, in Pi's words where Pi has them, so it follows the person's language: New's
menu has every kind a plugin has Pi recommend (`Recommended`), and a phone's tabs are tabs to a keyboard and a screen reader. Pi's
own addresses are in `addresses.ts` alone.

## For other plugins

Colours, type and corners come by Elanor's tokens, without asking. A plugin that lists sessions can also show each as its
creature: `SessionFace` (`session-face.ts`), `{ session, mood, size? }`, an egg for work with no session yet. Name it by a copy
of its one line and ask `useComponent` for it: nothing is needed from this folder, and while Studio is off it is `undefined`.

**A large button on a phone.** There a button looks 36 high in a card or a form. The one that ends a sheet or a page, from edge
to edge, is 44 and says so by `data-studio-ends=""` on the button itself. Pi's own are found without it.

**The sidebar's sessions**, beside the page while it is hidden, are those whose rows are drawn. A plugin whose style takes rows
out of the list, or gives them back, tells so by an event on the document, `tung-sidebar-relisted`, as nothing else says it.

**A place of a plugin with an app of its own** (one that is listed) is that app's: its sessions are not on Home and never the
one that needs the person here. A plugin without an app leaves its places' sessions to Coding, and so to Home.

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
