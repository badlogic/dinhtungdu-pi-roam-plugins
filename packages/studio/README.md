# Studio

A simpler Pi to go around in, and a calmer one to look at.

- **The apps are always there**, by name, at the top right of every page. One press goes to an app, back to where you
  left it.
- **A phone goes between them at its foot**, on every page: Home under the Pi mark at one end, the Inbox with how many wait
  in it at the other, the apps between, which go along under the finger once there are many. By icon alone and low, as it
  is for going quickly between what matters; what is seldom needed (the profile, Settings) is under the person at the head.
  An app's own stays in it: a press on Coding when it is shown already opens its list. It makes room for a keyboard.
- **On a phone a chat ends in one row**: suggested replies, then a small pill with the keyboard and the microphone, and Stop while
  the agent works. The chat goes on under it. The keyboard opens the message box, which goes again once you leave it empty, by a press
  in the chat, scrolling, putting the keyboard down or Back; with something written it stays, one line high. The line under the box (model,
  place, figures) is left out there: "Show model, branch and cost", in Preferences beside Detail level, has it back in every chat.
- **The Inbox and Settings are no app's**: they stand after the apps, each a place of its own from wherever you are.
- **The session's name stands at the top** and stays there, however the views below it are opened, split and dragged.
  Those have tabs that say what they are: Chat, Files. A conversation alone has none.
- **What can be done with a session is done from its name.** On a phone a press on it has Archive, Rename and Pin under the name and
  the rest behind More, over the views; on a desktop it opens the same menu as a right click on the session's row. It is
  Pi's own menu of that row, with your rights, its questions and what other plugins add. Archive leaves you at the place the session was in,
  with Undo for a moment. A session in the Archive can't be opened, so it comes back from the Archive in the sidebar. In another
  app's page (Tutor's) that app has the bar, and there is no such menu.
- **Home** is the message box and, under it, what is there for you in all of Pi: what needs you, what is at work, what comes up
  today, and a few last things of every kind, each opening where it belongs. A project is one row, not its sessions. What is
  empty doesn't show. Cmd+J (Ctrl+J) goes there from anywhere, and back.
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

Another app's sessions stay in that app: those in a place made by a plugin with an app of its own (Tutor's) are on Home only
while they ask you something, and the bar's "Needs you" leaves them out.

A document, board or widget stands at Home by when it was made: Pi doesn't note when one was changed.

Pi's own Home shows until there is a first session, as it sets a new Pi up; then this one stands in for it. Turning the
plugin off gives Pi's own everything back: it stores nothing but, on each device, where each app was left.

## The foot of a phone's chat

Everything that stood there, and how many presses it is from the chat now. Back closes each before it leaves the chat.

| What stood at a chat's foot | From the chat, on a phone |
| --- | --- |
| Speak; stop the agent; a suggested reply | the row, 1 press |
| Write | the keyboard, 1 |
| Files, commands, `@`, `/compact`, hold Send to queue | the keyboard, then in the box as ever, 2 |
| Model, thinking, worktree, computer, context, cost | in the line under the box, once "Show model, branch and cost" is on in Preferences, under Transcript. It is there in every chat then, also with the box closed, and each is 1 press |
| Who may come in, what agents may | the session's name, More, Share… |
| Who is here, agents at work, what waits, a way back to a decision | beside the pill, 1 |
| No model, not signed in, a machine that is away, a queue that stands still | a line of its own over the row, as each needs the person; a context nearly full its figures in amber |

On a phone turned on its side, on a tablet and in a narrow window with a mouse, the message box is Pi's own as ever, and so are those of
Home and New session.

## How it is made

Nothing here is written for another person's plugin by name, and nothing should be; Pi's own parts are what it is for.

| Part | How |
| --- | --- |
| Title bar, sidebar, its foot, the tabs over panes, a phone's tabs, the working mark | Pi's component tokens, replaced (`web.tsx`). The sidebar is Pi's model with another look: its sections, menus, folds and drags are untouched |
| What the session's name offers | The sidebar's model, which `rail.tsx` gives to `acts.tsx`: its row, its menu, and Pi's dialogs. Pin's call is the one thing a row brings itself, Pi's own mark |
| A phone's bar | Drawn beside Pi's title bar by what replaces it (`dock.tsx`), so it is wherever that bar is |
| A chat's foot on a phone | Pi's own message box, drawn small by one mark on the conversation (`chat-foot.tsx`, `chat-foot.module.css`), with a button of ours in it. Whether the line shows is one of Pi's preferences, for each person, its switch beside Detail level (`line-switch.tsx`). It is all laid out once as it opens, and what is seen of it moves there by itself (`smooth.ts`) |
| Home | An app of its own (`home.tsx`) around Pi's start composer, its mark and headline left out while there is something to list. The list is worked out in `agenda.ts` from Pi's lists of sessions, documents, boards and widgets, the requests in the person's Inbox, and what other plugins give (`home-rows.ts`); while a person points at it or scrolls, what changes waits (`home-still.ts`) |
| How Home looks | One row for one thing, at most three of a kind among the five last ones while there are others. A session is its creature, all else its icon, 18 in a tile as large, amber where it waits. A group has its name only beside another. On a phone signs, headings and times begin and end at the field's own edge, on a desktop at that of the words in it. The message box stays on top: at the foot it didn't look good to Tung, but its two buttons there, a keyboard and a microphone, looked "kind of better", to be tried again some day |
| The acts under a phone's name | Three, each a sign over a word, 58 high in the rows' box, and More |
| Colours, type, corners, shadows | Elanor's tokens (`tokens.module.css`), which every plugin draws with |
| Quiet lines | Pi's part for who sent a message, replaced (`quiet.tsx`; `sender.tsx` is Pi's line once more, where it stays): it stands in the message, so a few rules make its bubble a line. Which rows take no room and which lines stand together are rules of their own (`quiet-rules.ts`), over what is read from the rows on the page (`quiet-rows.ts`), as only the page knows what every plugin drew in them. Nothing else of ours looks at the chat's rows. Pi exports its Detail level to no plugin: `detail.ts` names it, and a test holds it to Pi's |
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

**Something for Home.** Home is one list of what is there for a person, and a plugin gives it its rows: its web facet collects
`homeRows("<its name>", source)` (`home-rows.ts`) into Pi's `Components`. `source` is a component that draws nothing and tells `onRows` what
it has, `[]` for nothing, again at each change. A row says its name, one quiet line, `when` it counts, `at` what moment, its icon and where it opens:

| `when` | Is |
| --- | --- |
| `needs` | It goes on only once the person did something |
| `now` | It is at work |
| `next` | It comes up today; with an `at` to come its time shows |
| `last` | None of these: it stands among what was last touched, and shows while it is among the newest |

`session` is the session a row is about, `holds` more it stands for: they have no rows of their own, what they ask shows on this one, and a
press then goes there. Leave the line out where the session says it better. Home alone decides order, look and how many fit. Name it by a
copy of that file; while Studio is off, nobody reads it.

**The row at a chat's foot, on a phone.** There the message box of a conversation is a small pill at rest: the keyboard, and what is
for talking. `data-studio-chat` on what holds the chat and its message box says how the box is: `rest`; `draft`, one line high with
words in it; `open`, as Pi has it. While Studio is off, and on anything but a phone, it isn't there. What a plugin has in the box,
over or under it, says by `data-studio-rests` on its own element whether it is in that row too. Without the mark it waits until the
box is open, but for what stands over the field, which has a line of its own.

| `data-studio-rests` | Where it is while the box is small |
| --- | --- |
| `""` | In the pill, for a button beside Send. Else beside the pill, in what room is left, on one line. What stands over the field in the open box opens that by a press on none of its own buttons |
| `"line"` | On a line of its own over the row: only what needs the person |
| `"row"` | In place of all of the row, for something in the box that goes on for a moment |

Words put into the box, or the cursor, open it.

**A large button on a phone.** There a button looks 36 high in a card or a form. The one that ends a sheet or a page, from edge
to edge, is 44 and says so by `data-studio-ends=""` on the button itself. Pi's own are found without it.

**The sidebar's sessions**, beside the page while it is hidden, are those whose rows are drawn. A plugin whose style takes rows
out of the list, or gives them back, tells so by an event on the document, `tung-sidebar-relisted`, as nothing else says it.

**A place of a plugin with an app of its own** (one that is listed) is that app's: its sessions are on Home only while they ask
the person something, and never the one that needs them in the bar. A plugin without an app leaves its places' sessions to Coding, and so to Home.

**How calm a chat is, is Studio's to say.** A plugin that draws in a chat says by a mark on its own element, from its first
drawing on, how quiet that is, and does nothing else for it: it looks at no other row and needs no setting. "At a quiet level"
is Pi's Detail level at Answers only or Standard.

| Mark | On | What it does |
| --- | --- | --- |
| `data-quiet-line=""` | A line that is news and nothing more, in a row that holds nothing else, unfolded by a button with `aria-expanded` | Its row takes no room at a quiet level, and joins the others in a row at a high one |
| `data-quiet-line="stays"` | The same | It is there at every level |
| `data-quiet-turn=""` | Anything a plugin draws in a message to the agent (an input with an entry of its own) | At a quiet level the message takes no room, nor what the agent does about it, up to the next message |
| `data-quiet-turn="always"` | The same | So at every level |
| `data-quiet-keeps=""` | Something drawn in such a message, or among that work, that the person has to see: work begun, pictures, a question | It is there all the same. A quiet line beside it in the same message still goes |
| `data-quiet-steps=""` | A hidden element anywhere in a session's view | At a quiet level that session has no lines of the agent's steps, only the sign that it works |
| `data-quiet-earlier=""` | A link, `hidden`, in a quiet turn's message, to what was said before it | Shown where the list, which draws about a hundred rows, has nothing but such turns. Without one, their lines show then |

These always stay in a quiet turn, too: what people wrote, final answers, failures, Pi's own request cards, any other entry that
is no message, and all of a turn somebody came to by a link or a search. What carries no mark stays as its plugin draws it. With
Studio off the marks do nothing: draw a message so that it looks right as a line of its own, over the steps Pi draws.

## Changing it

```sh
npm run format && npm run check
PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<Chromium> npm test
PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<Chromium> test/only.sh "phone's foot"   # the tests with these words in their name
node aurora.mjs   # draws the start screen's aurora again
```

`test/rig.ts` holds a Pi with work in it open to look at, driven over HTTP. `test/home-world.ts` makes one with something of every app
in it for Home; `HOME_SHOTS=<folder>` keeps the pictures of `test/home.test.ts`.
