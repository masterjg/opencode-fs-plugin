import { readFile, readdir } from "node:fs/promises";
import * as os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sourceRoots = [path.join(repoRoot, "src"), path.join(repoRoot, "test")];
const sourceFiles = [path.join(repoRoot, "vitest.config.ts"), path.join(repoRoot, "knip.config.ts")];
const ioLimit = Math.max(1, os.availableParallelism());

/**
 * @param {readonly string[]} roots
 * @returns {Promise<string[]>}
 */
async function collectTypeScriptFiles(roots) {
  const directories = [...roots];
  const files = [];
  await new Promise((resolve, reject) => {
    let active = 0;
    /** @returns {void} */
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
 * @param {readonly string[]} files
 * @returns {Promise<Array<{ file: string, text: string }>>}
 */
async function readTypeScriptFiles(files) {
  const results = new Array(files.length);
  let next = 0;
  /** @returns {Promise<void>} */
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

const QUOTE_CHARS = "\"'`";
const OPENING_BRACKETS = "([{<";
const CLOSING_BRACKETS = ")]}>";

/**
 * @param {{ quote: string }} state
 * @param {string} char
 * @param {string} previous
 * @returns {void}
 */
function updateQuote(state, char, previous) {
  if (char === state.quote && previous !== "\\") state.quote = "";
}

/**
 * @param {{ depth: number }} state
 * @param {string} char
 * @returns {void}
 */
function updateDepth(state, char) {
  if (OPENING_BRACKETS.includes(char)) state.depth++;
  else if (CLOSING_BRACKETS.includes(char)) state.depth--;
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
  const state = { depth: 0, start: 0, quote: "" };
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (state.quote !== "") {
      updateQuote(state, char, text[index - 1]);
      continue;
    }
    if (QUOTE_CHARS.includes(char)) {
      state.quote = char;
      continue;
    }
    updateDepth(state, char);
    if (char === separator && state.depth === 0) {
      parts.push(text.slice(state.start, index));
      state.start = index + 1;
    }
  }
  parts.push(text.slice(state.start));
  return parts;
}

/**
 * @param {string} value
 * @returns {string}
 */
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

/**
 * @param {string} value
 * @returns {string}
 */
function optionalBase(value) {
  const union = splitTopLevel(canonicalType(value), "|").map((part) => part.trim());
  return union.filter((part) => part !== "undefined").join(" | ");
}

/**
 * @param {string} value
 * @returns {string | undefined}
 */
function elementType(value) {
  const canonical = canonicalType(value);
  if (canonical.endsWith("[]")) return canonical.slice(0, -2).trim();
  const array = /^Array<(.+)>$/.exec(canonical);
  return array?.[1].trim();
}

/**
 * @param {string} text
 * @returns {boolean}
 */
function validTypeText(text) {
  const source = ts.createSourceFile("type.ts", `type __T = ${text};`, ts.ScriptTarget.Latest, true);
  return source.parseDiagnostics.length === 0;
}

/**
 * @param {ts.BindingElement} element
 * @param {boolean} indexed
 * @param {number} index
 * @returns {string | undefined}
 */
function elementPath(element, indexed, index) {
  if (indexed) return String(index);
  const property = element.propertyName ?? (ts.isIdentifier(element.name) ? element.name : undefined);
  return property?.getText().replaceAll(/^["']|["']$/g, "");
}

/**
 * @param {ts.BindingElement} element
 * @param {boolean} indexed
 * @param {number} index
 * @param {string[]} prefix
 * @returns {string[]}
 */
function elementBindingPath(element, indexed, index, prefix) {
  const part = elementPath(element, indexed, index);
  return part === undefined ? prefix : [...prefix, part];
}

/**
 * @param {ts.BindingName} name
 * @param {string[]} prefix
 * @param {boolean} optional
 * @param {Map<string, { path: string[], optional: boolean }>} paths
 * @returns {void}
 */
function collectBindingPaths(name, prefix, optional, paths) {
  if (ts.isIdentifier(name)) {
    paths.set(name.text, { path: prefix, optional });
    return;
  }
  const indexed = ts.isArrayBindingPattern(name);
  for (const [index, element] of name.elements.entries()) {
    if (ts.isOmittedExpression(element)) continue;
    collectBindingPaths(
      element.name,
      elementBindingPath(element, indexed, index, prefix),
      optional || element.initializer !== undefined,
      paths,
    );
  }
}

/**
 * @param {ts.SourceFile} sourceFile
 * @returns {Map<string, ts.InterfaceDeclaration | ts.TypeAliasDeclaration>}
 */
function collectTypeDeclarations(sourceFile) {
  const declarations = new Map();
  /**
   * @param {ts.Node} node
   * @returns {void}
   */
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
 * @param {ts.TupleTypeNode} members
 * @param {string} part
 * @returns {ts.TypeNode | undefined}
 */
function tupleElementType(members, part) {
  const element = members.elements[Number(part)];
  if (element === undefined) return undefined;
  return ts.isNamedTupleMember(element) ? element.type : element;
}

/**
 * @param {ts.NodeArray<ts.TypeElement>} members
 * @param {string} part
 * @returns {ts.PropertySignature | undefined}
 */
function propertySignature(members, part) {
  return members.find(
    (member) => ts.isPropertySignature(member) && member.name?.getText().replaceAll(/^["']|["']$/g, "") === part,
  );
}

/**
 * @param {ts.NodeArray<ts.TypeElement>} members
 * @param {string} part
 * @returns {{ type: ts.TypeNode | undefined, optional: boolean }}
 */
function memberInfo(members, part) {
  const property = propertySignature(members, part);
  return {
    type: property === undefined ? undefined : property.type,
    optional: property !== undefined && property.questionToken !== undefined,
  };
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
      current = tupleElementType(members, part);
      optional = false;
      continue;
    }
    const member = memberInfo(members, part);
    current = member.type;
    optional = member.optional;
  }
  return current === undefined ? undefined : { text: current.getText(), optional };
}

/**
 * @param {ts.Node} tag
 * @returns {string}
 */
function tagType(tag) {
  if (!tag.typeExpression) return "";
  return tag.typeExpression.type.getText().replaceAll(/\s+/g, " ").trim();
}

/**
 * @param {ts.SourceFile} sourceFile
 * @param {number} position
 * @returns {string}
 */
function docLocation(sourceFile, position) {
  return `${path.relative(repoRoot, sourceFile.fileName)}:${sourceFile.getLineAndCharacterOfPosition(position).line + 1}`;
}

/**
 * @param {ts.SignatureDeclaration} node
 * @returns {Map<string, { parameter: ts.ParameterDeclaration, path: string[] | undefined, optional: boolean }>}
 */
function collectBindings(node) {
  const bindings = new Map();
  for (const parameter of node.parameters) {
    const parameterOptional = parameter.questionToken !== undefined || parameter.initializer !== undefined;
    if (ts.isIdentifier(parameter.name)) {
      bindings.set(parameter.name.text, { parameter, path: undefined, optional: parameterOptional });
    } else {
      const paths = new Map();
      collectBindingPaths(parameter.name, [], parameterOptional, paths);
      for (const [name, binding] of paths) {
        bindings.set(name, { parameter, path: binding.path, optional: binding.optional });
      }
    }
  }
  return bindings;
}

/**
 * @param {{ parameter: ts.ParameterDeclaration, path: string[] | undefined, optional: boolean }} binding
 * @param {string} rawName
 * @param {Map<string, ts.InterfaceDeclaration | ts.TypeAliasDeclaration>} declarations
 * @returns {{ parameter: ts.ParameterDeclaration, nested: string[], property: { text: string, optional: boolean } | undefined, optional: boolean }}
 */
function paramTypeInfo(binding, rawName, declarations) {
  const parts = rawName.split(".");
  const nested = binding.path === undefined ? parts.slice(1) : [...binding.path, ...parts.slice(1)];
  const property = nested.length === 0 ? undefined : propertyInfo(binding.parameter.type, nested, declarations);
  const optional = binding.optional || property?.optional === true;
  return { parameter: binding.parameter, nested, property, optional };
}

/**
 * @param {string} where
 * @param {string} rawName
 * @param {ts.ParameterDeclaration} parameter
 * @param {string} type
 * @returns {string | undefined}
 */
function restTypeProblem(where, rawName, parameter, type) {
  if (parameter.dotDotDotToken && !type.startsWith("...")) return `${where} @param ${rawName} must use a rest type {...Type}`;
  if (!parameter.dotDotDotToken && type.startsWith("...")) return `${where} @param ${rawName} must not use a rest type`;
  return undefined;
}

/**
 * @param {ts.SourceFile} sourceFile
 * @param {ts.ParameterDeclaration} parameter
 * @param {boolean} optional
 * @param {ts.TypeNode | undefined} property
 * @param {string[]} nested
 * @returns {{ text: string | undefined, type: string | undefined, error: string | undefined }}
 */
function expectedParamType(sourceFile, parameter, optional, property, nested) {
  const text = nested.length === 0 ? parameter.type.getText().replaceAll(/\s+/g, " ").trim() : property?.text;
  if (text === undefined) return { text: undefined, type: undefined, error: "unresolvable" };
  const type = parameter.dotDotDotToken ? elementType(text) : optional ? optionalBase(text) : canonicalType(text);
  if (type === undefined) return { text, type: undefined, error: "unsupported-array" };
  return { text, type, error: undefined };
}

/**
 * @param {string} where
 * @param {string} rawName
 * @param {string | undefined} error
 * @returns {string}
 */
function expectedFailureProblem(where, rawName, error) {
  const reason = error === "unresolvable" ? "no resolvable TypeScript property type" : "an unsupported array type";
  return `${where} @param ${rawName} has ${reason}`;
}

/**
 * @param {ts.ParameterDeclaration} parameter
 * @param {boolean} optional
 * @param {string} type
 * @returns {string | undefined}
 */
function actualParamType(parameter, optional, type) {
  return parameter.dotDotDotToken || type.startsWith("...")
    ? elementType(type.replace(/^\.\.\./, ""))
    : optional
      ? optionalBase(type)
      : canonicalType(type);
}

/**
 * @param {string} where
 * @param {string} rawName
 * @param {ts.ParameterDeclaration} parameter
 * @param {string | undefined} actual
 * @returns {string | undefined}
 */
function typeGrammarProblem(where, rawName, parameter, actual) {
  if (actual === undefined) return `${where} @param ${rawName} has an unsupported type grammar`;
  if (!validTypeText(parameter.dotDotDotToken ? `${actual}[]` : actual)) {
    return `${where} @param ${rawName} has an unsupported type grammar`;
  }
  return undefined;
}

/**
 * @param {ts.SourceFile} sourceFile
 * @param {ts.JSDocParameterTag} tag
 * @param {string} rawName
 * @param {object} info
 * @returns {string[]}
 */
function paramTypeProblems(sourceFile, tag, rawName, info) {
  const where = docLocation(sourceFile, tag.pos);
  const { parameter, optional, property, nested } = info;
  const type = tagType(tag);
  if (type === "") return [`${where} @param ${rawName} has no visible type`];
  const restProblem = restTypeProblem(where, rawName, parameter, type);
  if (restProblem !== undefined) return [restProblem];
  if (parameter.type === undefined) return [`${where} @param ${rawName} has no TypeScript annotation`];
  const expected = expectedParamType(sourceFile, parameter, optional, property, nested);
  if (expected.type === undefined) return [expectedFailureProblem(where, rawName, expected.error)];
  const actual = actualParamType(parameter, optional, type);
  const grammarProblem = typeGrammarProblem(where, rawName, parameter, actual);
  if (grammarProblem !== undefined) return [grammarProblem];
  if (actual !== expected.type) return [`${where} @param ${rawName}: JSDoc {${type}} != TypeScript {${expected.text}}`];
  return [];
}

/**
 * @param {ts.SourceFile} sourceFile
 * @param {ts.JSDocParameterTag} tag
 * @param {Map<string, { parameter: ts.ParameterDeclaration, path: string[] | undefined, optional: boolean }>} bindings
 * @param {Map<string, ts.InterfaceDeclaration | ts.TypeAliasDeclaration>} declarations
 * @param {Set<string>} documented
 * @returns {string[]}
 */
function checkParamTag(sourceFile, tag, bindings, declarations, documented) {
  const rawName = tag.name.getText().replaceAll(/^\[|\]$/g, "");
  const root = rawName.split(".")[0];
  documented.add(root);
  const binding = bindings.get(root);
  if (binding === undefined) return [`${docLocation(sourceFile, tag.pos)} @param ${rawName} does not name a parameter`];
  const problems = [];
  const info = paramTypeInfo(binding, rawName, declarations);
  const bracketed = tag.isBracketed === true;
  if (info.optional !== bracketed) {
    problems.push(`${docLocation(sourceFile, tag.pos)} @param ${rawName} must ${info.optional ? "use [name]" : "not use [name]"}`);
  }
  problems.push(...paramTypeProblems(sourceFile, tag, rawName, info));
  return problems;
}

/**
 * @param {ts.SourceFile} sourceFile
 * @param {ts.SignatureDeclaration} node
 * @param {ts.JSDocReturnTag} tag
 * @returns {string[]}
 */
function checkReturnTag(sourceFile, node, tag) {
  const where = docLocation(sourceFile, tag.pos);
  const type = tagType(tag);
  if (type === "") return [`${where} @returns has no visible type`];
  if (node.type === undefined) return [`${where} @returns has no TypeScript annotation`];
  const expected = canonicalType(node.type.getText());
  const actual = canonicalType(type);
  if (!validTypeText(actual)) return [`${where} @returns has an unsupported type grammar`];
  if (actual !== expected) return [`${where} @returns: JSDoc {${type}} != TypeScript {${node.type.getText()}}`];
  return [];
}

/**
 * @param {ts.SourceFile} sourceFile
 * @param {ts.SignatureDeclaration} node
 * @param {Map<string, unknown>} bindings
 * @param {Set<string>} documented
 * @returns {string[]}
 */
function missingParamProblems(sourceFile, node, bindings, documented) {
  const problems = [];
  for (const name of bindings.keys()) {
    if (!documented.has(name)) problems.push(`${docLocation(sourceFile, node.getStart())} missing @param ${name}`);
  }
  return problems;
}

/**
 * @param {ts.SourceFile} sourceFile
 * @param {ts.SignatureDeclaration} node
 * @param {boolean} hasReturnTag
 * @returns {string[]}
 */
function missingReturnProblem(sourceFile, node, hasReturnTag) {
  if (ts.isConstructorDeclaration(node) || node.type === undefined) return [];
  const normalized = node.type.getText().replaceAll(/\s+/g, " ").trim();
  if (hasReturnTag || ["void", "undefined", "never"].includes(normalized)) return [];
  return [`${docLocation(sourceFile, node.getStart())} missing @returns`];
}

/**
 * Check the JSDoc tags on one parsed function-like node.
 *
 * @param {ts.SourceFile} sourceFile
 * @param {ts.SignatureDeclaration} node
 * @param {Map<string, ts.InterfaceDeclaration | ts.TypeAliasDeclaration>} declarations
 * @public
 * @returns {string[]}
 */
export function checkJSDocNode(sourceFile, node, declarations) {
  const docs = ts.getJSDocCommentsAndTags(node).filter((entry) => ts.isJSDoc(entry));
  if (docs.length === 0) return [];
  const bindings = collectBindings(node);
  const documented = new Set();
  const problems = [];
  let hasReturnTag = false;
  for (const tag of ts.getJSDocTags(node)) {
    if (ts.isJSDocParameterTag(tag)) {
      problems.push(...checkParamTag(sourceFile, tag, bindings, declarations, documented));
    }
    if (ts.isJSDocReturnTag(tag)) {
      hasReturnTag = true;
      problems.push(...checkReturnTag(sourceFile, node, tag));
    }
  }
  problems.push(
    ...missingParamProblems(sourceFile, node, bindings, documented),
    ...missingReturnProblem(sourceFile, node, hasReturnTag),
  );
  return problems;
}

/**
 * @param {ts.Node} node
 * @returns {boolean}
 */
function hasDoc(node) {
  return ts.getJSDocCommentsAndTags(node).some((entry) => ts.isJSDoc(entry));
}

/**
 * @param {ts.Node} node
 * @returns {boolean}
 */
function isExportedDeclaration(node) {
  return node.modifiers?.some(
    (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword || modifier.kind === ts.SyntaxKind.DefaultKeyword,
  ) === true;
}

/** @type {Array<(node: ts.Node) => boolean>} */
const SKIPPED_SIGNATURE_PREDICATES = [
  ts.isMethodSignature,
  ts.isCallSignatureDeclaration,
  ts.isFunctionTypeNode,
  ts.isConstructorTypeNode,
  ts.isConstructSignatureDeclaration,
  ts.isIndexSignatureDeclaration,
];

/**
 * @param {ts.Node} node
 * @returns {boolean}
 */
function isCheckedSignature(node) {
  return ts.isFunctionLike(node) && !SKIPPED_SIGNATURE_PREDICATES.some((predicate) => predicate(node));
}

/** @type {Array<(node: ts.Node) => boolean>} */
const METHOD_PREDICATES = [
  ts.isMethodDeclaration,
  ts.isGetAccessorDeclaration,
  ts.isSetAccessorDeclaration,
];

/**
 * @param {{ initializer?: ts.Expression }} node
 * @returns {boolean}
 */
function isFunctionInitializer(node) {
  return node.initializer !== undefined && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer));
}

/**
 * @param {ts.ClassElement} member
 * @returns {boolean}
 */
function isDocumentableMember(member) {
  if (METHOD_PREDICATES.some((predicate) => predicate(member))) return true;
  return ts.isPropertyDeclaration(member) && isFunctionInitializer(member);
}

/**
 * @param {ts.Node} member
 * @returns {boolean}
 */
function isPublicMember(member) {
  return member.modifiers?.some(
    (modifier) => modifier.kind === ts.SyntaxKind.PrivateKeyword || modifier.kind === ts.SyntaxKind.ProtectedKeyword,
  ) !== true;
}

/**
 * @param {ts.ClassElement} member
 * @returns {boolean}
 */
function publicMemberNeedsDoc(member) {
  if (!isPublicMember(member)) return false;
  return isDocumentableMember(member) && !hasDoc(member);
}

/**
 * @param {ts.SourceFile} sourceFile
 * @param {ts.ClassDeclaration} statement
 * @returns {string[]}
 */
function classDocProblems(sourceFile, statement) {
  const problems = [];
  if (isExportedDeclaration(statement) && !hasDoc(statement)) {
    problems.push(`${docLocation(sourceFile, statement.getStart())} missing JSDoc for exported class ${statement.name?.text ?? "default"}`);
  }
  for (const member of statement.members) {
    if (publicMemberNeedsDoc(member)) {
      problems.push(`${docLocation(sourceFile, member.getStart())} missing JSDoc for public method ${member.name.getText()}`);
    }
  }
  return problems;
}

/**
 * @param {ts.SourceFile} sourceFile
 * @param {ts.FunctionDeclaration} statement
 * @returns {string[]}
 */
function functionDocProblems(sourceFile, statement) {
  if (!isExportedDeclaration(statement) || hasDoc(statement)) return [];
  return [`${docLocation(sourceFile, statement.getStart())} missing JSDoc for exported function ${statement.name?.text ?? "default"}`];
}

/**
 * @param {ts.SourceFile} sourceFile
 * @param {ts.VariableStatement} statement
 * @returns {string[]}
 */
function variableDocProblems(sourceFile, statement) {
  if (!isExportedDeclaration(statement) || hasDoc(statement)) return [];
  const problems = [];
  for (const declaration of statement.declarationList.declarations) {
    if (isFunctionInitializer(declaration)) {
      problems.push(`${docLocation(sourceFile, statement.getStart())} missing JSDoc for exported function ${declaration.name.getText()}`);
    }
  }
  return problems;
}

/**
 * @param {ts.SourceFile} sourceFile
 * @param {ts.ExportAssignment} statement
 * @returns {string[]}
 */
function exportAssignmentProblems(sourceFile, statement) {
  if (hasDoc(statement)) return [];
  return [`${docLocation(sourceFile, statement.getStart())} missing JSDoc for default export`];
}

/**
 * @param {ts.SourceFile} sourceFile
 * @param {ts.Statement} statement
 * @returns {string[]}
 */
function statementDocProblems(sourceFile, statement) {
  if (ts.isClassDeclaration(statement)) return classDocProblems(sourceFile, statement);
  if (ts.isFunctionDeclaration(statement)) return functionDocProblems(sourceFile, statement);
  if (ts.isVariableStatement(statement)) return variableDocProblems(sourceFile, statement);
  if (ts.isExportAssignment(statement)) return exportAssignmentProblems(sourceFile, statement);
  return [];
}

/**
 * @param {ts.SourceFile} sourceFile
 * @public
 * @returns {string[]}
 */
export function checkJSDocSource(sourceFile) {
  const problems = [];
  const declarations = collectTypeDeclarations(sourceFile);
  /**
   * @param {ts.Node} node
   * @returns {void}
   */
  const visit = (node) => {
    if (isCheckedSignature(node)) {
      problems.push(...checkJSDocNode(sourceFile, node, declarations));
    }
    ts.forEachChild(node, visit);
  };
  for (const statement of sourceFile.statements) {
    problems.push(...statementDocProblems(sourceFile, statement));
  }
  visit(sourceFile);
  return problems;
}

/** @returns {Promise<void>} */
async function main() {
  const files = await collectTypeScriptFiles(sourceRoots);
  files.push(...sourceFiles);
  if (files.length === 0) throw new Error("JSDoc check: no source TypeScript files discovered");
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
