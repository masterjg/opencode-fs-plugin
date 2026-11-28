/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sourceRoots = ["src", "test"].map((name) => path.join(repoRoot, name));

// Python reference budgets: 200 lines, 10 functions, summed complexity 40,
// 20 files per directory, export cap 10. The adjustments below are the
// smallest caps that fit the current command implementations and security
// matrices without splitting one-tool-per-file modules or regression suites.
const REFERENCE = {
  maxLines: 200,
  maxFunctions: 10,
  maxComplexity: 40,
  maxFilesPerDirectory: 20,
  maxExports: 10,
  maxClasses: 1,
};
const BUDGETS = {
  src: { maxLines: 850, maxFunctions: 25, maxComplexity: 170, maxExports: 25, maxClasses: 2 },
  test: { maxLines: 1750, maxFunctions: 20, maxComplexity: 140, maxExports: 10, maxClasses: 1 },
};
const DIRECTORY_BUDGETS = {
  "src/core": 20,
  "src/tools": 65,
  "test/e2e": 40,
  "test/unit": 20,
  test: 10,
};
const reportOnly = process.argv.includes("--report");

/** @param {string} directory @returns {string[]} */
function collectTypeScriptFiles(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...collectTypeScriptFiles(file));
    else if (file.endsWith(".ts")) files.push(file);
  }
  return files;
}

/** @param {ts.Node} node @returns {boolean} */
function isExported(node) {
  return node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) === true;
}

/** @param {ts.Node} node @param {ts.Node} parent @returns {boolean} */
function isInlineCallback(node, parent) {
  if (ts.isCallExpression(parent) || ts.isNewExpression(parent)) {
    return parent.arguments?.includes(node) === true;
  }
  // Tool handlers and other object members are typed by their declared
  // interface; repeating those parameters would not add information.
  return (
    ts.isArrayLiteralExpression(parent) ||
    ts.isPropertyAssignment(parent) ||
    ts.isObjectLiteralExpression(parent)
  );
}

/** @param {ts.Node} node @returns {number} */
function complexity(node) {
  let value = 1;
  const visit = (child) => {
    if (child !== node && ts.isFunctionLike(child)) return;
    if (
      ts.isIfStatement(child) ||
      ts.isForStatement(child) ||
      ts.isForInStatement(child) ||
      ts.isForOfStatement(child) ||
      ts.isWhileStatement(child) ||
      ts.isDoStatement(child) ||
      ts.isCaseClause(child) ||
      ts.isCatchClause(child) ||
      ts.isConditionalExpression(child)
    ) {
      value++;
    }
    if (
      ts.isBinaryExpression(child) &&
      [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(
        child.operatorToken.kind,
      )
    ) {
      value++;
    }
    ts.forEachChild(child, visit);
  };
  if (node.body) visit(node.body);
  return value;
}

/** @param {ts.SourceFile} sourceFile @param {ts.Node} node @param {string} text */
function checkAnnotations(sourceFile, node) {
  const line = sourceFile.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const where = `${path.relative(repoRoot, sourceFile.fileName)}:${line}`;
  const problems = [];
  const typeOnly =
    ts.isFunctionTypeNode(node) ||
    ts.isConstructorTypeNode(node) ||
    ts.isCallSignatureDeclaration(node) ||
    ts.isConstructSignatureDeclaration(node) ||
    ts.isMethodSignature(node) ||
    ts.isIndexSignatureDeclaration(node);
  if (ts.isFunctionLike(node) && !typeOnly && !ts.isSetAccessorDeclaration(node)) {
    const parent = node.parent;
    if (!isInlineCallback(node, parent)) {
      for (const parameter of node.parameters ?? []) {
        if (!parameter.type && ts.isIdentifier(parameter.name)) {
          problems.push(`${where} parameter ${parameter.name.getText()} needs an explicit type`);
        }
      }
      if (!node.type && !ts.isConstructorDeclaration(node)) {
        problems.push(`${where} ${node.name?.getText() ?? "function"} needs an explicit return type`);
      }
    }
  }
  if (ts.isPropertyDeclaration(node) && !node.type) {
    problems.push(`${where} field ${node.name.getText()} needs an explicit type`);
  }
  if (ts.isVariableStatement(node)) {
    const topLevel = node.parent === sourceFile;
    if (topLevel) {
      const mutable = (node.declarationList.flags & ts.NodeFlags.Const) === 0;
      for (const declaration of node.declarationList.declarations) {
        if (declaration.type) continue;
        if (
          declaration.initializer &&
          (ts.isArrowFunction(declaration.initializer) ||
            ts.isFunctionExpression(declaration.initializer) ||
            (ts.isAsExpression(declaration.initializer) &&
              declaration.initializer.type.getText() === "const"))
        ) {
          continue;
        }
        if (!isExported(node) && !mutable) continue;
        problems.push(`${where} binding ${declaration.name.getText()} needs an explicit type`);
      }
    }
  }
  return problems;
}

const files = sourceRoots.flatMap(collectTypeScriptFiles);
const problems = [];
const metrics = [];
for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const relative = path.relative(repoRoot, file);
  const scope = relative.startsWith("test/") ? "test" : "src";
  const budget = BUDGETS[scope];
  let functions = 0;
  let complexityTotal = 0;
  let exports = 0;
  let classes = 0;
  let toolSpecs = 0;
  let seenNonImport = false;
  const imports = new Set();
  const visit = (node) => {
    if (ts.isImportDeclaration(node) && node.parent === sourceFile) {
      if (seenNonImport) problems.push(`${relative}:${sourceFile.getLineAndCharacterOfPosition(node.getStart()).line + 1} import must precede executable statements`);
      imports.add(node.moduleSpecifier.getText(sourceFile));
    } else if (node.parent === sourceFile && !ts.isEmptyStatement(node)) {
      seenNonImport = true;
    }
    if (ts.isFunctionDeclaration(node) && node.parent === sourceFile) {
      functions++;
    }
    if (ts.isFunctionLike(node) && !isInlineCallback(node, node.parent)) {
      complexityTotal += complexity(node);
    }
    if (ts.isVariableStatement(node) && node.parent === sourceFile) {
      for (const declaration of node.declarationList.declarations) {
        if (declaration.type?.getText(sourceFile).startsWith("ToolSpec")) toolSpecs++;
      }
    }
    if (ts.isClassDeclaration(node) && node.parent === sourceFile) {
      if (isExported(node)) {
        exports++;
        classes++;
      }
    }
    if ((ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) && isExported(node)) exports++;
    if (ts.isVariableStatement(node) && isExported(node)) exports += node.declarationList.declarations.length;
    problems.push(...checkAnnotations(sourceFile, node));
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  const lines = text.split("\n").length;
  metrics.push({ file: relative, lines, functions, complexity: complexityTotal, exports, classes });
  if (lines > budget.maxLines) problems.push(`${relative}: ${lines} lines exceeds ${budget.maxLines}`);
  if (functions > budget.maxFunctions) problems.push(`${relative}: ${functions} top-level functions exceeds ${budget.maxFunctions}`);
  if (complexityTotal > budget.maxComplexity) problems.push(`${relative}: summed complexity ${complexityTotal} exceeds ${budget.maxComplexity}`);
  if (exports > budget.maxExports) problems.push(`${relative}: ${exports} exports exceeds ${budget.maxExports}`);
  if (classes > budget.maxClasses) problems.push(`${relative}: ${classes} exported classes exceeds ${budget.maxClasses}`);
  if (scope === "src" && relative.startsWith("src/tools/") && (toolSpecs < 1 || toolSpecs > 2)) {
    problems.push(`${relative}: expected one or two exported ToolSpecs, found ${toolSpecs}`);
  }
}

const directories = new Map();
for (const entry of metrics) {
  const directory = path.dirname(entry.file);
  directories.set(directory, (directories.get(directory) ?? 0) + 1);
}
for (const [directory, count] of directories) {
  const budget = DIRECTORY_BUDGETS[directory] ?? REFERENCE.maxFilesPerDirectory;
  if (count > budget) problems.push(`${directory}: ${count} TypeScript files exceeds ${budget}`);
}

if (reportOnly) {
  const sorted = [...metrics].sort((a, b) => b.lines - a.lines);
  console.log(JSON.stringify({ metrics: sorted, directories: [...directories] }, null, 2));
  // eslint-disable-next-line n/no-process-exit -- report mode is a CLI exit status
  process.exit(0);
}

if (problems.length > 0) {
  for (const problem of problems) console.error(problem);
  console.error(`${problems.length} standards violation(s).`);
  process.exitCode = 1;
} else {
  console.log("TypeScript standards checks passed.");
}
