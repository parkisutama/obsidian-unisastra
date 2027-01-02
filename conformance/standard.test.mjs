// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Parkis Utama

// Conformance to the Obsidian Plugin Engineering Standard. This file is identical in every
// plugin repository; the master copy lives in the workspace repository under
// templates/conformance/. Change it there first, then copy it.
//
//   pnpm run conformance

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const read = (file) => readFileSync(path.join(root, file), "utf8");
const readJson = (file) => JSON.parse(read(file));
const exists = (file) => existsSync(path.join(root, file));
const tracked = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" })
	.split("\n")
	.filter(Boolean);

const pkg = readJson("package.json");
const manifest = readJson("manifest.json");
const versions = readJson("versions.json");
const devDependencies = pkg.devDependencies ?? {};
const allDependencies = { ...pkg.dependencies, ...devDependencies };

const REQUIRED_SCRIPTS = [
	"dev",
	"build",
	"deploy",
	"typecheck",
	"lint",
	"lint:obsidian",
	"lint:md",
	"fix",
	"test",
	"test:coverage",
	"verify:artifacts",
	"check",
	"verify",
	"conformance",
	"version:sync",
];
const RETIRED_SCRIPTS = [
	"check:ci",
	"lint:fix",
	"version",
	"ci",
	"release",
	"validate:release-tag",
	"typecheck:fast",
	"typecheck:ci",
];
const REQUIRED_FILES = [
	"pnpm-lock.yaml",
	"eslint.config.mjs",
	"README.md",
	"CONTRIBUTING.md",
	"SECURITY.md",
	"CHANGELOG.md",
	"LICENSE",
	"THIRD_PARTY_NOTICES.md",
	"AGENTS.md",
	"CLAUDE.md",
	".node-version",
	".editorconfig",
	".gitattributes",
	".env.example",
	".github/dependabot.yml",
	".github/workflows/audit.yml",
	".github/workflows/ci.yml",
	".github/workflows/release.yml",
	"docs/releases/TEMPLATE.md",
	"LICENSES/GPL-3.0-only.txt",
	"REUSE.toml",
	"commitlint.config.mjs",
	".husky/pre-commit",
	".husky/commit-msg",
	"release-please-config.json",
	".release-please-manifest.json",
	"scripts/versions-map.mjs",
];
const policy = JSON.parse(readFileSync(new URL("./toolchain.json", import.meta.url), "utf8"));
const FORBIDDEN_DEPENDENCIES = [
	"ultracite",
	"electron",
	"jiti",
	"vite",
	"dotenv",
	"tsx",
	"builtin-modules",
	"@types/codemirror",
];
const SOURCE_DIRS = ["src/", "scripts/", "tests/", "conformance/"];
const SOURCE_EXTENSIONS = /\.(ts|mts|cts|js|mjs|cjs|css|scss)$/;
const SPDX_HEADER_LINES = 5;

function workflows() {
	const dir = path.join(root, ".github/workflows");
	if (!existsSync(dir)) return [];
	return readdirSync(dir)
		.filter((name) => /\.ya?ml$/.test(name))
		.map((name) => ({ name, text: read(`.github/workflows/${name}`) }));
}

/** Lines that belong to `run:` steps, including the bodies of block scalars. */
function runLines(text) {
	const lines = text.split(/\r?\n/);
	const found = [];
	for (let i = 0; i < lines.length; i += 1) {
		const match = /^(\s*)(?:- )?run:\s*(.*)$/.exec(lines[i]);
		if (!match) continue;
		const value = match[2];
		if (!/^[|>][+-]?\s*$/.test(value)) {
			found.push(value);
			continue;
		}
		const keyIndent = lines[i].search(/\S/);
		for (i += 1; i < lines.length; i += 1) {
			if (lines[i].trim() !== "" && lines[i].search(/\S/) <= keyIndent) {
				i -= 1;
				break;
			}
			found.push(lines[i]);
		}
	}
	return found;
}

test("package.json has every standard script", () => {
	const missing = REQUIRED_SCRIPTS.filter((name) => !(name in (pkg.scripts ?? {})));
	assert.deepEqual(missing, []);
});

test("package.json has no retired script", () => {
	const present = RETIRED_SCRIPTS.filter((name) => name in (pkg.scripts ?? {}));
	assert.deepEqual(present, []);
});

test("aggregate gates invoke the required scripts in order", () => {
	const common = ["typecheck", "lint", "lint:obsidian", "lint:md"];
	for (const [gate, required] of Object.entries({
		check: [...common, "test"],
		verify: [...common, "test:coverage", "build", "verify:artifacts", "conformance"],
	})) {
		const steps = pkg.scripts[gate].split("&&").map((step) => step.trim());
		assert.deepEqual(
			steps.filter((step) => required.some((id) => step === `pnpm run ${id}`)),
			required.map((id) => `pnpm run ${id}`),
			gate,
		);
	}
	assert.match(pkg.scripts.deploy, /^pnpm run build && /);
	assert.equal(pkg.scripts.conformance, "node --test conformance/standard.test.mjs");
	assert.equal(pkg.scripts["lint:obsidian"], "eslint src manifest.json LICENSE");
});

test("effective ESLint config protects TypeScript, manifest and license", async () => {
	const { ESLint } = createRequire(path.join(root, "package.json"))("eslint");
	const eslint = new ESLint({ cwd: root });
	for (const [file, rule] of [
		["src/main.ts", "no-unsupported-api"],
		["src/main.ts", "no-static-styles-assignment"],
		["manifest.json", "validate-manifest"],
		["LICENSE", "validate-license"],
	]) {
		const config = await eslint.calculateConfigForFile(file);
		assert.equal(config?.rules?.[`obsidianmd/${rule}`]?.[0], 2, `${file}: ${rule}`);
	}
});

test("Obsidian lint catches unsafe unload and warns on hotkeys and trash handling", async () => {
	const { ESLint } = createRequire(path.join(root, "package.json"))("eslint");
	const eslint = new ESLint({ cwd: root });
	const [result] = await eslint.lintText(
		`import { Plugin } from "obsidian";
		export default class Probe extends Plugin {
			onunload() {
				this.app.workspace.detachLeavesOfType("demo");
			}
			onload() {
				this.addCommand({
					id: "demo",
					name: "Demo",
					hotkeys: [{ modifiers: ["Mod"], key: "q" }],
					callback: () => this.app.vault.trash(this.app.vault.getRoot(), true),
				});
			}
		}`,
		{ filePath: "src/main.ts" },
	);
	assert.equal(result.fatalErrorCount, 0, JSON.stringify(result.messages));
	const rules = new Map(result.messages.map(({ ruleId, severity }) => [ruleId, severity]));
	assert.equal(rules.get("obsidianmd/detach-leaves"), 2, "detach-leaves must fail lint");
	assert.ok(rules.has("obsidianmd/commands/no-default-hotkeys"), "default hotkey undetected");
	assert.ok(rules.has("obsidianmd/prefer-file-manager-trash-file"), "Vault.trash undetected");
});

test("toolchain identity matches the standard", () => {
	assert.equal(pkg.packageManager, policy.packageManager);
	assert.equal(pkg.engines?.node, `>=${policy.node}`);
	assert.equal(read(".node-version").trim(), policy.node);
	assert.equal(pkg.private, true);
	assert.equal(pkg.license, "GPL-3.0-only");
});

test("pinned tools use the exact standard version", () => {
	for (const [name, version] of Object.entries(policy.devDependencies)) {
		assert.equal(devDependencies[name], version, name);
	}
	for (const [name, version] of Object.entries(policy.optionalDevDependencies)) {
		if (name in devDependencies) assert.equal(devDependencies[name], version, name);
	}
});

test("Biome inherits the shared checks", () => {
	assert.match(read("biome.jsonc"), /"extends"\s*:\s*\[\s*"\.\/conformance\/biome-base\.jsonc"/);
});

test("no forbidden dependency is declared", () => {
	const present = FORBIDDEN_DEPENDENCIES.filter((name) => name in allDependencies);
	assert.deepEqual(present, []);
});

test("plugin versions agree across package.json, manifest.json, and versions.json", async () => {
	assert.equal(manifest.version, pkg.version);
	assert.equal(manifest.minAppVersion, devDependencies.obsidian);
	// versions.json needs an entry only for a version that changed the minimum app version; a
	// version without one inherits the nearest earlier entry (scripts/versions-map.mjs).
	const { versionsMapProblem } = await import(
		pathToFileURL(path.join(root, "scripts/versions-map.mjs")).href
	);
	assert.equal(versionsMapProblem(versions, manifest), null);
});

test("the release configuration tags the plugin version without a prefix", () => {
	const config = readJson("release-please-config.json");
	const releaseManifest = readJson(".release-please-manifest.json");
	assert.equal(config["include-v-in-tag"], false);
	assert.equal(config["include-component-in-tag"], false);
	if (releaseManifest["."] === "0.0.0") {
		// The Node strategy treats 0.0.0 as no release and otherwise starts at 1.0.0.
		assert.equal(config.packages["."]["initial-version"], "0.0.1");
	}
	assert.equal(config.packages["."]["package-name"], pkg.name);
	assert.deepEqual(config.packages["."]["extra-files"], [
		{ type: "json", path: "manifest.json", jsonpath: "$.version" },
	]);
	assert.ok("." in releaseManifest, ".release-please-manifest.json lacks the root package");
});

test("commit hooks run the check gate and commitlint", () => {
	assert.equal(pkg.scripts?.prepare, "husky");
	assert.match(read(".husky/pre-commit"), /pnpm run check\b/);
	assert.match(read(".husky/commit-msg"), /commitlint --edit/);
});

test("required repository files exist", () => {
	const missing = REQUIRED_FILES.filter((file) => !exists(file));
	assert.deepEqual(missing, []);
});

test("only the pnpm lockfile is tracked", () => {
	assert.deepEqual(
		tracked.filter((file) =>
			[
				"package-lock.json",
				"npm-shrinkwrap.json",
				"yarn.lock",
				"bun.lock",
				"bun.lockb",
				"pnpm-lock.yaml",
			].includes(file),
		),
		["pnpm-lock.yaml"],
	);
});

test("no build artifact is tracked by git", () => {
	const artifacts = tracked.filter(
		(file) => file === "main.js" || file === "styles.css" || file.startsWith("dist/"),
	);
	assert.deepEqual(artifacts, []);
});

test(".gitignore covers build output and local environment", () => {
	const ignored = read(".gitignore")
		.split(/\r?\n/)
		.map((line) => line.trim());
	for (const entry of ["dist", "coverage", ".env", "node_modules"]) {
		assert.ok(
			ignored.some((line) => line === entry || line === `${entry}/`),
			`.gitignore lacks ${entry}`,
		);
	}
});

test(".editorconfig and .gitattributes set tabs and LF", () => {
	assert.match(read(".editorconfig"), /indent_style\s*=\s*tab/);
	assert.match(read(".gitattributes"), /^\* text=auto eol=lf$/m);
});

test("every workflow defaults to read-only permissions", () => {
	const wrong = workflows()
		.filter(({ text }) => !/^permissions:\r?\n {2}contents: read\r?\n(?! {2}\S)/m.test(text))
		.map(({ name }) => name);
	assert.deepEqual(wrong, []);
});

test("every workflow action is pinned to a commit SHA", () => {
	const unpinned = [];
	for (const { name, text } of workflows()) {
		for (const match of text.matchAll(/^\s*(?:- )?uses:\s*(\S+)/gm)) {
			const ref = match[1];
			if (ref.startsWith("./")) continue;
			if (!/@[0-9a-f]{40}$/.test(ref)) unpinned.push(`${name}: ${ref}`);
		}
	}
	assert.deepEqual(unpinned, []);
});

test("no workflow interpolates a github context into a shell script", () => {
	const injected = [];
	for (const { name, text } of workflows()) {
		for (const line of runLines(text)) {
			if (/\$\{\{\s*github\./.test(line)) injected.push(`${name}: ${line.trim()}`);
		}
	}
	assert.deepEqual(injected, []);
});

test("scheduled audit checks the full dependency graph", () => {
	const audit = read(".github/workflows/audit.yml");
	assert.match(audit, /^  schedule:\s+?- cron:/m);
	assert.match(audit, /pnpm audit --audit-level high --json/);
	assert.doesNotMatch(audit, /--prod\b|continue-on-error: true/);
});

test("ci.yml runs the verify entry point", () => {
	assert.ok(exists(".github/workflows/ci.yml"), "ci.yml is missing");
	assert.match(read(".github/workflows/ci.yml"), /pnpm run verify(?![:\w-])/);
});

// The pattern below names the SPDX tag; the markers keep the REUSE linter from reading it as one.
// REUSE-IgnoreStart
test("every source file starts with an SPDX license identifier", () => {
	const missing = tracked
		.filter((file) => SOURCE_DIRS.some((dir) => file.startsWith(dir)))
		.filter((file) => SOURCE_EXTENSIONS.test(file))
		.filter((file) => {
			const head = read(file).split(/\r?\n/, SPDX_HEADER_LINES).join("\n");
			return !/SPDX-License-Identifier: \S+/.test(head);
		});
	assert.deepEqual(missing, []);
});
// REUSE-IgnoreEnd

test("install-time supply-chain settings are strict", () => {
	const workspace = read("pnpm-workspace.yaml");
	assert.match(workspace, /^minimumReleaseAgeStrict: true$/m);
	assert.match(workspace, /^allowBuilds:$/m);
});
