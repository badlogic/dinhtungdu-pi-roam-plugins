// The tasting wheel: nine families inside, their flavours around them, after the SCA's flavour wheel made small enough to
// press. Picked flavours stand out; the bag's own notes are outlined dashed, so where he and the roaster agree is plain.
import styles from "./coffee.module.css";

/** Each family with its colour, one of Elanor's chart colours, and its flavours. */
export const WHEEL: readonly { family: string; color: string; flavors: readonly string[] }[] = [
	{
		family: "Fruity",
		color: "var(--semantic-color-background-fill-data-viz-300)",
		flavors: ["Berry", "Dried fruit", "Citrus", "Stone fruit", "Tropical"],
	},
	{
		family: "Floral",
		color: "var(--semantic-color-background-fill-data-viz-700)",
		flavors: ["Jasmine", "Rose", "Black tea"],
	},
	{
		family: "Sweet",
		color: "var(--semantic-color-background-fill-data-viz-200)",
		flavors: ["Brown sugar", "Caramel", "Honey", "Vanilla"],
	},
	{
		family: "Cocoa",
		color: "var(--semantic-color-background-fill-data-viz-900)",
		flavors: ["Nutty", "Cocoa", "Dark chocolate"],
	},
	{
		family: "Spices",
		color: "var(--semantic-color-background-fill-data-viz-800)",
		flavors: ["Cinnamon", "Clove", "Pepper"],
	},
	{
		family: "Roasted",
		color: "var(--semantic-color-background-fill-data-viz-1000)",
		flavors: ["Cereal", "Tobacco", "Burnt"],
	},
	{
		family: "Sour",
		color: "var(--semantic-color-background-fill-data-viz-600)",
		flavors: ["Sour", "Winey", "Fermented"],
	},
	{
		family: "Green",
		color: "var(--semantic-color-background-fill-data-viz-500)",
		flavors: ["Herbal", "Vegetal", "Raw"],
	},
	{
		family: "Other",
		color: "var(--semantic-color-background-fill-data-viz-100)",
		flavors: ["Papery", "Rubbery", "Musty"],
	},
];

/** Bag words that mean a flavour of the wheel. */
const ALIASES: Record<string, readonly string[]> = {
	Berry: ["berry", "berries", "blueberry", "strawberry", "raspberry", "blackberry", "cherry"],
	"Dried fruit": ["dried", "raisin", "prune", "date", "fig"],
	Citrus: ["citrus", "lemon", "lime", "orange", "grapefruit", "bergamot"],
	"Stone fruit": ["peach", "apricot", "plum", "nectarine", "stone fruit"],
	Tropical: ["tropical", "mango", "pineapple", "passion", "papaya", "lychee"],
	Jasmine: ["jasmine", "floral"],
	Rose: ["rose", "hibiscus"],
	"Black tea": ["tea"],
	"Brown sugar": ["brown sugar", "molasses", "panela", "muscovado"],
	Caramel: ["caramel", "toffee", "butterscotch"],
	Honey: ["honey"],
	Vanilla: ["vanilla"],
	Nutty: ["nut", "almond", "hazelnut", "peanut", "walnut", "pecan"],
	Cocoa: ["cocoa", "cacao", "milk chocolate"],
	"Dark chocolate": ["dark chocolate", "chocolate"],
	Cinnamon: ["cinnamon"],
	Clove: ["clove", "nutmeg"],
	Pepper: ["pepper"],
	Cereal: ["cereal", "malt", "grain", "biscuit", "bread"],
	Tobacco: ["tobacco", "cedar"],
	Winey: ["wine", "winey", "grape"],
	Fermented: ["fermented", "boozy", "rum", "whisky"],
	Herbal: ["herbal", "mint", "basil"],
};

/** The wheel's flavours the bag's notes name. */
export function bagFlavors(notes: string): Set<string> {
	// "Dried berries" is a dried fruit, not a berry.
	const text = notes.toLowerCase().replace(/dried\s+\w*berr(y|ies)/g, "dried fruit");
	const found = new Set<string>();
	for (const { flavors } of WHEEL)
		for (const flavor of flavors)
			if ([flavor.toLowerCase(), ...(ALIASES[flavor] ?? [])].some((word) => text.includes(word))) found.add(flavor);
	// "Dark chocolate" takes a plain "chocolate"; cocoa only when it says so.
	if (found.has("Dark chocolate") && !/cocoa|cacao|milk chocolate/.test(text)) found.delete("Cocoa");
	return found;
}

export const flavorsOf = (text: string) =>
	text
		.split(",")
		.map((word) => word.trim())
		.filter(Boolean);

const TAU = Math.PI * 2;
const polar = (r: number, a: number) => [r * Math.cos(a), r * Math.sin(a)] as const;
/** A ring's slice from angle `a` to `b`, between radii `r1` and `r2`. */
function slice(r1: number, r2: number, a: number, b: number): string {
	const [x1, y1] = polar(r2, a);
	const [x2, y2] = polar(r2, b);
	const [x3, y3] = polar(r1, b);
	const [x4, y4] = polar(r1, a);
	const large = b - a > Math.PI ? 1 : 0;
	const f = (n: number) => n.toFixed(1);
	return `M${f(x1)} ${f(y1)}A${r2} ${r2} 0 ${large} 1 ${f(x2)} ${f(y2)}L${f(x3)} ${f(y3)}A${r1} ${r1} 0 ${large} 0 ${f(x4)} ${f(y4)}Z`;
}

export function Wheel({
	picked,
	bag,
	onToggle,
}: {
	readonly picked: readonly string[];
	readonly bag: ReadonlySet<string>;
	readonly onToggle: (flavor: string) => void;
}) {
	const count = WHEEL.reduce((total, { flavors }) => total + flavors.length, 0);
	const step = TAU / count;
	let at = -Math.PI / 2;
	const parts = WHEEL.map(({ family, color, flavors }) => {
		const start = at;
		at += flavors.length * step;
		return { family, color, flavors, start };
	});
	return (
		// biome-ignore lint/a11y/useSemanticElements: a drawing whose slices are its buttons
		<svg aria-label="Tasting wheel" className={styles.wheel} role="group" viewBox="-130 -130 260 260">
			{parts.map(({ family, color, flavors, start }) => {
				const mid = start + (flavors.length * step) / 2;
				const [lx, ly] = polar(52, mid);
				return (
					<g key={family}>
						<path d={slice(32, 70, start, start + flavors.length * step)} style={{ fill: color }} />
						<text className={styles.wheelFamily} dominantBaseline="middle" textAnchor="middle" x={lx} y={ly}>
							{family}
						</text>
						{flavors.map((flavor, index) => {
							const a = start + index * step;
							const on = picked.includes(flavor);
							const theirs = bag.has(flavor);
							const middle = a + step / 2;
							const degrees = (middle * 180) / Math.PI;
							const left = Math.cos(middle) < 0;
							const [tx, ty] = polar(on ? 99 : 96, middle);
							return (
								// biome-ignore lint/a11y/useSemanticElements: a slice of a drawing has no element of its own
								<g
									aria-label={flavor}
									aria-pressed={on}
									className={styles.wheelFlavor}
									key={flavor}
									onClick={() => onToggle(flavor)}
									onKeyDown={(event) => {
										if (event.key === "Enter" || event.key === " ") {
											event.preventDefault();
											onToggle(flavor);
										}
									}}
									role="button"
									tabIndex={0}
								>
									<path
										d={slice(72, on ? 128 : 122, a, a + step)}
										data-bag={theirs || undefined}
										data-on={on || undefined}
										style={on ? { fill: color } : undefined}
									/>
									<text
										className={styles.wheelWord}
										data-on={on || undefined}
										dominantBaseline="middle"
										textAnchor="middle"
										transform={`rotate(${left ? degrees + 180 : degrees} ${tx.toFixed(1)} ${ty.toFixed(1)})`}
										x={tx}
										y={ty}
									>
										{flavor}
									</text>
								</g>
							);
						})}
					</g>
				);
			})}
			<circle className={styles.wheelHub} r={30} />
			<text className={styles.wheelCount} textAnchor="middle" x={0} y={4}>
				{picked.length === 0 ? "Tap" : String(picked.length)}
			</text>
		</svg>
	);
}
