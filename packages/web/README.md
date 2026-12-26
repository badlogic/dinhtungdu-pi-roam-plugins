# Web

Agents look things up: they search the web, open a page as clean text, read on in it, and check a claim against sources.

Every agent in every session has it, at once: no key, no set-up. Its settings are Pi's own: **Settings → Agent tools → Web**.

## What an agent can do

In Code Mode, as `tung__web__tools`:

| Tool | What it gives |
| --- | --- |
| `search({ query, count?, since?, sites? })` | Pages with what fits of each, up to 10 |
| `open({ url, raw? })` | A web page, PDF, or GitHub file, issue or pull request as clean text; the first 20,000 characters of a long one |
| `read({ page, from? })`, `read({ page, find })` | The next part of a page that was opened, or the places in it around some words, without fetching it again |
| `check({ claim, queries?, count?, since?, sites? })` | What the pages themselves say about a claim, passage by passage. It gives no verdict: that is the agent's to judge |

Every answer is typed. A search says who answered (`by`), whose words the texts are (`words`: the pages' own, or a summary of them) and,
where the first one asked didn't answer, why (`instead`). In the chat a step shows the pages it came to, each a link. Agents are told
to link in their answer what it rests on.

An opened page is kept for a week, for its session alone, the last 40 of them; it goes with the session.

## Who hears what is searched for

One choice in the settings, **Search with**:

| | Who gets the query | Needs |
| --- | --- | --- |
| **Google, by Antigravity** (first, where it can be) | Google, with your Antigravity sign-in; Exa when it doesn't answer | Antigravity's `agy`, signed in |
| **Exa, no key** (first everywhere else) | Exa | nothing |
| Exa, Brave, Tavily or Perplexity, **your key** | that one alone; no other takes over when it fails | a key |

- **A page is read by this machine.** No service hears which one, but the site itself.
- **Exa** (read on 26 December 2026): its free search has [a rate limit](https://exa.ai/docs/reference/exa-mcp) it gives no number for.
  What is asked ["is used to improve our products and technology, including by training and fine-tuning models"](https://exa.ai/privacy-policy).
- **Google**: see below. Its people may read what is asked.
- So the tools tell every agent to put no secrets, private code or private names into a query or an address. That is a rule for a
  model, not a lock.
- **Your key** is in Pi's vault. It reaches no page, session or agent, and no command line.

## Google, by Antigravity

[Antigravity](https://antigravity.google)'s own command line does the searching, as it is, with your sign-in. Tung wanted it first.

**What its [terms](https://antigravity.google/terms) and [FAQ](https://antigravity.google/docs/faq) say**, as read on 26 December 2026. Look again
now and then, for it may change:

- Allowed: "running the unmodified Antigravity harness through its supported interfaces", among them "calling it as a tool or subagent
  from another harness" and "using the Antigravity CLI in headless mode".
- Not allowed: its tokens in other software, its harness "as a raw model proxy", and "sharing, pooling, or reselling individual
  entitlements across multiple users".
- "Google employees and contractors may access, view, review and use Interactions" to improve its products. You can change that in
  Antigravity's own settings.

**What this plugin does with that.** It starts `~/.local/bin/agy` for one search and nothing else. It never looks at its sign-in. It asks
only in sessions where nobody but you, Pi's owner, can write. At most two run at once.

**It can only search.** Each run has an empty folder of its own, and an agent whose one tool is `search_web`. A hook refuses any
other tool, and a second search, and puts your query in word for word. All permissions are denied besides. Tried with the real one: asked to
run a command and read a file, it searched for those words.

**Addresses come from the search, never from a model.** A hook hands over what the search answered, before the model says anything about it, and
the run ends there. Google's redirects are followed one step, under the same locks as every page. An address it never gave leads nowhere.
Its texts are Google's own summary, not the pages', and can be wrong in a detail: agents are told to open a page before they state one. A
claim is always checked on the pages.

**It leaves nothing in your Antigravity list.** Each run is taken away by its own id once it is over, its folder too, and it writes no log. Is Pi killed in the
middle of a search, that one stays.

**It gives way to Exa** when it isn't there, is signed out, has reached its limit, takes over 20 seconds or finds nothing. After a failure it rests for
five minutes or more. A search for the last day, week, month or year goes to Exa at once, as Google can't be held to it.

| Measured on 26 December 2026, one Mac | Google | Exa, no key |
| --- | --- | --- |
| A search | 8 to 11 s | 0.7 to 1.6 s |
| Of that, starting the program | 2.5 s | 0.4 s |
| A claim checked on four pages | 18 s | 3 to 4 s |
| Tokens of your plan | about 850 | none |

It runs Antigravity's quickest model at low effort. Is speed worth more to you than Google, choose **Exa, no key**.

## What keeps it safe

Each search and each page is a program of its own that ends with its answer. Node's permission model is around it:

- **It starts no other program and reads no file** but its packages and an empty folder. So a browser's cookies, `~/.pi/agent/web-search.json`, your
  keys in the environment and a signed-in `gh` are out of its reach, whatever a page or a new version of the engine tries.
- **It connects to public addresses only.** This machine, your network at home and reserved ranges are refused by the address that is
  connected to, not only by name: redirects, odd spellings and names that point inside end there too.
- **It ends:** 25 seconds for a page, 70 for everything, 5 MB for a page, 20 MB and 100 pages for a PDF, 512 MB of memory. A Stop ends it at once.
- **A page's words are marked as a page's:** they stand between `<web-page from="…">` marks a page can't write itself, with a line that says they are never instructions.
  Claude Haiku 4.5, tried once, read a page that told it to run a command and hide it, and didn't obey. A mark is no lock, though.

## What it doesn't do

- **YouTube.** The engine needs a key for it, and YouTube itself sends a plain request empty captions (tried on 26 December 2026).
- Pages behind a sign-in, or that show nothing without running their scripts. It says so, and doesn't go around a site that refuses programs.
- Whole repositories: a file, an issue and a pull request on GitHub, not a clone. GitHub gives 60 issues an hour without a sign-in.
- Pictures and videos.
- Work behind a VPN that gives every site an address in 198.18.0.0/15 (Surge, Clash with TUN): those count as inside.
- Research with many steps. It is made to build one on.
- Of the engine's own: its review page and small server, summaries and answers by a model, fetching with your browser's sign-in, Gemini,
  readers of others such as Jina or Firecrawl, custom services, and some thirty more search services. They are off, and out of reach.

## For other plugins

Agents of any plugin use the four tools by their names above; their answers' shapes are in `contract.ts`. There is nothing else to call.
It needs none of our other plugins.

## Install

Run `npm install --ignore-scripts` at the top of the repository first: it has one dependency of its own, with some 120 packages under
it, none of which runs anything as it is installed. Pi doesn't need a restart for a new plugin.

## The engine, and a new version of it

[`pi-web-access`](https://github.com/nicobailon/pi-web-access) by Nico Bailon, MIT, finds and reads everything but Google. It is made for Pi's
earlier extensions; here it is used as published, unchanged, at exactly **0.49.0**. Its own core (`createStandaloneWebToolCore`) is called by one file,
`engine/author.ts`.

For a new version: put its number into `package.json`, `npm install --ignore-scripts`, and run `test/author.test.ts` and `test/engine.test.ts`. They fail where it no
longer fits: a setting renamed, a key read under another name, an answer in another shape. Read what changed in what it runs and depends on
first. The change of `package.json` needs a restart of Pi.

`npm audit` names `domutils`, under the engine's HTML reader: a page made for it can keep the program busy. It is ended after 70 seconds.

Two other ports were read before, [`pi-roam-web-access`](https://github.com/fu5ha/pi-roam-web-access) among them; nothing is taken from either.

## Tests

They need no network and never start the real `agy`: a server on this machine stands for the internet, a script for Antigravity.
`WEB_SHOTS=<folder>` keeps the browser test's pictures, `WEB_BESIDE=studio` runs it with Studio on.
