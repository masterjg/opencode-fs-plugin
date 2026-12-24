import { type RawRecord, requireRecord } from './record-guard.js';
import type { SchemaOptions, TSchema } from '@sinclair/typebox';
import type { Ro } from './readonly.js';
import { typebox } from './typebox.js';
type RawNode = RawRecord;
const isRecord = function isRecord(value: unknown): value is RawNode {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};
const asNode = function asNode(value: unknown): RawNode {
  return requireRecord(value, 'schema node must be an object');
};
const STRUCTURAL_KEYS: ReadonlySet<string> = new Set([
  'anyOf',
  'const',
  'items',
  'patternProperties',
  'properties',
  'required',
  'type',
]);
const optionsOf = function optionsOf(node: RawNode): Ro<SchemaOptions> {
  const entries: [string, unknown][] = Object.entries(node)
    .filter(([key]: readonly [string, unknown]): boolean => !STRUCTURAL_KEYS.has(key));
  return Object.fromEntries(entries);
};
type BuildNode = (node: RawNode, optional: boolean) => TSchema;
const buildRecord = function buildRecord(node: RawNode, options: Ro<SchemaOptions>, build: BuildNode): TSchema {
  const patterns: RawNode = requireRecord(node.patternProperties, 'record schema needs patternProperties');
  const [entry] = Object.entries(patterns);
  if (typeof entry === 'undefined') {
    throw new TypeError('record schema needs a pattern');
  }
  const [pattern, value] = entry;
  return typebox.record(
    typebox.string({ pattern }),
    build(asNode(value), false),
    options,
  );
};
const buildObject = function buildObject(node: RawNode, options: Ro<SchemaOptions>, build: BuildNode): TSchema {
  if (isRecord(node.patternProperties)) {
    return buildRecord(
      node,
      options,
      build,
    );
  }
  const properties: RawNode = requireRecord(node.properties ?? {}, 'object schema needs properties');
  const required: readonly unknown[] = Array.isArray(node.required) ? node.required : [];
  const entries: [string, TSchema][] = Object.entries(properties)
    .map(([name, property]: readonly [string, unknown]): [string, TSchema] => [
      name,
      build(asNode(property), !required.includes(name)),
    ]);
  return typebox.object(Object.fromEntries(entries), options);
};
const buildArray = function buildArray(args: {
  readonly build: BuildNode;
  readonly node: RawNode;
  readonly options: Ro<SchemaOptions>;
}): TSchema {
  const {
    build,
    node,
    options,
  } = args;
  return typebox.array(build(asNode(node.items), false), options);
};
const buildUnion = function buildUnion(
  branchesRaw: readonly unknown[],
  options: Ro<SchemaOptions>,
  build: BuildNode,
): TSchema {
  const branches: TSchema[] = branchesRaw.map((branch: unknown): TSchema => build(asNode(branch), false));
  return typebox.union(branches, options);
};
const buildLeaf = function buildLeaf(node: RawNode, options: Ro<SchemaOptions>): TSchema {
  const literalValue: unknown = node.const;
  if (typeof literalValue === 'string' || typeof literalValue === 'number' || typeof literalValue === 'boolean') {
    return typebox.literal(literalValue, options);
  }
  if (node.type === 'string') {
    return typebox.string(options);
  }
  if (node.type === 'boolean') {
    return typebox.boolean(options);
  }
  if (node.type === 'integer') {
    return typebox.integer(options);
  }
  return typebox.unknown(options);
};
const buildNode = function buildNode(node: RawNode, optional: boolean): TSchema {
  const options: Ro<SchemaOptions> = optionsOf(node);
  let schema: TSchema;
  if (Array.isArray(node.anyOf)) {
    schema = buildUnion(
      node.anyOf,
      options,
      buildNode,
    );
  } else if (node.type === 'object') {
    schema = buildObject(...[
      node,
      options,
      buildNode,
    ]);
  } else if (node.type === 'array') {
    schema = buildArray({
      build: buildNode,
      node,
      options,
    });
  } else {
    schema = buildLeaf(node, options);
  }
  return optional ? typebox.optional(schema) : schema;
};
export const decodeSchema = function decodeSchema(source: string): TSchema {
  const json: string = Buffer.from(source, 'base64').toString('utf8');
  const parsed: unknown = JSON.parse(json);
  return buildNode(asNode(parsed), false);
};
