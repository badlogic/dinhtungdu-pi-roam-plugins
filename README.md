# Pi Roam plugins

Our plugins for [Pi Roam](https://pi.dev), one per folder in `packages/`. Each has its own name (`tung.<name>`), version,
changelog and tests.

| Plugin | What it does |
| --- | --- |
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
