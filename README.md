# Pi Roam plugins

Our plugins for [Pi Roam](https://pi.dev), one per folder in `packages/`. Each has its own name (`tung.<name>`), version,
changelog and tests.

| Plugin | What it does |
| --- | --- |
| [`tung.look`](packages/look) | One calm look for all of Pi, other people's plugins included |
| [`tung.replies`](packages/replies) | Suggested replies above the message box after each answer; a press sends one |
| [`tung.studio`](packages/studio) | A simpler way around Pi and a calmer look: the apps on every page, a Home of what needs you, a creature for every session |
| [`tung.tabs`](packages/tabs) | Five tabs you choose, the same on every device: a bar on a phone, a rail on a desktop |
| [`tung.titles`](packages/titles) | Short session titles, written by a cheap model after the first answer and checked after the second |
| [`tung.tutor`](packages/tutor) | A Socratic tutor with skill levels worked out from graded answers, and spaced review |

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
