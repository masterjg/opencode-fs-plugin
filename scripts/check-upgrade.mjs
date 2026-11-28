/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const eslint = new ESLint({
  cwd: path.join(repoRoot, "scripts"),
  fix: false,
  overrideConfigFile: path.join(repoRoot, "eslint.refurb.config.js"),
  errorOnUnmatchedPattern: false,
});
const results = await eslint.lintFiles([path.join(repoRoot, "src"), path.join(repoRoot, "test")]);
const fixable = results.filter((result) =>
  result.messages.some((message) => message.ruleId?.startsWith("unicorn/") && message.fix !== undefined),
);
const pending = results.flatMap((result) =>
  result.messages
    .filter((message) => message.ruleId?.startsWith("unicorn/") && message.fix !== undefined)
    .map((message) => `${path.relative(repoRoot, result.filePath)}:${message.line} ${message.ruleId}`),
);
if (fixable.length > 0) {
  for (const problem of pending) console.error(problem);
  console.error(`${fixable.length} file(s) need modernization; run code:refurb for details.`);
  process.exitCode = 1;
} else {
  console.log("No pending modernization fixes.");
}
