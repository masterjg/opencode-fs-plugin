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
const sourceRoot = path.join(repoRoot, "src");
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

/**
 * Split a top-level separator while respecting (), [], {}, <>, and quotes.
 * This is the supported grammar: TypeScript type text with balanced brackets.
 *
 * @param {string} text
 * @param {string} separator
 * @returns {string[]}
 */
function splitTopLevel(text, separator) {
  const parts = [];
  let depth = 0;
  let start = 0;
  let quote = "";
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quote !== "") {
      if (char === quote && text[index - 1] !== "\\") quote = "";
      continue;
    }
    if (char === '"' || char === "'" || char === "`") quote = char;
    else if ("([{<".includes(char)) depth++;
    else if (")]}>".includes(char)) depth--;
    else if (char === separator && depth === 0) {
      parts.push(text.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

/** @param {string} value @returns {string} */
function canonicalType(value) {
  let text = value.replaceAll(/\s+/g, " ").trim();
  while (text.startsWith("(") && text.endsWith(")")) text = text.slice(1, -1).trim();
  const array = /^Array<(.+)>$/.exec(text);
  if (array) text = `${array[1].trim()}[]`;
  const readonlyArray = /^ReadonlyArray<(.+)>$/.exec(text);
  if (readonlyArray) text = `readonly ${readonlyArray[1].trim()}[]`;
  const union = splitTopLevel(text, "|").map((part) => part.trim()).filter((part) => part.length > 0);
  if (union.length > 1) return [...new Set(union)].sort().join(" | ");
  return text;
}

/** @param {string} value @returns {string} */
function optionalBase(value) {
  const union = splitTopLevel(canonicalType(value), "|").map((part) => part.trim());
  return union.filter((part) => part !== "undefined").join(" | ");
}

/** @param {string} value @returns {string | undefined} */
function elementType(value) {
  const canonical = canonicalType(value);
  if (canonical.endsWith("[]")) return canonical.slice(0, -2).trim();
  const array = /^Array<(.+)>$/.exec(canonical);
  return array?.[1].trim();
}

/** @param {string} text @returns {boolean} */
function validTypeText(text) {
  const source = ts.createSourceFile("type.ts", `type __T = ${text};`, ts.ScriptTarget.Latest, true);
  return source.parseDiagnostics.length === 0;
}

/**
 * @param {ts.BindingName} name
 * @param {string[]} prefix
 * @param {boolean} optional
 * @param {Map<string, { path: string[], optional: boolean }>} paths
 */
function collectBindingPaths(name, prefix, optional, paths) {
  if (ts.isIdentifier(name)) {
    paths.set(name.text, { path: prefix, optional });
    return;
  }
  const indexed = ts.isArrayBindingPattern(name);
  for (const [index, element] of name.elements.entries()) {
    if (ts.isOmittedExpression(element)) continue;
    const property = indexed ? undefined : element.propertyName ?? (ts.isIdentifier(element.name) ? element.name : undefined);
    const pathPart = indexed ? String(index) : property?.getText().replaceAll(/^["']|["']$/g, "");
    collectBindingPaths(
      element.name,
      pathPart === undefined ? prefix : [...prefix, pathPart],
      optional || element.initializer !== undefined,
      paths,
    );
  }
}

/** @param {ts.SourceFile} sourceFile @returns {Map<string, ts.InterfaceDeclaration | ts.TypeAliasDeclaration>} */
function collectTypeDeclarations(sourceFile) {
  const declarations = new Map();
  const visit = (node) => {
    if ((ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) && node.name) {
      declarations.set(node.name.text, node);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return declarations;
}

/**
 * Resolve a type reference through local interfaces and aliases.
 *
 * @param {ts.TypeNode} type
 * @param {Map<string, ts.InterfaceDeclaration | ts.TypeAliasDeclaration>} declarations
 * @param {Set<string>} seen
 * @returns {ts.NodeArray<ts.TypeElement> | ts.TupleTypeNode | undefined}
 */
function typeMembers(type, declarations, seen) {
  if (ts.isTypeLiteralNode(type)) return type.members;
  if (ts.isTupleTypeNode(type)) return type;
  if (!ts.isTypeReferenceNode(type)) return undefined;
  const name = type.typeName.getText().split(".").at(-1);
  if (seen.has(name)) return undefined;
  const declaration = declarations.get(name);
  if (declaration === undefined) return undefined;
  if (ts.isInterfaceDeclaration(declaration)) return declaration.members;
  seen.add(name);
  return typeMembers(declaration.type, declarations, seen);
}

/**
 * Resolve the type and optionality of a nested property path.
 *
 * @param {ts.TypeNode | undefined} type
 * @param {string[]} parts
 * @param {Map<string, ts.InterfaceDeclaration | ts.TypeAliasDeclaration>} declarations
 * @returns {{ text: string, optional: boolean } | undefined}
 */
function propertyInfo(type, parts, declarations) {
  let current = type;
  let optional = false;
  for (const part of parts) {
    if (current === undefined) return undefined;
    const members = typeMembers(current, declarations, new Set());
    if (members === undefined) return undefined;
    if (ts.isTupleTypeNode(members)) {
      const element = members.elements[Number(part)];
      current = element === undefined ? undefined : ts.isNamedTupleMember(element) ? element.type : element;
      optional = false;
      continue;
    }
    const property = members.find(
      (member) => ts.isPropertySignature(member) && member.name?.getText().replaceAll(/^["']|["']$/g, "") === part,
    );
    current = property?.type;
    optional = property?.questionToken !== undefined;
  }
  return current === undefined ? undefined : { text: current.getText(), optional };
}

/** @param {ts.Node} tag @returns {string} */
function tagType(tag) {
  if (!tag.typeExpression) return "";
  return tag.typeExpression.type.getText().replaceAll(/\s+/g, " ").trim();
}

/**
 * Check the JSDoc tags on one parsed function-like node.
 *
 * @param {ts.SourceFile} sourceFile
 * @param {ts.SignatureDeclaration} node
 * @param {Map<string, ts.InterfaceDeclaration | ts.TypeAliasDeclaration>} declarations
 * @returns {string[]}
 */
export function checkJSDocNode(sourceFile, node, declarations) {
  const docs = ts.getJSDocCommentsAndTags(node).filter((entry) => ts.isJSDoc(entry));
  if (docs.length === 0) return [];
  const bindings = new Map();
  for (const parameter of node.parameters) {
    const parameterOptional = parameter.questionToken !== undefined || parameter.initializer !== undefined;
    if (ts.isIdentifier(parameter.name)) {
      bindings.set(parameter.name.text, { parameter, path: undefined, optional: parameterOptional });
    } else {
      const paths = new Map();
      collectBindingPaths(parameter.name, [], parameterOptional, paths);
      for (const [name, binding] of paths) bindings.set(name, { parameter, path: binding.path, optional: binding.optional });
    }
  }
  const documented = new Set();
  const problems = [];
  const where = (position) =>
    `${path.relative(repoRoot, sourceFile.fileName)}:${sourceFile.getLineAndCharacterOfPosition(position).line + 1}`;
  let hasReturnTag = false;
  for (const tag of ts.getJSDocTags(node)) {
    if (ts.isJSDocParameterTag(tag)) {
      const bracketed = tag.isBracketed === true;
      const rawName = tag.name.getText().replaceAll(/^\[|\]$/g, "");
      const parts = rawName.split(".");
      const root = parts[0];
      const binding = bindings.get(root);
      documented.add(root);
      if (binding === undefined) {
        problems.push(`${where(tag.pos)} @param ${rawName} does not name a parameter`);
        continue;
      }
      const { parameter, path: bindingPath, optional: bindingOptional } = binding;
      const nested = bindingPath === undefined ? parts.slice(1) : [...bindingPath, ...parts.slice(1)];
      const property = nested.length === 0 ? undefined : propertyInfo(parameter.type, nested, declarations);
      const optional = bindingOptional || property?.optional === true;
      if (optional !== bracketed) {
        problems.push(`${where(tag.pos)} @param ${rawName} must ${optional ? "use [name]" : "not use [name]"}`);
      }
      const type = tagType(tag);
      if (type === "") {
        problems.push(`${where(tag.pos)} @param ${rawName} has no visible type`);
        continue;
      }
      if (parameter.dotDotDotToken && !type.startsWith("...")) {
        problems.push(`${where(tag.pos)} @param ${rawName} must use a rest type {...Type}`);
        continue;
      }
      if (!parameter.dotDotDotToken && type.startsWith("...")) {
        problems.push(`${where(tag.pos)} @param ${rawName} must not use a rest type`);
        continue;
      }
      if (parameter.type === undefined) {
        problems.push(`${where(tag.pos)} @param ${rawName} has no TypeScript annotation`);
        continue;
      }
      const expectedText = nested.length === 0
        ? parameter.type.getText().replaceAll(/\s+/g, " ").trim()
        : property?.text;
      if (expectedText === undefined) {
        problems.push(`${where(tag.pos)} @param ${rawName} has no resolvable TypeScript property type`);
        continue;
      }
      const expected = parameter.dotDotDotToken
        ? elementType(expectedText)
        : optional
          ? optionalBase(expectedText)
          : canonicalType(expectedText);
      if (expected === undefined) {
        problems.push(`${where(tag.pos)} @param ${rawName} has an unsupported array type`);
        continue;
      }
      const actual = parameter.dotDotDotToken || type.startsWith("...")
        ? elementType(type.replace(/^\.\.\./, ""))
        : optional
          ? optionalBase(type)
          : canonicalType(type);
      if (actual === undefined || !validTypeText(parameter.dotDotDotToken ? `${actual}[]` : actual)) {
        problems.push(`${where(tag.pos)} @param ${rawName} has an unsupported type grammar`);
        continue;
      }
      if (actual !== expected) {
        problems.push(`${where(tag.pos)} @param ${rawName}: JSDoc {${type}} != TypeScript {${expectedText}}`);
      }
    }
    if (ts.isJSDocReturnTag(tag)) {
      hasReturnTag = true;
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
      if (!validTypeText(actual)) {
        problems.push(`${where(tag.pos)} @returns has an unsupported type grammar`);
        continue;
      }
      if (actual !== expected) {
        problems.push(`${where(tag.pos)} @returns: JSDoc {${type}} != TypeScript {${node.type.getText()}}`);
      }
    }
  }
  for (const name of bindings.keys()) {
    if (!documented.has(name)) problems.push(`${where(node.getStart())} missing @param ${name}`);
  }
  if (!ts.isConstructorDeclaration(node) && node.type) {
    const normalized = node.type.getText().replaceAll(/\s+/g, " ").trim();
    if (!hasReturnTag && normalized !== "void" && normalized !== "undefined" && normalized !== "never") {
      problems.push(`${where(node.getStart())} missing @returns`);
    }
  }
  return problems;
}

/** @param {ts.SourceFile} sourceFile @returns {string[]} */
export function checkJSDocSource(sourceFile) {
  const problems = [];
  const declarations = collectTypeDeclarations(sourceFile);
  const where = (position) =>
    `${path.relative(repoRoot, sourceFile.fileName)}:${sourceFile.getLineAndCharacterOfPosition(position).line + 1}`;
  const hasDoc = (node) => ts.getJSDocCommentsAndTags(node).some((entry) => ts.isJSDoc(entry));
  const isExported = (node) =>
    node.modifiers?.some(
      (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword || modifier.kind === ts.SyntaxKind.DefaultKeyword,
    ) === true;
  const missingDoc = (node, label) => problems.push(`${where(node.getStart())} missing JSDoc for ${label}`);
  const visit = (node) => {
    if (
      ts.isFunctionLike(node) &&
      !ts.isMethodSignature(node) &&
      !ts.isCallSignatureDeclaration(node) &&
      !ts.isFunctionTypeNode(node) &&
      !ts.isConstructorTypeNode(node) &&
      !ts.isConstructSignatureDeclaration(node) &&
      !ts.isIndexSignatureDeclaration(node)
    ) {
      problems.push(...checkJSDocNode(sourceFile, node, declarations));
    }
    ts.forEachChild(node, visit);
  };
  for (const statement of sourceFile.statements) {
    if (ts.isFunctionDeclaration(statement) && isExported(statement) && !hasDoc(statement)) {
      missingDoc(statement, `exported function ${statement.name?.text ?? "default"}`);
    }
    if (ts.isClassDeclaration(statement)) {
      if (isExported(statement) && !hasDoc(statement)) missingDoc(statement, `exported class ${statement.name?.text ?? "default"}`);
      for (const member of statement.members) {
        const isPublic =
          member.modifiers?.some(
            (modifier) => modifier.kind === ts.SyntaxKind.PrivateKeyword || modifier.kind === ts.SyntaxKind.ProtectedKeyword,
          ) !== true;
        const isPropertyArrow =
          ts.isPropertyDeclaration(member) &&
          member.initializer !== undefined &&
          (ts.isArrowFunction(member.initializer) || ts.isFunctionExpression(member.initializer));
        if (
          isPublic &&
          (ts.isMethodDeclaration(member) || ts.isGetAccessorDeclaration(member) || ts.isSetAccessorDeclaration(member) || isPropertyArrow) &&
          !hasDoc(member)
        ) {
          missingDoc(member, `public method ${member.name.getText()}`);
        }
      }
    }
    if (ts.isVariableStatement(statement) && isExported(statement) && !hasDoc(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (
          declaration.initializer &&
          (ts.isArrowFunction(declaration.initializer) || ts.isFunctionExpression(declaration.initializer))
        ) {
          missingDoc(statement, `exported function ${declaration.name.getText()}`);
        }
      }
    }
    if (ts.isExportAssignment(statement) && !hasDoc(statement)) missingDoc(statement, "default export");
  }
  visit(sourceFile);
  return problems;
}

async function main() {
  const files = await collectTypeScriptFiles([sourceRoot]);
  if (files.length === 0) throw new Error("JSDoc check: no src TypeScript files discovered");
  const entries = await readTypeScriptFiles(files);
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
