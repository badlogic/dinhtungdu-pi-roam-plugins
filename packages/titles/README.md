# Titles

Pi Roam names a new session with the first 100 characters of its first message. This plugin replaces that with a short
title, such as "Safari export bug".

- **After the first answer** a cheap model writes the title from your message and the agent's answer, so words that were
  misheard in dictation come out right.
- **After the second answer** it checks the title once, and changes it only if it turned out wrong or too vague. Then it
  leaves the session alone.
- **A name you or the agent chose stays**, also one given between the two answers or while the model is writing.
- A session from before the plugin gets its title after its next answer, if it is still named by its first message.

## How it works

The model is the cheapest one with a price from the provider the session itself uses (Claude Haiku for a session on
Claude Opus), so the conversation goes to no other company. It reads the first message and the latest turns, up to about
10,000 characters: no tool calls, no files. When nothing is cheaper, or the provider has a configuration of its own, the
session's own model writes the title.

- That is at most two small requests per session. Their cost is counted in the session's figures.
- The session is renamed as its own agents, so they need Rename there (Editor, which they have by default).
- A failed request changes nothing, and is in the server log. The next answer tries again.
- A session whose first message has no words (only a picture) keeps its name.

To stop it, turn the plugin off on the Plugins page.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`TITLES_SHOTS=<folder>` keeps the browser test's screenshots.
