import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const sw = readFileSync(new URL("sw.js", root), "utf8");
const shell = JSON.parse(sw.match(/const SHELL = (\[[\s\S]*?\]);/)[1].replace(/,\s*\]/, "]"));

test("every file the service worker caches exists, or install fails offline", () => {
	const missing = shell.filter((f) => f !== "./" && !existsSync(new URL(f, root)));
	assert.deepEqual(missing, []);
});

test("every module and icon is in the service worker cache list", () => {
	const files = readdirSync(new URL("src/", root), { recursive: true })
		.filter((f) => f.endsWith(".js"))
		.map((f) => `src/${f}`)
		.concat(readdirSync(new URL("icons/", root)).map((f) => `icons/${f}`));
	assert.deepEqual(files.filter((f) => !shell.includes(f)), []);
});

test("the service worker caches nothing from data/, which is never deployed", () => {
	assert.deepEqual(shell.filter((f) => f.startsWith("data/")), []);
});
