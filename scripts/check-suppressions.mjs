import * as fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const roots = ["src", "test", "scripts"].map((directory) => path.join(repoRoot, directory));
const configFiles = ["eslint.config.js", "eslint.refurb.config.js", "vitest.config.ts"].map((name) => path.join(repoRoot, name));
const self = fileURLToPath(import.meta.url);
const sourcePattern = /\.(?:[cm]?[jt]s)$/;
const suppressionPatterns = [
  /eslint-disable(?:-next-line|-line)?/,
  /@ts-(?:ignore|expect-error|nocheck)/,
  /\b(?:v8|c8|istanbul)\s+ignore\b/,
];
const problems = [];

async function checkFile(full) {
  if (!sourcePattern.test(full) || full === self) return;
  const lines = (await fs.readFile(full, "utf8")).split("\n");
  lines.forEach((line, index) => {
    if (suppressionPatterns.some((pattern) => pattern.test(line))) {
      problems.push(`${path.relative(repoRoot, full)}:${index + 1}`);
    }
  });
}

async function collect(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  await Promise.all(entries.map(async (entry) => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await collect(full);
      return;
    }
    await checkFile(full);
  }));
}

await Promise.all([
  ...roots.map((root) => collect(root)),
  ...configFiles.map((file) => checkFile(file)),
]);
if (problems.length > 0) {
  for (const problem of problems) console.error(problem);
  console.error(`${problems.length} suppression comment(s) found; fix the code instead.`);
  process.exitCode = 1;
} else {
  console.log("No suppression comments.");
}
