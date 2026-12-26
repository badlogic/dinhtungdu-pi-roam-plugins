# Pi Roam plugins

Our plugins for [Pi Roam](https://pi.dev), one per folder in `packages/`. Each has its own name (`tung.<name>`), version,
changelog and tests.

| Plugin | What it does |
| --- | --- |
| [`tung.automations`](packages/automations) | Prompts that run by themselves, once or on a schedule, in a session that keeps its context or in a new one each time |
| [`tung.checks`](packages/checks) | Proof that what an agent built works: once it says it is done, another agent tries each point in the running app, with pictures and films, and what failed goes back; and the project's own checks, run by Pi, with goals that go on until they pass |
| [`tung.claude-agent`](packages/claude-agent) | Claude as a model provider through Anthropic's Claude Agent SDK: the Claude Code on this machine answers with its own sign-in, Pi carries out the tools. For the owner's own sessions |
| [`tung.dictation`](packages/dictation) | A microphone beside Send: speak the message, on a locked phone too where the phone allows it; written down on the machine Pi runs on |
| [`tung.drive`](packages/drive) | An agent starts the project's own app apart from everything else, uses it as a person does, and keeps a picture of each step and a film |
| [`tung.limits`](packages/limits) | No session stands still: every command has a limit and ends with all it started, a model or tool that gives no sign of life is ended, and what takes long says so |
| [`tung.next`](packages/next) | A hand-drawn arrow at the best thing to press next, anywhere in Pi, whichever plugin it belongs to |
| [`tung.notify`](packages/notify) | Your phone tells you when something needs you or is done, with Pi closed too: Web Push from Pi's own server, no account with anyone |
| [`tung.queue`](packages/queue) | Hold Send to have a message wait until Pi is done; what waits stands over the message field, to change, move, send now or take back |
| [`tung.replies`](packages/replies) | Suggested replies above the message box after each answer; a press sends one |
| [`tung.selection`](packages/selection) | A menu at the text selected in a conversation: reply to it by voice, quote it, discuss it in a new session, copy it, link to it |
| [`tung.studio`](packages/studio) | A simpler way around Pi and a calmer look: the apps on every page, a Home of what needs you, a creature for every session |
| [`tung.tasks`](packages/tasks) | A project run from one ongoing conversation: it splits work off to sessions of their own, looks after them by itself, has what they finish proven, and shows what waits on you |
| [`tung.titles`](packages/titles) | Short session titles, written by a cheap model after the first answer and checked after the second |
| [`tung.tour`](packages/tour) | A large change explained as a few steps in the order they make sense, with every changed file in one of them |
| [`tung.tutor`](packages/tutor) | A Socratic tutor with skill levels worked out from graded answers, and spaced review |
| [`tung.visuals`](packages/visuals) | Answers drawn in the reply: tables, charts, cards, tabs and forms, with the whole OpenUI library, and pictures and films |
| [`tung.web`](packages/web) | Agents search the web, open pages, PDFs and GitHub addresses as clean text and check claims against sources: at once, without a key, and with Google where Antigravity is signed in |
| [`tung.worktrees`](packages/worktrees) | A copy of the project for each session, ready at once with its dependencies, and one press to put its work on main or in a pull request |

## Develop

Needs Node 26.15.1 or newer (Pi Roam's own requirement).

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
npm run test:page
```

New plugin: `pi-roam plugin new packages/<name> --name tung.<name> --description "…"`, then `npm install` here. It is
added to the running Pi as a source; after edits, press **Apply** on the Plugins page.
