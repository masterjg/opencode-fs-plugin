/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

/* eslint-disable complexity -- the checker is a single-pass validator */

import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sourceRoot = path.join(repoRoot, "src");
const ioLimit = 32;

/** @param {readonly T[]} items @param {number} limit @param {(item: T) => Promise<R>} mapper @returns {Promise<R[]>} @template T, R */
async function mapLimit(items, limit, mapper) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    for (;;) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await mapper(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return results;
}

/** @param {string} directory @returns {Promise<string[]>} */
async function collectTypeScriptFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await mapLimit(entries, ioLimit, async (entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return collectTypeScriptFiles(file);
    return file.endsWith(".ts") ? [file] : [];
  });
  return files.flat();
}

/** @param {string} value @returns {string} */
function canonicalType(value) {
  let text = value.replaceAll(/\s+/g, " ").trim();
  for (;;) {
    const changed = text
      .replace(/^\((.*)\)$/s, "$1")
      .replace(/^Array<(.*)>$/s, "$1[]")
      .replace(/^ReadonlyArray<(.*)>$/s, "readonly $1[]")
      .replace(/^Promise<(.*)>$/s, "Promise<$1>");
    if (changed === text) break;
    text = changed;
  }
  const union = text.split("|").map((part) => part.trim()).filter(Boolean);
  if (union.length > 1) text = [...new Set(union)].sort().join(" | ");
  return text;
}

/** @param {string} value @returns {string} */
function optionalBase(value) {
  const canonical = canonicalType(value);
  return canonical.replaceAll(/(^| \| )undefined($| \| )/g, " ").replaceAll(/\s+/g, " ").trim();
}

/** @param {ts.BindingName} name @param {Set<string>} names */
function collectBindingNames(name, names) {
  if (ts.isIdentifier(name)) {
    names.add(name.text);
    return;
  }
  for (const element of name.elements) {
    if (!ts.isOmittedExpression(element)) collectBindingNames(element.name, names);
  }
}

/** @param {ts.Node} tag @returns {string} */
function tagType(tag) {
  if (!tag.typeExpression) return "";
  return tag.typeExpression.type.getText().replaceAll(/\s+/g, " ").trim();
}

/** @param {ts.TypeNode | undefined} type @param {string[]} parts @returns {string | undefined} */
function propertyType(type, parts) {
  let current = type;
  for (const part of parts) {
    if (current === undefined || !ts.isTypeLiteralNode(current)) return undefined;
    const property = current.members.find(
      (member) => ts.isPropertySignature(member) && member.name?.getText() === part,
    );
    current = property?.type;
  }
  return current?.getText();
}

/**
 * Check the JSDoc tags on one parsed function-like node.
 *
 * @param {ts.SourceFile} sourceFile
 * @param {ts.SignatureDeclaration} node
 * @returns {string[]}
 */
export function checkJSDocNode(sourceFile, node) {
  const docs = ts.getJSDocCommentsAndTags(node).filter((entry) => ts.isJSDoc(entry));
  if (docs.length === 0) return [];
  const names = new Set();
  for (const parameter of node.parameters) collectBindingNames(parameter.name, names);
  const parameters = new Map();
  const bindingParameters = new Map();
  for (const parameter of node.parameters) {
    if (ts.isIdentifier(parameter.name)) parameters.set(parameter.name.text, parameter);
    else {
      const bound = new Set();
      collectBindingNames(parameter.name, bound);
      for (const name of bound) bindingParameters.set(name, parameter);
    }
  }
  const documented = new Set();
  const problems = [];
  const where = (position) =>
    `${path.relative(repoRoot, sourceFile.fileName)}:${sourceFile.getLineAndCharacterOfPosition(position).line + 1}`;
  for (const tag of ts.getJSDocTags(node)) {
    if (ts.isJSDocParameterTag(tag)) {
      const rawName = tag.name.getText().replaceAll(/^\[|\]$/g, "");
      const root = rawName.split(".")[0];
      documented.add(root);
      if (!names.has(root)) {
        problems.push(`${where(tag.pos)} @param ${rawName} does not name a parameter`);
        continue;
      }
      const type = tagType(tag);
      if (type === "") {
        problems.push(`${where(tag.pos)} @param ${rawName} has no visible type`);
        continue;
      }
      const parameter = parameters.get(root) ?? bindingParameters.get(root);
      if (parameter === undefined) continue;
      if (parameter.type === undefined) {
        problems.push(`${where(tag.pos)} @param ${rawName} has no TypeScript annotation`);
        continue;
      }
      const nested = rawName.split(".");
      const expectedText = nested.length > 1 && !ts.isIdentifier(parameter.name)
        ? propertyType(parameter.type, nested) ?? parameter.type.getText()
        : parameter.type.getText();
      const expected = parameter.dotDotDotToken
        ? canonicalType(expectedText).replace(/\[\]$/, "")
        : tag.name.getText().startsWith("[")
          ? optionalBase(expectedText)
          : canonicalType(expectedText);
      const actual = tag.name.getText().startsWith("[") || type.startsWith("...")
        ? optionalBase(type.replace(/^\.\.\./, ""))
        : canonicalType(type);
      if (actual !== expected) {
        problems.push(`${where(tag.pos)} @param ${rawName}: JSDoc {${type}} != TypeScript {${expectedText}}`);
      }
    }
    if (ts.isJSDocReturnTag(tag)) {
      const type = tagType(tag);
      if (type === "") {
        problems.push(`${where(tag.pos)} @returns has no visible type`);
        continue;
      }
      if (node.type === undefined) {
        problems.push(`${where(tag.pos)} @returns has no TypeScript annotation`);
        continue;
      }
      const expected = canonicalType(node.type.getText());
      const actual = canonicalType(type);
      if (actual !== expected) {
        problems.push(`${where(tag.pos)} @returns: JSDoc {${type}} != TypeScript {${node.type.getText()}}`);
      }
    }
  }
  for (const name of names) {
    if (!documented.has(name)) {
      problems.push(`${where(node.getStart())} missing @param ${name}`);
    }
  }
  return problems;
}

/** @param {ts.SourceFile} sourceFile @returns {string[]} */
export function checkJSDocSource(sourceFile) {
  const problems = [];
  const visit = (node) => {
    if (ts.isFunctionLike(node) && !ts.isMethodSignature(node) && !ts.isCallSignatureDeclaration(node) && !ts.isFunctionTypeNode(node) && !ts.isConstructorTypeNode(node) && !ts.isConstructSignatureDeclaration(node) && !ts.isIndexSignatureDeclaration(node)) {
      problems.push(...checkJSDocNode(sourceFile, node));
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return problems;
}

async function main() {
  const files = await collectTypeScriptFiles(sourceRoot);
  if (files.length === 0) {
    throw new Error("JSDoc check: no src TypeScript files discovered");
  }
  const entries = await mapLimit(files, ioLimit, async (file) => ({
    file,
    text: await readFile(file, "utf8"),
  }));
  const problems = [];
  for (const { file, text } of entries) {
    const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    problems.push(...checkJSDocSource(sourceFile));
  }
  if (problems.length > 0) {
    for (const problem of problems) console.error(problem);
    console.error(`${problems.length} JSDoc type mismatch(es).`);
    process.exitCode = 1;
    return;
  }
  console.log("JSDoc types match the TypeScript signatures.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
