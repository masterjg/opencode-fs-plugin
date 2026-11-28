/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sourceRoot = path.join(repoRoot, "src");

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

/** @param {string} value @returns {string} */
function normalize(value) {
  return value.replaceAll(/\s+/g, " ").trim();
}

/** @param {string} value @returns {string} */
function normalizeRest(value) {
  return value.replace(/^\.\.\./, "").replace(/\[\]$/, "");
}

/** @param {ts.Node} node @returns {string} */
function declaredTypeText(node, fallback, checker) {
  if (node) return normalize(node.getText());
  return normalize(
    checker.typeToString(checker.getTypeAtLocation(fallback), fallback, ts.TypeFormatFlags.NoTruncation),
  );
}

const files = collectTypeScriptFiles(sourceRoot);
const config = ts.readConfigFile(path.join(repoRoot, "tsconfig.json"), ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, repoRoot);
const program = ts.createProgram(files, parsed.options);
const checker = program.getTypeChecker();
const problems = [];

/** @param {ts.SourceFile} sourceFile @param {string} text @param {ts.Node} node */
function checkFunction(sourceFile, text, node) {
  const docs = ts.getJSDocCommentsAndTags(node).filter((entry) => ts.isJSDoc(entry));
  if (docs.length === 0) return;
  const parameters = new Map();
  for (const parameter of node.parameters ?? []) {
    if (!ts.isIdentifier(parameter.name)) continue;
    parameters.set(parameter.name.text, parameter);
  }
  for (const tag of ts.getJSDocTags(node)) {
    if (ts.isJSDocParameterTag(tag)) {
      const parameter = parameters.get(tag.name.getText().replaceAll(/^\[|\]$/g, ""));
      if (!parameter || !tag.typeExpression) continue;
      const tagType = normalize(tag.typeExpression.type.getText());
      const expected = declaredTypeText(parameter.type, parameter, checker);
      const actual = tagType.startsWith("...") ? normalizeRest(tagType) : tagType;
      const wanted = parameter.dotDotDotToken ? normalizeRest(expected) : expected;
      if (actual !== wanted) {
        problems.push(
          `${path.relative(repoRoot, sourceFile.fileName)}:${sourceFile.getLineAndCharacterOfPosition(tag.pos).line + 1} @param ${tag.name.getText()}: JSDoc {${tagType}} != TypeScript {${expected}}`,
        );
      }
    }
    if (ts.isJSDocReturnTag(tag) && tag.typeExpression) {
      if (ts.isConstructorDeclaration(node)) continue;
      const signature = checker.getSignatureFromDeclaration(node);
      const expected = node.type
        ? normalize(node.type.getText())
        : normalize(checker.typeToString(signature.getReturnType(), node, ts.TypeFormatFlags.NoTruncation));
      const tagType = normalize(tag.typeExpression.type.getText());
      if (tagType !== expected) {
        problems.push(
          `${path.relative(repoRoot, sourceFile.fileName)}:${sourceFile.getLineAndCharacterOfPosition(tag.pos).line + 1} @returns: JSDoc {${tagType}} != TypeScript {${expected}}`,
        );
      }
    }
  }
}

for (const sourceFile of program.getSourceFiles()) {
  if (sourceFile.isDeclarationFile) continue;
  if (!sourceFile.fileName.startsWith(sourceRoot + path.sep)) continue;
  const text = sourceFile.getFullText();
  const visit = (node) => {
    if (ts.isFunctionLike(node)) checkFunction(sourceFile, text, node);
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
}

if (problems.length > 0) {
  for (const problem of problems) console.error(problem);
  console.error(`${problems.length} JSDoc type mismatch(es).`);
  process.exitCode = 1;
} else {
  console.log("JSDoc types match the TypeScript signatures.");
}
