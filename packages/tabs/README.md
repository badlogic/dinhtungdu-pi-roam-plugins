# Tabs

Five tabs you choose, the same on every device: a floating bar at the bottom of a phone, a slim rail beside a desktop's
window. They are the way around Pi; what they open (the chat and its composer, the sidebar, the Inbox, a project, a
board) is Pi's own, unchanged.

## For people

- **Tabs**: Chats, Inbox, Projects and Library to start with, and one place free. Chats and Library always stay.
  A tab goes back to where you left it; pressed again, to its start.
- **Customize**: hold a tab, or press + on the desktop's rail. Add an app, a project, a board, a document or a widget;
  with five tabs, choose which one it replaces. Drag (or use the arrow keys) to reorder. *Show names* puts each tab's
  name under its icon.
- **A project's tab** narrows the sidebar to that project, with every menu and fold Pi gives it. Chats shows everything.
- On a desktop the rail also has Home (the Pi mark) and Search. The sidebar leaves out its own Home and, while Inbox is a
  tab, its own Inbox button.
- **Library**: every app, board, document, widget and project, each a press from being a tab. With a mouse, drag one
  onto the tabs.
- **Add to tabs** is also in the menu of a row in the sidebar.
- **What your agents are doing** shows in the title bar of every page while any works or waits for you.

## Rules

- The tabs are your own preference, kept on the server: every device you sign in on shows the same ones.
- A tab whose target is gone hides, and customizing shows it so you can remove it.
- A session is no tab: it stays in Chats, where it can be pinned.
- What you open from a tab stays in that tab, unless it is a tab itself.
- The Library lists boards, documents and widgets for the Pi's owners only (Pi lists things across places to no one
  else); anyone can add one from the sidebar's menu or from *This page* while customizing.
- An app that keeps its reader in (no title bar) keeps the tabs out too.

## How it sits around Pi

It replaces nothing: a page hold draws the tabs and CSS leaves them room. Three things lean on markup of Pi's that is no
promised API (`data-frame`, `data-coding-item`, `data-coding-rail-foot`): the room for the tabs, a project's narrowed
tree and the buttons left out. If an update changes them, the sidebar shows whole again; the browser test notices.
