import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

process.env.TMPDIR ??= "/tmp";
process.env.TEMP ??= process.env.TMPDIR;
process.env.TMP ??= process.env.TMPDIR;

export default defineConfig({
	cacheDir: "node_modules/.cache/vitest",
	resolve: {
		alias: [
			{ find: "@", replacement: fileURLToPath(new URL("./src", import.meta.url)) },
			{
				find: /^obsidian$/,
				replacement: fileURLToPath(new URL("./tests/fixtures/obsidian.ts", import.meta.url)),
			},
		],
	},
	test: {
		environment: "node",
		include: ["tests/**/*.test.ts"],
		// Fail instead of passing silently when a filter or glob matches nothing.
		passWithNoTests: false,
		coverage: {
			provider: "v8",
			include: ["src/**/*.ts", "scripts/**/*.{ts,mjs}"],
			reporter: ["text-summary", "lcov"],
			// Floor from the 2027-01-02 V8 run. Raise as coverage grows.
			thresholds: { statements: 63, branches: 66, functions: 58, lines: 62 },
		},
	},
});
