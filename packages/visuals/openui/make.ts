// Makes what the plugin ships of OpenUI (`npm run openui`): the page's `library.js` and `library.css`, all of its chat
// library in one file each, and `prompt.ts`, what the agent is told about it. Shipped made, so installing the plugin
// installs none of OpenUI's packages; React stays the page's own.
import { readFileSync, writeFileSync } from "node:fs";
import { defaultDarkTheme, defaultLightTheme } from "@openuidev/react-ui";
import { build, type Plugin } from "esbuild";
import { guide } from "../guide.ts";
import { THEME } from "../theme.ts";
import { chatLibrary } from "./chat.ts";

const here = (name: string) => new URL(name, import.meta.url);

/** Pi's own parts are the page's, as its React is. */
const pageParts: Plugin = {
	name: "page-parts",
	setup: ({ onResolve }) => onResolve({ filter: /^@earendil-works\// }, ({ path }) => ({ path, external: true })),
};

/** The page's React for the packages that `require` it, which a module can't. */
const pageReact: Plugin = {
	name: "page-react",
	setup({ onResolve, onLoad }) {
		const react = /^react(-dom)?(\/.*)?$/;
		onResolve({ filter: react }, ({ path, kind }) =>
			kind === "require-call" ? { path, namespace: "page-react" } : { path, external: true },
		);
		onLoad({ filter: /.*/, namespace: "page-react" }, ({ path }) => {
			const from = JSON.stringify(path);
			// The JSX runtime has no default.
			const whole = path.includes("jsx") ? "" : ` export { default } from ${from};`;
			return { contents: `export * from ${from};${whole}` };
		});
	},
};

const { metafile } = await build({
	entryPoints: { library: here("library.ts").pathname },
	outdir: here(".").pathname,
	bundle: true,
	metafile: true,
	minify: true,
	format: "esm",
	target: "es2023",
	charset: "utf8",
	legalComments: "none",
	define: { "process.env.NODE_ENV": '"production"', "import.meta.env": '{"MODE":"production"}' },
	plugins: [pageParts, pageReact],
	banner: { js: "/* OpenUI (MIT, Thesys Inc.) and what it uses, bundled by make.ts: see ../THIRD_PARTY.md. */" },
});

// Whose code that is.
const packages = new Map<string, string>();
for (const input of Object.keys(metafile.inputs)) {
	const folder = /^.*node_modules\/(?:@[^/]+\/)?[^/]+/.exec(input)?.[0];
	if (folder === undefined || packages.has(folder)) continue;
	const { name, version, license = "see its repository" } = JSON.parse(readFileSync(`${folder}/package.json`, "utf8"));
	packages.set(folder, `| ${name} | ${version} | ${typeof license === "string" ? license : license.type} |`);
}
writeFileSync(
	here("../THIRD_PARTY.md"),
	`# Third-party code\n\n\`openui/library.js\` and \`openui/library.css\` hold [OpenUI](https://github.com/thesysdev/openui) (MIT, Copyright\nThesys Inc.) and what it uses, bundled by \`openui/make.ts\`. \`openui/prompt.ts\` is made from OpenUI's own text.\n\n| Package | Version | License |\n| --- | --- | --- |\n${[...new Set(packages.values())].sort().join("\n")}\n`,
);

// The theme as a style sheet: the page's rules let no script add styles, which is how OpenUI brings its own.
const kebab = (key: string) =>
	key.replace(/([a-z])([0-9])/g, "$1-$2").replace(/[A-Z]/g, (one) => `-${one.toLowerCase()}`);
const known = new Set(readFileSync(here("library.css"), "utf8").match(/--openui-[a-z0-9-]+/g));
const tokens: string[] = [];
for (const [key, value] of Object.entries({ ...defaultLightTheme, ...THEME })) {
	const night = { ...defaultDarkTheme, ...THEME }[key as keyof typeof THEME];
	if (typeof value !== "string" || typeof night !== "string") continue;
	const name = `--openui-${kebab(key)}`;
	if (!known.has(name)) console.warn(`${name}: not in the style sheet`);
	const own = (text: string) =>
		text
			.replace(/"Inter", sans-serif/g, THEME.fontBody as string)
			.replace(/"SFMono-Regular", Menlo, monospace/g, THEME.fontCode as string);
	if (value === night) tokens.push(`${name}:${own(value)}`);
	else if (/^(oklch|rgb|#)[^,]*$/.test(value)) tokens.push(`${name}:light-dark(${value},${night})`);
	else console.warn(`${name}: light only`);
}
writeFileSync(here("library.css"), `:root:root{${tokens.join(";")}}\n`, { flag: "a" });

// The signatures alone, each type that is long and said often under a name of its own.
const { components } = chatLibrary.toSpec();
const parts = Object.values(components)
	.map(({ signature }) =>
		signature
			.replace(/\((?:\w+ \| )*TextContent \| MarkDownRenderer[^)]*\)/g, "Part")
			.replace(/\{required\?: boolean[^}]*\}/g, "Rules")
			.replace(/\$binding<[^<>]*(?:<[^<>]*>)?[^<>]*>/g, "$x")
			.replace(/ActionExpression/g, "Action"),
	)
	.join("\n");
writeFileSync(
	here("prompt.ts"),
	`// Made by make.ts: never edited by hand.\nexport const PROMPT = ${JSON.stringify(guide(parts))};\n`,
);
