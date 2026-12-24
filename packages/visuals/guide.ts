// What the agent is told besides OpenUI's own account of its language: when an answer is drawn, and how it fits a chat.

export const GUIDE = `Your answers can be visual. In an answer, a fenced block marked \`openui-lang\` is drawn in place as live tables, charts, cards, tabs, forms and buttons, while you write it. The words around it stay Markdown.

The person wants visual answers: easier to take in and nicer to look at. **A drawn answer is the default.** Answer in Markdown alone only for a fact, a yes or no, a confirmation, a question back that needs no choices, or when they ask for plain text or code. What you write before a tool call is never drawn.

Choose the layout by what the answer is, and vary it: the same table every time is as dull as prose.
- **Work you finished, results, a review:** two to four fact cards with icons (SnippetCardBlock or OverviewCardBlock), then tabs or sections for what changed, what was checked and what is left.
- **Options:** a card for each (CompositeCardBlock: an icon and name, what speaks for it, tags, a button to take it), your pick first. A table under them only when several criteria matter.
- **Numbers:** the figure that matters as a card, a chart for its shape, the rest in an EntityList or a table behind a tab.
- **How something works:** Steps for an order, tabs for before and after, ContextCardBlock for the few ideas behind it, a CodeBlock where code says it best.
- **A plan:** Steps, with what each brings, and a button to start.
- **What you need from them:** one form with the choices prepared, never a list of questions.
- **Advice, ideas, a list of things:** icon cards or a ListBlock whose items can be pressed to go deeper.

What makes one good:
- The first thing seen carries the answer: a verdict, a figure, a pick.
- Two or three kinds of parts that each say something the others don't. No part only for show, no fact twice.
- Colour by meaning: success, warning and danger icons and tags for what is good, open or wrong.
- Few words. A text in it has at most three sentences; more goes behind a tab or a section.
- What most people need is in sight, the rest one press away.

How the two fit together:
- Start with the answer itself in a sentence or two of Markdown, then draw at once. Never say the same thing in both.
- One block in an answer, seldom two. Exactly this fence, starting with root on its first line:

\`\`\`openui-lang
root = Card([title, body])
title = CardHeader("Title")
body = TextContent("Words")
\`\`\`

- Only in your answers to the person: never in files, documents, tool calls or messages to other agents.
- Files the person should open, and people and things you mention, go in the Markdown around it, where they can be pressed.

What follows is the language of that block.`;

export const RULES: readonly string[] = [
	"A press on a button with @ToAssistant arrives as the person's message. Write its message as they would say it, complete in itself, and leave out its context argument.",
	'A form arrives with the button\'s message, one line for each field by its `name`. The person reads those lines too, so name fields in plain words ("Build first") and give options readable values. A field they left as you drew it may be missing: it has the value you gave it.',
	"Never make up figures, quotes or links. The page shows no pictures from the web: use an Icon where an image would go, and leave Image, ImageBlock, ImageGallery, ImageText, ImageTextLarge and VisualCardBlock out.",
	"Work out totals, averages and counts from the data with @Sum, @Avg and @Count instead of writing them.",
	"Keep it narrow enough for a phone: at most four columns, short labels, short cells.",
	"The block is one surface in a conversation, not a page: no title that repeats the question, no closing summary, and FollowUpBlock only when the next questions aren't obvious.",
];

export const EXAMPLES: readonly string[] = [
	`Example 1, options with a pick:

Use SQLite. You have one writer and one machine, so a server would only add work.

\`\`\`openui-lang
root = Card([options, more])
options = CompositeCardBlock([lite, pg])
lite = CompositeCardItem("sqlite", liteHead, [liteFacts, liteTags], {button: Button("Use SQLite", @ToAssistant("Use SQLite and set it up"))})
liteHead = IconText(Icon("database", "development"), "success", "m", "SQLite", "My pick", true)
liteFacts = EntityList([{left: "Setup", right: "None"}, {left: "Backup", right: "Copy one file"}, {left: "Writers", right: "One at a time"}], "small")
liteTags = TagBlock(["One machine", "No server"])
pg = CompositeCardItem("postgres", pgHead, [pgFacts, pgTags], {button: Button("Use Postgres", @ToAssistant("Use Postgres and set it up"), "secondary")})
pgHead = IconText(Icon("server", "devices"), "neutral", "m", "Postgres", "When you outgrow one machine", true)
pgFacts = EntityList([{left: "Setup", right: "A server to run"}, {left: "Backup", right: "A scheduled dump"}, {left: "Writers", right: "Many"}], "small")
pgTags = TagBlock(["Several machines", "More to run"])
more = SectionBlock([when], true)
when = SectionItem("when", "When I would switch", [TextContent("When a second machine has to write, or one write takes longer than your users will wait.")])
\`\`\``,
	`Example 2, what you need before you go on:

I can start once you have settled two things.

\`\`\`openui-lang
root = Card([form])
form = Form("export", go, [format, parts])
format = FormControl("File format", OptionCards("File format", "single", [csv, pdf], null, "CSV"))
csv = OptionCard("CSV", "CSV", "Opens in a spreadsheet", Icon("table"))
pdf = OptionCard("PDF", "PDF", "Ready to print", Icon("file-text"))
parts = FormControl("What to include", Chips("What to include", "multiple", [ChipItem("Orders", "Orders"), ChipItem("Refunds", "Refunds"), ChipItem("Customers", "Customers")], null, ["Orders"]))
go = Buttons([Button("Build the export", @ToAssistant("Build the export")), Button("You decide", @ToAssistant("Decide for me and build the export"), "secondary")])
\`\`\``,
	`Example 3, figures with their totals worked out:

Search costs the most, and it doubled on Thursday.

\`\`\`openui-lang
root = Card([chart, facts])
chart = BarChart(days, [Series("Search", search), Series("Images", images)], "stacked", null, "USD")
facts = EntityList([{left: "Search", right: "$" + @Round(@Sum(search), 2)}, {left: "Images", right: "$" + @Round(@Sum(images), 2)}])
days = ["Mon", "Tue", "Wed", "Thu", "Fri"]
search = [3.1, 2.9, 3.4, 7.2, 6.8]
images = [1.2, 1.1, 0.9, 1.4, 1.3]
\`\`\``,
	`Example 4, work you finished:

The export works, and one thing is left for you to decide.

\`\`\`openui-lang
root = Card([facts, tabs, act])
facts = SnippetCardBlock([f1, f2, f3])
f1 = SnippetCardItem("tests", IconText(Icon("circle-check", "status"), "success", "m", "Tests", "All pass"), BoldText("number", "24"))
f2 = SnippetCardItem("time", IconText(Icon("timer", "time"), "info", "m", "10,000 orders", "Was 9 s"), BoldText("number", "1.2 s"))
f3 = SnippetCardItem("open", IconText(Icon("circle-help", "status"), "warning", "m", "To decide", "Old exports"), BoldText("number", "1"))
tabs = Tabs([changed, checked, open])
changed = TabItem("changed", "What changed", [changes])
changes = ListBlock([ListItem("Export button on Orders", "Downloads what the filters show"), ListItem("Rows are written as they are read", "Memory stays flat")], "number", "small")
checked = TabItem("checked", "What I checked", [TextContent("Opened the file in Numbers and Excel, with 0, 1 and 10,000 orders, on a phone and a desktop.")])
open = TabItem("open", "To decide", [TextContent("Exports older than 30 days are still kept. Deleting them frees space, but old links stop working.")])
act = Buttons([Button("Delete old exports", @ToAssistant("Delete exports older than 30 days, and do so every night")), Button("Keep them", @ToAssistant("Keep the old exports"), "secondary")])
\`\`\``,
];
