// What the tests have the model say.
/** Answers as a model writes them, one of each kind. */
export const ANSWERS: readonly string[] = [
	`Use SQLite. You have one writer and one machine, so a server would only add work.

\`\`\`openui-lang
root = Card([options, Ask(["When would I need Postgres?"], false)])
options = Choices(["Setup", "Backup", "Writers"], [lite, pg])
lite = Choice("SQLite", "My pick", ["None", "Copy one file", "One at a time"], "database")
pg = Choice("Postgres", "When you outgrow one machine", ["A server to run", "A scheduled dump", "Many"], "server")
\`\`\``,
	`I can start once you have settled two things.

\`\`\`openui-lang
root = Card([form])
form = Form("export", go, [format, parts])
format = FormControl("File format", OptionCards("File format", "single", [OptionCard("CSV", "CSV", "Opens in a spreadsheet"), OptionCard("PDF", "PDF", "Ready to print")], null, "CSV"))
parts = FormControl("What to include", Chips("What to include", "multiple", [ChipItem("Orders", "Orders"), ChipItem("Refunds", "Refunds"), ChipItem("Customers", "Customers")], null, ["Orders"]))
go = Buttons([Button("Build the export"), Button("You decide", null, "secondary")])
\`\`\``,
	`Search costs the most, and it doubled on Thursday.

\`\`\`openui-lang
root = Card([chart, totals])
chart = BarChart(["Mon", "Tue", "Wed", "Thu", "Fri"], [Series("Search", search), Series("Images", images)], "stacked", null, "USD")
totals = Facts([Fact("Search", "$" + @Round(@Sum(search), 2), "This week"), Fact("Images", "$" + @Round(@Sum(images), 2), "This week")])
search = [3.1, 2.9, 3.4, 7.2, 6.8]
images = [1.2, 1.1, 0.9, 1.4, 1.3]
\`\`\``,
	`The export works on every size I tried. Old exports are still kept, which is for you to decide.

\`\`\`openui-lang
root = Card([facts, next])
facts = Facts([tests, speed, old])
tests = Fact("Tests", 24, "All pass", "success")
speed = Fact("10,000 orders", "1.2 s", "Was 9 s", "info", "timer")
old = Fact("Old exports", "Open", "Kept for now", "warning")
next = Ask(["Delete exports after 30 days", "Keep them all", "Show what changed"])
\`\`\``,
	`Fix the wake-up time first. The rest gets easier once it holds.

\`\`\`openui-lang
root = Card([ideas, Ask(["I wake up at night", "I can't fall asleep"], false)])
ideas = Ideas([a, b, c])
a = Idea("Start here", "Get up at the same time every day, weekends too.", "success", "alarm-clock")
b = Idea("Afternoon", "Have the last coffee eight hours before bed.", "warning", "coffee")
c = Idea("Evening", "Dim the lights for the last half hour.", "info", "moon")
\`\`\``,
	`At five seats it is $75 a month. Move the slider to see where your $300 budget ends.

\`\`\`openui-lang
root = Card([seats, costs, advice])
$seats = [5]
seats = FormControl("Seats at $15 a month", Slider("Seats", "discrete", 1, 30, 1, [5], "Seats", null, $seats))
costs = Facts([Fact("Monthly", "$" + $seats[0] * 15, "Of $300", $seats[0] * 15 > 300 ? "danger" : "success"), Fact("Yearly", "$" + $seats[0] * 180)])
advice = TextContent($seats[0] * 15 > 300 ? "Over budget by $" + ($seats[0] * 15 - 300) + "." : "Within budget.")
\`\`\``,
	`Three steps, about a day of work. Change what you like, and I start when you send it.

\`\`\`openui-lang
root = Card([plan])
plan = Form("plan", go, [steps, change])
steps = FormControl("Steps", CheckBoxGroup("Steps", [CheckBoxItem("Store bookmarks in SQLite", "On this machine, no account", "SQLite", true), CheckBoxItem("Add full-text search", "Over titles and pages", "Search", true), CheckBoxItem("Import from Chrome", "Folders become tags", "Import", true)]))
change = FormControl("Do differently", TextArea("Do differently", "Anything you want changed", 2))
go = Buttons([Button("Start on this"), Button("Explain the steps first", null, "secondary")])
\`\`\``,
];
