// Where the program for one question begins: Node runs this file, and it alone is plain JavaScript. The author's package
// comes as TypeScript, which Node runs anywhere but under `node_modules`; there its types are taken out here, as it is read.
import { readFileSync } from "node:fs";
import { registerHooks, stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";

registerHooks({
	load(url, context, next) {
		if (!url.startsWith("file:") || !url.endsWith(".ts")) return next(url, context);
		const source = stripTypeScriptTypes(readFileSync(fileURLToPath(url), "utf8"));
		return { format: "module", source, shortCircuit: true };
	},
});
await import("./run.ts");
