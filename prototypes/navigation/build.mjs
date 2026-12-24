// Builds index.html from src.html: puts Pi Roam's own font and icons in, so the page is one file.
// node build.mjs <the @earendil-works folder of a Pi Roam install>
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const from = process.argv[2];
const here = import.meta.dirname;
const source = readFileSync(join(here, "src.html"), "utf8");
const names = [...new Set([...source.matchAll(/\bic\("([a-z-]+)"\)|icon: "([a-z-]+)"/g)].map((m) => m[1] ?? m[2]))];
const symbols = names.map((name) => {
	const file = readFileSync(join(from, "elanor-icons-react/dist", `${name}.js`), "utf8");
	const [, box, path] = file.match(/createIcon\("\w+", "([^"]+)", "([^"]+)"\)/);
	return `<symbol id="i-${name}" viewBox="${box}"><path d="${path}"/></symbol>`;
});
const font = readFileSync(join(from, "elanor-fonts/files/NiphraSans-latin.woff2")).toString("base64");
writeFileSync(
	join(here, "index.html"),
	source.replace("/*FONT*/", () => `data:font/woff2;base64,${font}`).replace("<!--ICONS-->", () => symbols.join("")),
);
console.log(`${names.length} icons`);
