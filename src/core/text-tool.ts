import { collect, inputStream, lines } from "./stream.js";
import { type InputTarget, resolveReadTargets } from "./targets.js";
import { type IO, type RunContext, textResult, type ToolResult, type ToolSpec } from "./types.js";
import { ONE, ZERO } from "./numbers.js";
import type { Static, TArray, TBoolean, TInteger, TObject, TOptional, TProperties, TSchema, TString } from "@sinclair/typebox";
import type { DeepReadonly } from "./readonly.js";
import { typebox } from "./typebox.js";
/** One input line with its terminator flag. */
export interface TextLine { readonly newline: boolean; readonly text: string; }
/** Resolved targets paired with their open byte stream. */
interface OpenInput { readonly stream: AsyncIterable<Buffer>; readonly targets: InputTarget[]; }
/** Resolved targets paired with the collected input bytes. */
interface CollectedInput { readonly data: Buffer ;readonly targets: InputTarget[]; }
/** Resolved targets paired with a stream of text lines. */
interface LineInput { readonly stream: AsyncIterable<TextLine> ;readonly targets: InputTarget[]; }
/** Pipe mode a text tool can expose. */
type ToolMode = "source" | "filter" | "sink";
/** Optional piped byte source. */
type ByteSource = AsyncIterable<Buffer> | undefined;
/**
 * Maps resolved targets to their full paths.
 *
 * @param targets - Resolved input targets.
 * @returns Full paths in caller order.
 */
const fullPaths = function fullPaths(targets: DeepReadonly<readonly InputTarget[]>): string[] {
  return targets.map((target: DeepReadonly<InputTarget>): string => target.full);
};
/**
 * Builds the standard optional `paths` input field.
 *
 * @param description - Field description.
 * @returns The optional path array field.
 */
export const pathsField = function pathsField(description: string): TOptional<TArray<TString>> {
  return typebox.optional(typebox.array(typebox.string({ minLength: ONE }), { description }));
};
/**
 * Builds an object schema that rejects unknown fields.
 *
 * @param properties - Schema fields.
 * @returns The closed object schema.
 */
export const closedObject = function closedObject<T extends TProperties>(properties: T): TObject<T> {
  return typebox.object(properties, { additionalProperties: false });
};
/**
 * Builds a schema with only the standard `paths` field.
 *
 * @param description - Field description.
 * @returns The closed path-only schema.
 */
export const pathsSchema = function pathsSchema(description: string): TObject<{ paths: TOptional<TArray<TString>> }> {
  return closedObject({ paths: pathsField(description) });
};
/**
 * Builds an optional boolean field.
 *
 * @param description - Field description.
 * @returns The optional boolean field.
 */
export const boolField = function boolField(description: string): TOptional<TBoolean> {
  return typebox.optional(typebox.boolean({ description }));
};
/**
 * Builds a bounded optional integer field.
 *
 * @param description - Field description.
 * @param minimum - Smallest accepted value.
 * @param maximum - Largest accepted value, when bounded.
 * @returns The optional integer field.
 */
export const intField = function intField(description: string, minimum: number, maximum?: number): TOptional<TInteger> {
  return typebox.optional(typebox.integer({ minimum, ...(typeof maximum === "undefined" ? {} : { maximum }), description }));
};
/**
 * Builds an optional string field.
 *
 * @param description - Field description.
 * @param minLength - Smallest accepted length, when bounded.
 * @returns The optional string field.
 */
export const textField = (description: string, minLength?: number): TOptional<TString> =>
  typebox.optional(typebox.string({ ...(typeof minLength === "undefined" ? {} : { minLength }), description }));
/**
 * Builds one tool declaration with the shared defaults.
 *
 * @param mode - Pipe mode.
 * @param name - Tool name.
 * @param description - Tool description.
 * @param schema - Input schema.
 * @param run - Tool implementation.
 * @param mutates - Whether the tool mutates files.
 * @returns The tool spec.
 */
export const defineTool = function defineTool<S extends TSchema>(
  ...[mode, name, description, schema, run, mutates = false]: readonly [
    ToolMode,
    string,
    string,
    S,
    (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Static<S>>, io: DeepReadonly<IO>) => Promise<ToolResult>,
    boolean?,
  ]
): ToolSpec<Static<S>> {
  return { description, mutates, name, pipeable: mode, run, schema };
};
/**
 * Resolves read targets and opens their combined byte stream.
 *
 * @param ctx - Context carrying the sandbox and concurrency limit.
 * @param paths - Requested input paths.
 * @param stdin - Piped bytes used when no path is given.
 * @returns Targets paired with the open stream.
 */
export const openInput = async function openInput(ctx: DeepReadonly<RunContext>, paths: readonly string[], stdin?: DeepReadonly<ByteSource>): Promise<OpenInput> {
  const targets: InputTarget[] = await resolveReadTargets(ctx, paths);
  return { stream: inputStream(fullPaths(targets), stdin), targets };
};
/**
 * Collects all input into one buffer.
 *
 * @param ctx - Context carrying the sandbox and concurrency limit.
 * @param paths - Requested input paths.
 * @param stdin - Piped bytes used when no path is given.
 * @returns Targets paired with the collected buffer.
 */
export const readInput = async function readInput(...[ctx, paths, stdin]: DeepReadonly<[RunContext, readonly string[], ByteSource]>): Promise<CollectedInput> {
  const { targets, stream } = await openInput(ctx, paths, stdin);
  return { data: await collect(stream), targets };
};
/**
 * Splits the selected input into text lines.
 *
 * @param ctx - Context carrying the sandbox and concurrency limit.
 * @param paths - Requested input paths.
 * @param stdin - Piped bytes used when no path is given.
 * @returns Targets paired with the line stream.
 */
export const readInputLines = async (ctx: DeepReadonly<RunContext>, paths: readonly string[], stdin: DeepReadonly<AsyncIterable<Buffer> | undefined>): Promise<LineInput> => {
  const { targets, stream } = await openInput(ctx, paths, stdin);
  return { stream: lines(stream), targets };
};
/**
 * Renders every input line, allowing one line to expand into several rows.
 *
 * @param stream - Input line stream.
 * @param render - Per-line renderer.
 * @returns Rendered rows in input order.
 */
export const mapLines = async function mapLines(
  stream: DeepReadonly<AsyncIterable<TextLine>>,
  render: (line: TextLine) => string | readonly string[],
): Promise<string[]> {
  const output: string[] = [];
  for await (const line of stream) {
    const rendered: string | readonly string[] = render(line);
    if (typeof rendered === "string") {output.push(rendered);}
    else {output.push(...rendered);}
  }
  return output;
};
/**
 * Tests whether any named boolean flag is true.
 *
 * @param flags - Flag container.
 * @param keys - Flag names to test.
 * @returns True when at least one named flag is true.
 */
export const anyTrue = function anyTrue<T extends object>(flags: T, keys: readonly (keyof T)[]): boolean {
  return keys.some((key: keyof T): boolean => flags[key] === true);
};
/**
 * Renders rows as newline-terminated text.
 *
 * @param rows - Output rows.
 * @returns The text result and its row count.
 */
export const newlineResult = function newlineResult(rows: readonly string[]): ToolResult {
  return textResult(rows.map((row: string) : string => `${row}\n`).join(""), { lines: rows.length });
};
/**
 * Joins rows that already carry their own terminators.
 *
 * @param rows - Output rows.
 * @returns The text result and its row count.
 */
export const joinedResult = (rows: readonly string[]): ToolResult => textResult(rows.join(""), { lines: rows.length });
/**
 * Renders rows as one newline-terminated block.
 *
 * @param rows - Output rows.
 * @param metadata - Result metadata; defaults to the row count.
 * @returns The text result.
 */
export const blockResult = function blockResult(rows: readonly string[], metadata: DeepReadonly<Record<string, unknown>> = { lines: rows.length }): ToolResult {
  return textResult(rows.length > ZERO ? `${rows.join("\n")}\n` : "", metadata);
};