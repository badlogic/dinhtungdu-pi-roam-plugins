# Coffee

Home coffee: beans with their photos, espresso and pour-over recipes, every brew logged, and what to change next.

For Tung's hobby at home, not Corner Café. Open **Coffee** in the apps.

- **Beans** is a gallery of the bags. **Photo of the bag** takes a picture (the camera on a phone); the bean is saved at once
  and the bag is read for its name, roaster, origin, process, roast date and tasting notes, which fill in a few seconds later.
  Correct them under the bean's **Details**. A bean shows its day off roast, by his note on resting: up to 5 days resting,
  6 to 14 best, 15 to 30 good, past 30 past its best. **Finished** takes it off the shelf.
- **Log brew** starts from the last brew of that bean and method, so most shots need only the time, taste and stars. A
  recipe fills the numbers instead.
- After a brew, **Next brew** says one change and why (`advice.ts`): sour or thin extracts more (finer, longer, hotter), bitter
  or harsh less, both at once is channeling. Grind written as a number gets the next number ("3.3" to "3.1").
- A bean's page has its history, and a line of its ratings once three are rated.
- **Recipes** keeps espresso profiles and pour-over pours. **Save as recipe** on a good brew makes one.

## Where the data is

In Pi's data, never in this repository: the records in the plugin's store, photos in `<Pi's data folder>/tung.coffee/`. One
collection for the Pi, as it is one person's.

A bag is read by Claude Code on this Mac (`claude -p` with Sonnet and the Read tool only, in the photos' folder), on his
Claude sign-in.

## Agents

Every session's agents get `tung__coffee__tools` (behind code mode): `read`, `save_bean`, `save_recipe`, `log_brew`, which answers the
same next change the app shows. A place's Settings can switch each off under Agent tools, **Coffee**.

## For other plugins

Nothing.
