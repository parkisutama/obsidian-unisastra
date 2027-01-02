import json from "@eslint/json";
import tsParser from "@typescript-eslint/parser";
import { defineConfig } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

// 0.6 exports flat configs. Keep the TypeScript file selectors and exceptions
// while leaving general linting to Biome.
const sourceRules = obsidianmd.configs.recommended.flatMap(({ files, ignores, rules }) => {
	const entries = Object.entries(rules ?? {}).filter(([id]) => id.startsWith("obsidianmd/"));
	if (!entries.length) return [];
	return [{ files, ignores: ignores ?? [], rules: Object.fromEntries(entries) }];
});

export default defineConfig([
	{
		ignores: ["node_modules/**", "dist/**"],
	},
	{
		files: ["src/**/*.ts"],
		extends: sourceRules,
		languageOptions: {
			parser: tsParser,
			parserOptions: {
				projectService: true,
				tsconfigRootDir: import.meta.dirname,
			},
		},
		plugins: {
			obsidianmd,
		},
	},
	{
		files: ["manifest.json"],
		language: "json/json",
		plugins: {
			json,
			obsidianmd,
		},
		rules: {
			"obsidianmd/validate-manifest": "error",
		},
	},
	{
		files: ["LICENSE"],
		language: "obsidianmd/plain-text",
		plugins: {
			obsidianmd,
		},
		rules: {
			"obsidianmd/validate-license": "error",
		},
	},
]);
