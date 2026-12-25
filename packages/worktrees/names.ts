// What a worktree is called: two plain words, easy to tell apart in a list and to say aloud.

const FIRST =
	"amber brave bright calm clever coral crisp eager fresh gentle golden happy jolly kind lively lucky mellow mint quick quiet rapid rosy silver snowy solar sunny swift tidy velvet warm".split(
		" ",
	);
const SECOND =
	"badger beaver birch brook cedar comet crane dove falcon fern finch fox harbor hazel heron lark lemur lotus lynx maple meadow otter panda pebble pine puffin raven reef river robin sparrow tiger tulip willow".split(
		" ",
	);

const one = (of: readonly string[]) => of[Math.floor(Math.random() * of.length)] as string;

/** A name that isn't `taken`. */
export function newName(taken: ReadonlySet<string>): string {
	for (let tries = 0; tries < 50; tries++) {
		const name = `${one(FIRST)}-${one(SECOND)}`;
		if (!taken.has(name)) return name;
	}
	return `${one(FIRST)}-${one(SECOND)}-${crypto.randomUUID().slice(0, 4)}`;
}
