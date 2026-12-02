import { readFile, readdir } from "node:fs/promises";
import * as os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sourceRoots = ["src", "test"].map((name) => path.join(repoRoot, name));
const sourceFiles = [path.join(repoRoot, "vitest.config.ts"), path.join(repoRoot, "knip.config.ts")];
const configPath = path.join(repoRoot, "scripts", "standards.config.json");
const reportOnly = process.argv.includes("--report");
const ioLimit = Math.max(1, os.availableParallelism());

/**
 * @param roots -
 * @returns
 */
async function collectTypeScriptFiles(roots) {
  const directories = [...roots];
  const files = [];
  await new Promise((resolve, reject) => {
    let active = 0;
    /** @returns */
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

/**
 * @param files -
 * @returns
 */
async function readTypeScriptFiles(files) {
  const results = new Array(files.length);
  let next = 0;
  /** @returns */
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

/**
 * @param value -
 * @param label -
 * @returns
 */
function positiveInteger(value, label) {
  if (!Number.isInteger(value) || Number(value) <= 0) {
    throw new Error(`standards config: ${label} must be a positive integer`);
  }
  return Number(value);
}

/**
 * @param value -
 * @returns
 */
function isObject(value) {
  return typeof value === "object" && value !== null;
}

/**
 * @param value -
 * @returns
 */
function isRootObject(value) {
  return isObject(value) && !Array.isArray(value);
}

/**
 * @param budgets -
 * @returns
 */
function assertBudgets(budgets) {
  if (!isObject(budgets)) throw new Error("standards config: budgets is required");
  for (const scope of ["src", "test"]) {
    assertBudget(budgets[scope], scope);
  }
}

/**
 * @param budget -
 * @param scope -
 * @returns
 */
function assertBudget(budget, scope) {
  if (!isObject(budget)) throw new Error(`standards config: budgets.${scope} is required`);
  for (const key of ["maxLines", "maxFunctions", "maxComplexity", "maxExports"]) {
    positiveInteger(budget[key], `budgets.${scope}.${key}`);
  }
}

/**
 * @param directories -
 * @returns
 */
function assertDirectories(directories) {
  if (!isObject(directories)) throw new Error("standards config: directories is required");
  for (const [directory, count] of Object.entries(directories)) {
    positiveInteger(count, `directories.${directory}`);
  }
}

/**
 * @param raw -
 * @public
 * @returns
 */
export function validateConfig(raw) {
  if (!isRootObject(raw)) {
    throw new Error("standards config: root must be an object");
  }
  const config = (raw);
  assertBudgets(config.budgets);
  assertDirectories(config.directories);
  return (config);
}

/**
 * @param node -
 * @returns
 */
function isExported(node) {
  return (
    node.modifiers?.some(
      (modifier) =>
        modifier.kind === ts.SyntaxKind.ExportKeyword ||
        modifier.kind === ts.SyntaxKind.DefaultKeyword,
    ) === true
  );
}

/**
 * @param node -
 * @returns
 */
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

const CONTROL_FLOW_PREDICATES = [
  ts.isIfStatement,
  ts.isForStatement,
  ts.isForInStatement,
  ts.isForOfStatement,
  ts.isWhileStatement,
  ts.isDoStatement,
  ts.isCaseClause,
  ts.isCatchClause,
  ts.isConditionalExpression,
];

const LOGICAL_OPERATOR_TOKENS = [
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
];

/**
 * @param node -
 * @returns
 */
function isControlFlowNode(node) {
  return CONTROL_FLOW_PREDICATES.some((predicate) => predicate(node));
}

/**
 * @param node -
 * @returns
 */
function isLogicalOperatorNode(node) {
  return ts.isBinaryExpression(node) && LOGICAL_OPERATOR_TOKENS.includes(node.operatorToken.kind);
}

/**
 * @param node -
 * @returns
 */
function addsComplexity(node) {
  if (isLogicalOperatorNode(node)) return true;
  return isControlFlowNode(node);
}

/**
 * @param node -
 * @returns
 */
function complexity(node) {
  let value = 1;
  /**
   * @param child -
   * @returns
   */
  const visit = (child) => {
    if (child !== node && ts.isFunctionLike(child)) return;
    if (addsComplexity(child)) value++;
    ts.forEachChild(child, visit);
  };
  if (node.body) visit(node.body);
  return value;
}

/**
 * @param name -
 * @returns
 */
function bindingCount(name) {
  if (ts.isIdentifier(name)) return 1;
  return name.elements.reduce((count, element) => count + (ts.isOmittedExpression(element) ? 0 : bindingCount(element.name)), 0);
}

const COUNTED_DECLARATION_PREDICATES = [
  ts.isFunctionDeclaration,
  ts.isClassDeclaration,
  ts.isInterfaceDeclaration,
  ts.isTypeAliasDeclaration,
  ts.isEnumDeclaration,
  ts.isModuleDeclaration,
];

/**
 * @param node -
 * @returns
 */
function isCountedDeclaration(node) {
  return COUNTED_DECLARATION_PREDICATES.some((predicate) => predicate(node));
}

/**
 * @param statement -
 * @returns
 */
function exportDeclarationCount(statement) {
  if (statement.exportClause && ts.isNamedExports(statement.exportClause)) {
    return statement.exportClause.elements.length;
  }
  return 1;
}

/**
 * @param statement -
 * @returns
 */
function bindingDeclarationsCount(statement) {
  let count = 0;
  for (const declaration of statement.declarationList.declarations) count += bindingCount(declaration.name);
  return count;
}

/**
 * @param statement -
 * @returns
 */
function statementExportCount(statement) {
  if (ts.isExportDeclaration(statement)) return exportDeclarationCount(statement);
  if (ts.isExportAssignment(statement)) return 1;
  if (!isExported(statement)) return 0;
  if (ts.isVariableStatement(statement)) return bindingDeclarationsCount(statement);
  return isCountedDeclaration(statement) ? 1 : 0;
}

/**
 * @param sourceFile -
 * @returns
 */
function exportCount(sourceFile) {
  let count = 0;
  for (const statement of sourceFile.statements) {
    count += statementExportCount(statement);
  }
  return count;
}

/**
 * @param node -
 * @returns
 */
function hasPrimaryTag(node) {
  return ts.getJSDocTags(node).some((tag) => tag.tagName.text === "primary");
}

/**
 * @param node -
 * @returns
 */
function hasDefaultModifier(node) {
  return node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword) === true;
}

/**
 * @param name -
 * @param kind -
 * @param node -
 * @param directExport -
 * @param declarations -
 * @returns
 */
function recordDeclaration(name, kind, node, directExport, declarations) {
  const primary = kind === "class" || kind === "tool" || hasPrimaryTag(node);
  declarations.set(name, { kind, primary, directExport });
}

/**
 * @param declaration -
 * @param sourceFile -
 * @returns
 */
function variableKind(declaration, sourceFile) {
  const type = declaration.type?.getText(sourceFile) ?? "";
  if (type.startsWith("ToolSpec")) return "tool";
  if (
    declaration.initializer &&
    (ts.isArrowFunction(declaration.initializer) || ts.isFunctionExpression(declaration.initializer))
  ) {
    return "function";
  }
  return "other";
}

/**
 * @param statement -
 * @param sourceFile -
 * @param declarations -
 * @param directExport -
 * @returns
 */
function recordVariableDeclarations(statement, sourceFile, declarations, directExport) {
  for (const declaration of statement.declarationList.declarations) {
    if (!ts.isIdentifier(declaration.name)) continue;
    recordDeclaration(declaration.name.text, variableKind(declaration, sourceFile), statement, directExport, declarations);
  }
}

/**
 * @param statement -
 * @param sourceFile -
 * @param declarations -
 * @returns
 */
function recordStatementDeclarations(statement, sourceFile, declarations) {
  const directExport = isExported(statement);
  if (ts.isFunctionDeclaration(statement) && statement.name) {
    recordDeclaration(statement.name.text, "function", statement, directExport, declarations);
  }
  if (ts.isClassDeclaration(statement) && statement.name) {
    recordDeclaration(statement.name.text, "class", statement, directExport, declarations);
  }
  if (ts.isVariableStatement(statement)) {
    recordVariableDeclarations(statement, sourceFile, declarations, directExport);
  }
}

/**
 * @param sourceFile -
 * @returns
 */
function collectDeclarations(sourceFile) {
  const declarations = new Map();
  for (const statement of sourceFile.statements) {
    recordStatementDeclarations(statement, sourceFile, declarations);
  }
  return declarations;
}

/**
 * @param totals -
 * @returns
 */
function addCandidate(totals) {
  totals.candidates++;
}

/**
 * @param totals -
 * @returns
 */
function addPrimary(totals) {
  totals.candidates++;
  totals.primary++;
}

/**
 * @param declaration -
 * @param countedDirect -
 * @param localName -
 * @returns
 */
function shouldCountReexport(declaration, countedDirect, localName) {
  return declaration.kind !== "other" && !declaration.directExport && !countedDirect.has(localName);
}

/**
 * @param element -
 * @returns
 */
function exportLocalName(element) {
  return element.propertyName?.text ?? element.name.text;
}

/**
 * @param statement -
 * @param declarations -
 * @param localName -
 * @returns
 */
function reexportDeclaration(statement, declarations, localName) {
  return statement.moduleSpecifier === undefined ? declarations.get(localName) : undefined;
}

/**
 * @param declaration -
 * @param exportedName -
 * @returns
 */
function isPrimaryReexport(declaration, exportedName) {
  return declaration.primary || exportedName === "default";
}

/**
 * @param element -
 * @param statement -
 * @param declarations -
 * @param countedDirect -
 * @param totals -
 * @param tagged -
 * @returns
 */
function countExportElement(element, statement, declarations, countedDirect, totals, tagged) {
  if (element.isTypeOnly) return;
  const localName = exportLocalName(element);
  const declaration = reexportDeclaration(statement, declarations, localName);
  if (declaration === undefined) {
    if (tagged) addPrimary(totals);
    return;
  }
  if (!shouldCountReexport(declaration, countedDirect, localName)) return;
  countedDirect.add(localName);
  addCandidate(totals);
  if (isPrimaryReexport(declaration, element.name.text)) totals.primary++;
}

/**
 * @param statement -
 * @param declarations -
 * @param countedDirect -
 * @param totals -
 * @returns
 */
function countExportDeclaration(statement, declarations, countedDirect, totals) {
  if (statement.isTypeOnly) return;
  const tagged = hasPrimaryTag(statement);
  if (!statement.exportClause || !ts.isNamedExports(statement.exportClause)) {
    if (tagged) addPrimary(totals);
    return;
  }
  for (const element of statement.exportClause.elements) {
    countExportElement(element, statement, declarations, countedDirect, totals, tagged);
  }
}

/**
 * @param statement -
 * @param countedDirect -
 * @param totals -
 * @returns
 */
function countFunctionOrClassExport(statement, countedDirect, totals) {
  addCandidate(totals);
  if (ts.isClassDeclaration(statement) || hasDefaultModifier(statement) || hasPrimaryTag(statement)) totals.primary++;
  if (statement.name) countedDirect.add(statement.name.text);
}

/**
 * @param statement -
 * @param declarations -
 * @param countedDirect -
 * @param totals -
 * @returns
 */
function countVariableExport(statement, declarations, countedDirect, totals) {
  for (const declaration of statement.declarationList.declarations) {
    if (!ts.isIdentifier(declaration.name)) continue;
    const info = declarations.get(declaration.name.text);
    if (info === undefined || info.kind === "other") continue;
    addCandidate(totals);
    countedDirect.add(declaration.name.text);
    if (info.primary) totals.primary++;
  }
}

/**
 * @param statement -
 * @param declarations -
 * @param countedDirect -
 * @param totals -
 * @returns
 */
function countDirectExport(statement, declarations, countedDirect, totals) {
  if (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) {
    countFunctionOrClassExport(statement, countedDirect, totals);
  }
  if (ts.isVariableStatement(statement)) {
    countVariableExport(statement, declarations, countedDirect, totals);
  }
}

/**
 * @param statement -
 * @param declarations -
 * @param countedDirect -
 * @param totals -
 * @returns
 */
function countStatementExport(statement, declarations, countedDirect, totals) {
  if (ts.isExportAssignment(statement)) {
    addPrimary(totals);
    return;
  }
  if (ts.isExportDeclaration(statement)) {
    countExportDeclaration(statement, declarations, countedDirect, totals);
    return;
  }
  if (!isExported(statement)) return;
  countDirectExport(statement, declarations, countedDirect, totals);
}

/**
 * @param sourceFile -
 * @returns
 */
function primaryInfo(sourceFile) {
  const declarations = collectDeclarations(sourceFile);
  const countedDirect = new Set();
  const totals = { candidates: 0, primary: 0 };
  for (const statement of sourceFile.statements) {
    countStatementExport(statement, declarations, countedDirect, totals);
  }
  return totals;
}

/**
 * @param node -
 * @returns
 */
function listItems(node) {
  if (ts.isCallExpression(node) || ts.isNewExpression(node)) return node.arguments ?? [];
  if (ts.isArrayLiteralExpression(node)) return node.elements;
  if (ts.isObjectLiteralExpression(node)) return node.properties;
  if (ts.isTupleTypeNode(node)) return node.elements;
  return undefined;
}

/**
 * @param node -
 * @returns
 */
function closingToken(node) {
  if (ts.isCallExpression(node) || ts.isNewExpression(node)) return ")";
  if (ts.isArrayLiteralExpression(node) || ts.isTupleTypeNode(node)) return "]";
  return "}";
}

/**
 * @param sourceFile -
 * @param node -
 * @returns
 */
function baseIndent(sourceFile, node) {
  const nodeLine = sourceFile.getLineAndCharacterOfPosition(node.getStart()).line;
  const nodeLineStart = sourceFile.getPositionOfLineAndCharacter(nodeLine, 0);
  return sourceFile.text.slice(nodeLineStart, node.getStart()).match(/^[ \t]*/)?.[0] ?? "";
}

/**
 * @param sourceFile -
 * @param relative -
 * @param items -
 * @returns
 */
function onePerLineProblem(sourceFile, relative, items) {
  for (let index = 1; index < items.length; index++) {
    const previous = sourceFile.getLineAndCharacterOfPosition(items[index - 1].getEnd()).line;
    const current = sourceFile.getLineAndCharacterOfPosition(items[index].getStart()).line;
    if (previous === current) return `${relative}:${current + 1} more than two arguments/items must be one per line`;
  }
  return undefined;
}

/**
 * @param sourceFile -
 * @param relative -
 * @param items -
 * @param itemIndent -
 * @returns
 */
function itemIndentProblem(sourceFile, relative, items, itemIndent) {
  for (const item of items) {
    const line = sourceFile.getLineAndCharacterOfPosition(item.getStart()).line;
    const lineStart = sourceFile.getPositionOfLineAndCharacter(line, 0);
    const prefix = sourceFile.text.slice(lineStart, item.getStart());
    if (prefix.trim() === "" && prefix !== itemIndent) {
      return `${relative}:${line + 1} list item must be indented ${itemIndent.length} spaces`;
    }
  }
  return undefined;
}

/**
 * @param sourceFile -
 * @param relative -
 * @param node -
 * @param indentation -
 * @returns
 */
function closingIndentProblem(sourceFile, relative, node, indentation) {
  const close = sourceFile.text.lastIndexOf(closingToken(node), node.getEnd());
  if (close <= 0) return undefined;
  const line = sourceFile.getLineAndCharacterOfPosition(close).line;
  const lineStart = sourceFile.getPositionOfLineAndCharacter(line, 0);
  const prefix = sourceFile.text.slice(lineStart, close);
  if (prefix.trim() !== "" || prefix === indentation) return undefined;
  return `${relative}:${line + 1} list closing delimiter must be indented ${indentation.length} spaces`;
}

/**
 * @param sourceFile -
 * @param relative -
 * @param node -
 * @param items -
 * @returns
 */
function listLayoutProblems(sourceFile, relative, node, items) {
  const indentation = baseIndent(sourceFile, node);
  const problems = [];
  const onePerLine = onePerLineProblem(sourceFile, relative, items);
  if (onePerLine !== undefined) problems.push(onePerLine);
  const itemIndent = itemIndentProblem(sourceFile, relative, items, `${indentation}  `);
  if (itemIndent !== undefined) problems.push(itemIndent);
  const closingIndent = closingIndentProblem(sourceFile, relative, node, indentation);
  if (closingIndent !== undefined) problems.push(closingIndent);
  return problems;
}

/**
 * @param sourceFile -
 * @param relative -
 * @returns
 */
function layoutProblems(sourceFile, relative) {
  const problems = [];
  /**
   * @param node -
   * @returns
   */
  const visit = (node) => {
    const items = listItems(node);
    if (items !== undefined && items.length > 2) {
      problems.push(...listLayoutProblems(sourceFile, relative, node, items));
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return problems;
}

/**
 * @param specifier -
 * @returns
 */
function importGroup(specifier) {
  if (specifier.startsWith("node:")) return 1;
  if (specifier.startsWith(".")) return 2;
  return 0;
}

/**
 * @param sourceFile -
 * @param relative -
 * @returns
 */
function importProblems(sourceFile, relative) {
  const problems = [];
  const groups = [];
  let seenNonImport = false;
  for (const statement of sourceFile.statements) {
    if (ts.isImportDeclaration(statement)) {
      if (seenNonImport) problems.push(`${relative}:${sourceFile.getLineAndCharacterOfPosition(statement.getStart()).line + 1} import must precede executable statements`);
      groups.push(importGroup(statement.moduleSpecifier.text));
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

const NAMED_FUNCTION_PREDICATES = [
  (node) => ts.isFunctionDeclaration(node) && node.name !== undefined,
  ts.isMethodDeclaration,
  ts.isGetAccessorDeclaration,
  ts.isSetAccessorDeclaration,
  ts.isConstructorDeclaration,
  (node) => ts.isFunctionExpression(node) && node.name !== undefined,
  (node) => ts.isArrowFunction(node) && ts.isVariableDeclaration(node.parent) && ts.isIdentifier(node.parent.name),
];

/**
 * @param node -
 * @returns
 */
function isNamedFunction(node) {
  return NAMED_FUNCTION_PREDICATES.some((predicate) => predicate(node));
}

/**
 * @param node -
 * @param totals -
 * @returns
 */
function collectFunctionMetrics(node, totals) {
  if (!ts.isFunctionLike(node) || isTypeOnly(node)) return;
  totals.functions++;
  totals.complexity += complexity(node);
  if (isNamedFunction(node)) totals.namedFunctions++;
}

/**
 * @param sourceFile -
 * @returns
 */
function functionMetrics(sourceFile) {
  const totals = { functions: 0, namedFunctions: 0, complexity: 0, nestedDeclarations: 0 };
  /**
   * @param node -
   * @returns
   */
  const visit = (node) => {
    collectFunctionMetrics(node, totals);
    if (ts.isFunctionDeclaration(node) && node.parent !== sourceFile) totals.nestedDeclarations++;
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return totals;
}

/**
 * @param relative -
 * @param metrics -
 * @param budget -
 * @returns
 */
function sizeProblems(relative, metrics, budget) {
  const problems = [];
  if (metrics.lines > budget.maxLines) problems.push(`${relative}: ${metrics.lines} lines exceeds ${budget.maxLines}`);
  if (metrics.namedFunctions > budget.maxFunctions) problems.push(`${relative}: ${metrics.namedFunctions} named functions exceeds ${budget.maxFunctions}`);
  if (metrics.complexity > budget.maxComplexity) problems.push(`${relative}: summed complexity ${metrics.complexity} exceeds ${budget.maxComplexity}`);
  if (metrics.exports > budget.maxExports) problems.push(`${relative}: ${metrics.exports} exports exceeds ${budget.maxExports}`);
  return problems;
}

/**
 * @param relative -
 * @param scope -
 * @param state -
 * @returns
 */
function primaryProblems(relative, scope, state) {
  if (scope !== "src" || state.candidates === 0) return [];
  const maxPrimary = relative === "src/tools/gzip.ts" || relative === "src/tools/zip.ts" ? 2 : 1;
  if (state.primary === 0) return [`${relative}: missing primary export`];
  if (state.primary > maxPrimary) return [`${relative}: ${state.primary} primary exports exceeds ${maxPrimary}`];
  return [];
}

/**
 * Analyze one parsed source file for structural standards.
 *
 * @param sourceFile -
 * @param relative -
 * @param config -
 * @public
 * @returns
 */
export function analyzeSource(sourceFile, relative, config) {
  const scope = relative.startsWith("test/") ? "test" : "src";
  const budget = config.budgets[scope];
  const problems = [...importProblems(sourceFile, relative), ...layoutProblems(sourceFile, relative)];
  const totals = functionMetrics(sourceFile);
  const lines = sourceFile.getFullText().split("\n").length;
  const exports = exportCount(sourceFile);
  const primaryState = primaryInfo(sourceFile);
  const metrics = {
    file: relative,
    lines,
    functions: totals.functions,
    namedFunctions: totals.namedFunctions,
    complexity: totals.complexity,
    exports,
    primary: primaryState.primary,
  };
  problems.push(...sizeProblems(relative, metrics, budget), ...primaryProblems(relative, scope, primaryState));
  if (totals.nestedDeclarations > 0) problems.push(`${relative}: ${totals.nestedDeclarations} nested function declaration(s)`);
  return { metrics, problems };
}

/**
 * @param sourceFile -
 * @param node -
 * @returns
 */
function sourceLocation(sourceFile, node) {
  const line = sourceFile.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  return `${path.relative(repoRoot, sourceFile.fileName)}:${line}`;
}

/**
 * @param node -
 * @param where -
 * @returns
 */
function returnTypeProblem(node, where) {
  if (node.type) return undefined;
  if (ts.isConstructorDeclaration(node) || ts.isSetAccessorDeclaration(node)) return undefined;
  return `${where} ${node.name?.getText() ?? "function"} needs an explicit return type`;
}

/**
 * @param sourceFile -
 * @param node -
 * @returns
 */
function parameterProblems(sourceFile, node) {
  if (!ts.isFunctionLike(node)) return [];
  const where = sourceLocation(sourceFile, node);
  const problems = [];
  for (const parameter of node.parameters) {
    if (!parameter.type) problems.push(`${where} parameter ${parameter.name.getText()} needs an explicit type`);
  }
  const returnProblem = returnTypeProblem(node, where);
  if (returnProblem !== undefined) problems.push(returnProblem);
  return problems;
}

/**
 * @param sourceFile -
 * @param node -
 * @returns
 */
function fieldProblems(sourceFile, node) {
  const where = sourceLocation(sourceFile, node);
  const problems = [];
  if (ts.isPropertyDeclaration(node) && !node.type) problems.push(`${where} field ${node.name.getText()} needs an explicit type`);
  if (ts.isCatchClause(node) && node.variable && !node.variable.type) {
    problems.push(`${where} catch binding ${node.variable.name.getText()} needs an explicit type`);
  }
  return problems;
}

/**
 * @param node -
 * @returns
 */
function unwrapParentheses(node) {
  let source = node;
  while (ts.isParenthesizedExpression(source)) source = source.expression;
  return source;
}

/**
 * @param source -
 * @returns
 */
function isTypedLoopSource(source) {
  if (ts.isIdentifier(source)) return true;
  return (
    ts.isPropertyAccessExpression(source) &&
    (ts.isIdentifier(source.expression) || source.expression.kind === ts.SyntaxKind.ThisKeyword)
  );
}

/**
 * @param source -
 * @returns
 */
function asAssertion(source) {
  if (ts.isAsExpression(source) || ts.isTypeAssertionExpression(source)) return source;
  return undefined;
}

/**
 * @param sourceFile -
 * @param expression -
 * @returns
 */
function isUnknownAssertion(sourceFile, expression) {
  const inner = unwrapParentheses(expression);
  return ts.isAsExpression(inner) && inner.type.getText(sourceFile).trim() === "unknown";
}

/**
 * @param sourceFile -
 * @param source -
 * @returns
 */
function isNarrowIterableAssertion(sourceFile, source) {
  const asserted = asAssertion(source);
  if (asserted === undefined) return false;
  const typeText = asserted.type.getText(sourceFile).replaceAll(/\s+/g, " ").trim();
  if (!/^(?:readonly )?(?:Async)?Iterable</.test(typeText)) return false;
  return !isUnknownAssertion(sourceFile, asserted.expression);
}

/**
 * @param sourceFile -
 * @param node -
 * @param expression -
 * @returns
 */
function loopSourceProblems(sourceFile, node, expression) {
  const source = unwrapParentheses(expression);
  if (isTypedLoopSource(source) || isNarrowIterableAssertion(sourceFile, source)) return [];
  return [`${sourceLocation(sourceFile, node)} loop source needs a typed identifier or a narrow Iterable/AsyncIterable assertion`];
}

/**
 * @param sourceFile -
 * @param node -
 * @returns
 */
function bindingProblems(sourceFile, node) {
  if (!ts.isVariableDeclaration(node) || node.type) return [];
  const container = node.parent.parent;
  if (ts.isForOfStatement(container) || ts.isForInStatement(container)) {
    return loopSourceProblems(sourceFile, node, container.expression);
  }
  return [`${sourceLocation(sourceFile, node)} binding ${node.name.getText()} needs an explicit type`];
}

/**
 * @param sourceFile -
 * @param node -
 * @returns
 */
function annotationProblems(sourceFile, node) {
  return [
    ...parameterProblems(sourceFile, node),
    ...fieldProblems(sourceFile, node),
    ...bindingProblems(sourceFile, node),
  ];
}

/**
 * @param file -
 * @param text -
 * @public
 * @returns
 */
export function collectAnnotationProblems(file, text) {
  const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const problems = [];
  /**
   * @param node -
   * @returns
   */
  const visit = (node) => {
    problems.push(...annotationProblems(sourceFile, node));
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return problems;
}

/**
 * @param files -
 * @returns
 */
function assertSourceFiles(files) {
  if (!files.some((file) => file.startsWith(path.join(repoRoot, "src") + path.sep))) {
    throw new Error("standards check: no src TypeScript files discovered");
  }
}

/**
 * @param entries -
 * @param config -
 * @returns
 */
function analyzeEntries(entries, config) {
  const problems = [];
  const metrics = [];
  for (const { file, text } of entries) {
    const relative = path.relative(repoRoot, file).split(path.sep).join("/");
    const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const result = analyzeSource(sourceFile, relative, config);
    metrics.push(result.metrics);
    problems.push(...result.problems, ...collectAnnotationProblems(file, text));
  }
  return { problems, metrics };
}

/**
 * @param metrics -
 * @returns
 */
function countDirectories(metrics) {
  const directories = new Map();
  for (const entry of metrics) {
    const directory = path.dirname(entry.file);
    directories.set(directory, (directories.get(directory) ?? 0) + 1);
  }
  return directories;
}

/**
 * @param directories -
 * @param config -
 * @returns
 */
function directoryProblems(directories, config) {
  const problems = [];
  for (const [directory, count] of directories) {
    const budget = config.directories[directory] ?? 20;
    if (count > budget) problems.push(`${directory}: ${count} TypeScript files exceeds ${budget}`);
  }
  return problems;
}

/**
 * @param problems -
 * @returns
 */
function report(problems) {
  if (problems.length === 0) {
    console.log("TypeScript standards checks passed.");
    return;
  }
  for (const problem of problems) console.error(problem);
  console.error(`${problems.length} standards violation(s).`);
  process.exitCode = 1;
}

/** @returns */
async function main() {
  const rawConfig = JSON.parse(await readFile(configPath, "utf8"));
  const config = validateConfig(rawConfig);
  const files = await collectTypeScriptFiles(sourceRoots);
  files.push(...sourceFiles);
  assertSourceFiles(files);
  const entries = await readTypeScriptFiles(files);
  const { problems, metrics } = analyzeEntries(entries, config);
  const directories = countDirectories(metrics);
  problems.push(...directoryProblems(directories, config));
  if (reportOnly) {
    console.log(JSON.stringify({ metrics: [...metrics].sort((a, b) => b.lines - a.lines), directories: [...directories] }, null, 2));
    return;
  }
  report(problems);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
