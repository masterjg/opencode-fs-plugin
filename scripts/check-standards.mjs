/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

/* eslint-disable complexity -- the checker is a single-pass validator */

import { readFile, readdir } from "node:fs/promises";
import * as os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sourceRoots = ["src", "test"].map((name) => path.join(repoRoot, name));
const configPath = path.join(repoRoot, "scripts", "standards.config.json");
const reportOnly = process.argv.includes("--report");
const ioLimit = Math.max(1, os.availableParallelism());

/** @param {readonly string[]} roots @returns {Promise<string[]>} */
async function collectTypeScriptFiles(roots) {
  const directories = [...roots];
  const files = [];
  await new Promise((resolve, reject) => {
    let active = 0;
    const pump = () => {
      while (active < ioLimit && directories.length > 0) {
        const directory = directories.shift();
        active++;
        readdir(directory, { withFileTypes: true })
          .then((entries) => {
            for (const entry of entries) {
              const file = path.join(directory, entry.name);
              if (entry.isDirectory()) directories.push(file);
              else if (file.endsWith(".ts")) files.push(file);
            }
          })
          .catch(reject)
          .finally(() => {
            active--;
            pump();
          });
      }
      if (active === 0 && directories.length === 0) resolve();
    };
    pump();
  });
  return files;
}

/** @param {readonly string[]} files @returns {Promise<Array<{ file: string, text: string }>>} */
async function readTypeScriptFiles(files) {
  const results = new Array(files.length);
  let next = 0;
  const worker = async () => {
    for (;;) {
      const index = next++;
      if (index >= files.length) return;
      results[index] = { file: files[index], text: await readFile(files[index], "utf8") };
    }
  };
  await Promise.all(Array.from({ length: Math.min(ioLimit, files.length) }, () => worker()));
  return results;
}

/** @param {unknown} value @param {string} label @returns {number} */
function positiveInteger(value, label) {
  if (!Number.isInteger(value) || Number(value) <= 0) {
    throw new Error(`standards config: ${label} must be a positive integer`);
  }
  return Number(value);
}

/** @param {unknown} raw @returns {{ budgets: Record<string, object>, directories: Record<string, number> }} */
export function validateConfig(raw) {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error("standards config: root must be an object");
  }
  const config = /** @type {Record<string, unknown>} */ (raw);
  if (typeof config.budgets !== "object" || config.budgets === null) {
    throw new Error("standards config: budgets is required");
  }
  for (const scope of ["src", "test"]) {
    const budget = config.budgets[scope];
    if (typeof budget !== "object" || budget === null) {
      throw new Error(`standards config: budgets.${scope} is required`);
    }
    for (const key of ["maxLines", "maxFunctions", "maxComplexity", "maxExports"]) {
      positiveInteger(budget[key], `budgets.${scope}.${key}`);
    }
  }
  if (typeof config.directories !== "object" || config.directories === null) {
    throw new Error("standards config: directories is required");
  }
  for (const [directory, count] of Object.entries(config.directories)) {
    positiveInteger(count, `directories.${directory}`);
  }
  return /** @type {{ budgets: Record<string, object>, directories: Record<string, number> }} */ (config);
}

/** @param {ts.Node} node @returns {boolean} */
function isExported(node) {
  return (
    node.modifiers?.some(
      (modifier) =>
        modifier.kind === ts.SyntaxKind.ExportKeyword ||
        modifier.kind === ts.SyntaxKind.DefaultKeyword,
    ) === true
  );
}

/** @param {ts.Node} node @returns {boolean} */
function isTypeOnly(node) {
  return (
    ts.isFunctionTypeNode(node) ||
    ts.isConstructorTypeNode(node) ||
    ts.isCallSignatureDeclaration(node) ||
    ts.isConstructSignatureDeclaration(node) ||
    ts.isMethodSignature(node) ||
    ts.isIndexSignatureDeclaration(node)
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
      ts.isConditionalExpression(child) ||
      (ts.isBinaryExpression(child) &&
        [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(
          child.operatorToken.kind,
        ))
    ) {
      value++;
    }
    ts.forEachChild(child, visit);
  };
  if (node.body) visit(node.body);
  return value;
}

/** @param {ts.BindingName} name @returns {number} */
function bindingCount(name) {
  if (ts.isIdentifier(name)) return 1;
  return name.elements.reduce((count, element) => count + (ts.isOmittedExpression(element) ? 0 : bindingCount(element.name)), 0);
}

/** @param {ts.SourceFile} sourceFile @returns {number} */
function exportCount(sourceFile) {
  let count = 0;
  for (const statement of sourceFile.statements) {
    if (ts.isExportDeclaration(statement)) {
      if (statement.exportClause && ts.isNamedExports(statement.exportClause)) {
        count += statement.exportClause.elements.length;
      } else {
        count++;
      }
      continue;
    }
    if (ts.isExportAssignment(statement)) {
      count++;
      continue;
    }
    if (!isExported(statement)) continue;
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) count += bindingCount(declaration.name);
    } else if (
      ts.isFunctionDeclaration(statement) ||
      ts.isClassDeclaration(statement) ||
      ts.isInterfaceDeclaration(statement) ||
      ts.isTypeAliasDeclaration(statement) ||
      ts.isEnumDeclaration(statement) ||
      ts.isModuleDeclaration(statement)
    ) {
      count++;
    }
  }
  return count;
}

/** @param {ts.SourceFile} sourceFile @returns {{ candidates: number, primary: number }} */
function primaryInfo(sourceFile) {
  let candidates = 0;
  let primary = 0;
  const hasPrimaryTag = (node) =>
    ts.getJSDocTags(node).some((tag) => tag.tagName.text === "primary");
  for (const statement of sourceFile.statements) {
    if (ts.isExportAssignment(statement)) {
      candidates++;
      primary++;
      continue;
    }
    if (!isExported(statement)) continue;
    if (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) {
      candidates++;
      if (ts.isClassDeclaration(statement) || hasPrimaryTag(statement)) primary++;
    }
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        const type = declaration.type?.getText(sourceFile) ?? "";
        if (type.startsWith("ToolSpec")) {
          candidates++;
          primary++;
        } else if (declaration.initializer && (ts.isArrowFunction(declaration.initializer) || ts.isFunctionExpression(declaration.initializer))) {
          candidates++;
          if (hasPrimaryTag(statement)) primary++;
        }
      }
    }
  }
  return { candidates, primary };
}

/** @param {ts.SourceFile} sourceFile @param {string} relative @returns {string[]} */
function layoutProblems(sourceFile, relative) {
  const problems = [];
  const visit = (node) => {
    const items = ts.isCallExpression(node) || ts.isNewExpression(node)
      ? node.arguments ?? []
      : ts.isArrayLiteralExpression(node)
        ? node.elements
        : ts.isObjectLiteralExpression(node)
          ? node.properties
          : ts.isTupleTypeNode(node)
            ? node.elements
            : undefined;
    if (items !== undefined && items.length > 2) {
      for (let index = 1; index < items.length; index++) {
        const previous = sourceFile.getLineAndCharacterOfPosition(items[index - 1].getEnd()).line;
        const current = sourceFile.getLineAndCharacterOfPosition(items[index].getStart()).line;
        if (previous === current) {
          problems.push(`${relative}:${current + 1} more than two arguments/items must be one per line`);
          break;
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return problems;
}

/** @param {ts.SourceFile} sourceFile @param {string} relative @returns {string[]} */
function importProblems(sourceFile, relative) {
  const problems = [];
  const groups = [];
  let seenNonImport = false;
  for (const statement of sourceFile.statements) {
    if (ts.isImportDeclaration(statement)) {
      if (seenNonImport) problems.push(`${relative}:${sourceFile.getLineAndCharacterOfPosition(statement.getStart()).line + 1} import must precede executable statements`);
      const specifier = statement.moduleSpecifier.text;
      const group = specifier.startsWith("node:") ? 1 : specifier.startsWith(".") ? 2 : 0;
      groups.push(group);
    } else {
      seenNonImport = true;
    }
  }
  for (let index = 1; index < groups.length; index++) {
    if (groups[index] < groups[index - 1]) {
      problems.push(`${relative}: import groups must be external, node:, then relative`);
      break;
    }
  }
  return problems;
}

/**
 * Analyze one parsed source file for structural standards.
 *
 * @param {ts.SourceFile} sourceFile
 * @param {string} relative
 * @param {{ budgets: Record<string, object>, directories: Record<string, number> }} config
 * @returns {{ metrics: object, problems: string[] }}
 */
export function analyzeSource(sourceFile, relative, config) {
  const scope = relative.startsWith("test/") ? "test" : "src";
  const budget = config.budgets[scope];
  const problems = [...importProblems(sourceFile, relative), ...layoutProblems(sourceFile, relative)];
  let functions = 0;
  let namedFunctions = 0;
  let complexityTotal = 0;
  let nestedDeclarations = 0;
  const visit = (node) => {
    if (ts.isFunctionLike(node) && !isTypeOnly(node)) {
      functions++;
      complexityTotal += complexity(node);
      if (
        (ts.isFunctionDeclaration(node) && node.name !== undefined) ||
        ts.isMethodDeclaration(node) ||
        ts.isGetAccessorDeclaration(node) ||
        ts.isSetAccessorDeclaration(node) ||
        ts.isConstructorDeclaration(node) ||
        (ts.isFunctionExpression(node) && node.name !== undefined) ||
        (ts.isArrowFunction(node) && ts.isVariableDeclaration(node.parent) && ts.isIdentifier(node.parent.name))
      ) {
        namedFunctions++;
      }
    }
    if (ts.isFunctionDeclaration(node) && node.parent !== sourceFile) nestedDeclarations++;
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  const lines = sourceFile.getFullText().split("\n").length;
  const exports = exportCount(sourceFile);
  const primaryState = primaryInfo(sourceFile);
  const primary = primaryState.primary;
  const metrics = {
    file: relative,
    lines,
    functions,
    namedFunctions,
    complexity: complexityTotal,
    exports,
    primary,
  };
  if (lines > budget.maxLines) problems.push(`${relative}: ${lines} lines exceeds ${budget.maxLines}`);
  if (namedFunctions > budget.maxFunctions) problems.push(`${relative}: ${namedFunctions} named functions exceeds ${budget.maxFunctions}`);
  if (complexityTotal > budget.maxComplexity) problems.push(`${relative}: summed complexity ${complexityTotal} exceeds ${budget.maxComplexity}`);
  if (exports > budget.maxExports) problems.push(`${relative}: ${exports} exports exceeds ${budget.maxExports}`);
  if (scope === "src" && primaryState.candidates > 0) {
    const maxPrimary = relative === "src/tools/gzip.ts" || relative === "src/tools/zip.ts" ? 2 : 1;
    if (primary === 0) problems.push(`${relative}: missing primary export`);
    else if (primary > maxPrimary) problems.push(`${relative}: ${primary} primary exports exceeds ${maxPrimary}`);
  }
  if (nestedDeclarations > 0) problems.push(`${relative}: ${nestedDeclarations} nested function declaration(s)`);
  return { metrics, problems };
}

/** @param {ts.SourceFile} sourceFile @param {ts.Node} node @returns {string[]} */
function annotationProblems(sourceFile, node) {
  const line = sourceFile.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const where = `${path.relative(repoRoot, sourceFile.fileName)}:${line}`;
  const problems = [];
  if (ts.isFunctionLike(node) && !isTypeOnly(node) && !ts.isSetAccessorDeclaration(node)) {
    for (const parameter of node.parameters) {
      if (!parameter.type) {
        problems.push(`${where} parameter ${parameter.name.getText()} needs an explicit type`);
      }
    }
    if (!node.type && !ts.isConstructorDeclaration(node)) {
      problems.push(`${where} ${node.name?.getText() ?? "function"} needs an explicit return type`);
    }
  }
  if (ts.isPropertyDeclaration(node) && !node.type) problems.push(`${where} field ${node.name.getText()} needs an explicit type`);
  if (ts.isCatchClause(node) && node.variable && !node.variable.type) {
    problems.push(`${where} catch binding ${node.variable.name.getText()} needs an explicit type`);
  }
  if (ts.isVariableDeclaration(node) && !node.type) {
    const container = node.parent.parent;
    if (ts.isForOfStatement(container) || ts.isForInStatement(container)) {
      let source = container.expression;
      while (ts.isParenthesizedExpression(source)) source = source.expression;
      const typedIdentifier =
        ts.isIdentifier(source) ||
        (ts.isPropertyAccessExpression(source) && (ts.isIdentifier(source.expression) || source.expression.kind === ts.SyntaxKind.ThisKeyword));
      const typedIterable =
        (ts.isAsExpression(source) || ts.isTypeAssertionExpression(source)) &&
        /^(?:readonly )?(?:Async)?Iterable</.test(source.type.getText(sourceFile).replaceAll(/\s+/g, " ").trim());
      if (!typedIdentifier && !typedIterable) {
        problems.push(`${where} loop source needs a typed identifier or an Iterable/AsyncIterable assertion`);
      }
    } else {
      problems.push(`${where} binding ${node.name.getText()} needs an explicit type`);
    }
  }
  return problems;
}

/** @param {string} file @param {string} text @returns {string[]} */
export function collectAnnotationProblems(file, text) {
  const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const problems = [];
  const visit = (node) => {
    problems.push(...annotationProblems(sourceFile, node));
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return problems;
}

async function main() {
  const rawConfig = JSON.parse(await readFile(configPath, "utf8"));
  const config = validateConfig(rawConfig);
  const files = await collectTypeScriptFiles(sourceRoots);
  if (!files.some((file) => file.startsWith(path.join(repoRoot, "src") + path.sep))) {
    throw new Error("standards check: no src TypeScript files discovered");
  }
  const entries = await readTypeScriptFiles(files);
  const problems = [];
  const metrics = [];
  for (const { file, text } of entries) {
    const relative = path.relative(repoRoot, file).split(path.sep).join("/");
    const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const result = analyzeSource(sourceFile, relative, config);
    metrics.push(result.metrics);
    problems.push(...result.problems, ...collectAnnotationProblems(file, text));
  }
  const directories = new Map();
  for (const entry of metrics) {
    const directory = path.dirname(entry.file);
    directories.set(directory, (directories.get(directory) ?? 0) + 1);
  }
  for (const [directory, count] of directories) {
    const budget = config.directories[directory] ?? 20;
    if (count > budget) problems.push(`${directory}: ${count} TypeScript files exceeds ${budget}`);
  }
  if (reportOnly) {
    console.log(JSON.stringify({ metrics: [...metrics].sort((a, b) => b.lines - a.lines), directories: [...directories] }, null, 2));
    return;
  }
  if (problems.length > 0) {
    for (const problem of problems) console.error(problem);
    console.error(`${problems.length} standards violation(s).`);
    process.exitCode = 1;
    return;
  }
  console.log("TypeScript standards checks passed.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
