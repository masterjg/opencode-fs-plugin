import { Type } from "@sinclair/typebox";
import type { Static, TArray, TBoolean, TInteger, TObject, TOptional, TProperties, TSchema, TString } from "@sinclair/typebox";
import { collect, inputStream, lines } from "./stream.js";
import { resolveReadTargets, type InputTarget } from "./targets.js";
import { textResult, type IO, type RunContext, type ToolResult, type ToolSpec } from "./types.js";

/** One input line with its terminator flag. */
export interface TextLine {
  readonly text: string;
  readonly newline: boolean;
}

/** Resolved targets and their open byte stream. */
interface OpenInput {
  readonly targets: InputTarget[];
  readonly stream: AsyncIterable<Buffer>;
}

/** Resolved targets and the collected input bytes. */
interface CollectedInput {
  readonly targets: InputTarget[];
  readonly data: Buffer;
}

/** Resolved targets and a stream of text lines. */
interface LineInput {
  readonly targets: InputTarget[];
  readonly stream: AsyncIterable<TextLine>;
}

/** Pipe mode a text tool can expose. */
type ToolMode = "source" | "filter" | "sink";

/**
 * Maps resolved targets to their full paths.
 *
 * @param targets - Resolved input targets.
 * @returns Full paths in caller order.
 */
function fullPaths(targets: readonly InputTarget[]): string[] {
  return targets.map((target: InputTarget): string => target.full);
}

/**
 * Builds the standard optional `paths` input field.
 *
 * @param description - Field description.
 * @returns The optional path array field.
 */
export function pathsField(description: string): TOptional<TArray<TString>> {
  return Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description }));
}

/**
 * Builds an object schema that rejects unknown fields.
 *
 * @param properties - Schema fields.
 * @returns The closed object schema.
 */
export function closedObject<T extends TProperties>(properties: T): TObject<T> {
  return Type.Object(properties, { additionalProperties: false });
}

/**
 * Builds a schema with only the standard `paths` field.
 *
 * @param description - Field description.
 * @returns The closed path-only schema.
 */
export function pathsSchema(description: string): TObject<{ paths: TOptional<TArray<TString>> }> {
  return closedObject({ paths: pathsField(description) });
}

/**
 * Builds an optional boolean field.
 *
 * @param description - Field description.
 * @returns The optional boolean field.
 */
export function boolField(description: string): TOptional<TBoolean> {
  return Type.Optional(Type.Boolean({ description }));
}

/**
 * Builds a bounded optional integer field.
 *
 * @param description - Field description.
 * @param minimum - Smallest accepted value.
 * @param maximum - Largest accepted value, when bounded.
 * @returns The optional integer field.
 */
export function intField(description: string, minimum: number, maximum?: number): TOptional<TInteger> {
  const bounds: { minimum: number; maximum?: number } = maximum === undefined ? { minimum } : { minimum, maximum };
  return Type.Optional(Type.Integer({ ...bounds, description }));
}

/**
 * Builds an optional string field.
 *
 * @param description - Field description.
 * @param minLength - Smallest accepted length, when bounded.
 * @returns The optional string field.
 */
export function textField(description: string, minLength?: number): TOptional<TString> {
  const bounds: { minLength?: number } = minLength === undefined ? {} : { minLength };
  return Type.Optional(Type.String({ ...bounds, description }));
}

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
export function defineTool<S extends TSchema>(
  mode: ToolMode,
  name: string,
  description: string,
  schema: S,
  run: (ctx: RunContext, input: Static<S>, io: IO) => Promise<ToolResult>,
  mutates: boolean = false,
): ToolSpec<Static<S>> {
  return { name, description, schema, pipeable: mode, mutates, run };
}

/**
 * Resolves read targets and opens their combined byte stream.
 *
 * @param ctx - Context carrying the sandbox and concurrency limit.
 * @param paths - Requested input paths.
 * @param stdin - Piped bytes used when no path is given.
 * @returns Targets paired with the open stream.
 */
export async function openInput(ctx: RunContext, paths: readonly string[], stdin: AsyncIterable<Buffer> | undefined): Promise<OpenInput> {
  const targets: InputTarget[] = await resolveReadTargets(ctx, paths);
  return { targets, stream: inputStream(fullPaths(targets), stdin) };
}

/**
 * Collects all input into one buffer.
 *
 * @param ctx - Context carrying the sandbox and concurrency limit.
 * @param paths - Requested input paths.
 * @param stdin - Piped bytes used when no path is given.
 * @returns Targets paired with the collected buffer.
 */
export async function readInput(ctx: RunContext, paths: readonly string[], stdin: AsyncIterable<Buffer> | undefined): Promise<CollectedInput> {
  const { targets, stream } = await openInput(ctx, paths, stdin);
  return { targets, data: await collect(stream) };
}

/**
 * Splits the selected input into text lines.
 *
 * @param ctx - Context carrying the sandbox and concurrency limit.
 * @param paths - Requested input paths.
 * @param stdin - Piped bytes used when no path is given.
 * @returns Targets paired with the line stream.
 */
export async function readInputLines(ctx: RunContext, paths: readonly string[], stdin: AsyncIterable<Buffer> | undefined): Promise<LineInput> {
  const { targets, stream } = await openInput(ctx, paths, stdin);
  return { targets, stream: lines(stream) };
}

/**
 * Renders every input line, allowing one line to expand into several rows.
 *
 * @param stream - Input line stream.
 * @param render - Per-line renderer.
 * @returns Rendered rows in input order.
 */
export async function mapLines(
  stream: AsyncIterable<TextLine>,
  render: (line: TextLine) => string | readonly string[],
): Promise<string[]> {
  const output: string[] = [];
  for await (const line of stream) {
    const rendered: string | readonly string[] = render(line);
    if (typeof rendered === "string") output.push(rendered);
    else output.push(...rendered);
  }
  return output;
}

/**
 * Tests whether any named boolean flag is true.
 *
 * @param flags - Flag container.
 * @param keys - Flag names to test.
 * @returns True when at least one named flag is true.
 */
export function anyTrue<T extends object>(flags: T, keys: readonly (keyof T)[]): boolean {
  return keys.some((key: keyof T): boolean => flags[key] === true);
}

/**
 * Renders rows as newline-terminated text.
 *
 * @param rows - Output rows.
 * @returns The text result and its row count.
 */
export function newlineResult(rows: readonly string[]): ToolResult {
  return textResult(rows.map((row: string): string => `${row}\n`).join(""), { lines: rows.length });
}

/**
 * Joins rows that already carry their own terminators.
 *
 * @param rows - Output rows.
 * @returns The text result and its row count.
 */
export function joinedResult(rows: readonly string[]): ToolResult {
  return textResult(rows.join(""), { lines: rows.length });
}

/**
 * Renders rows as one newline-terminated block.
 *
 * @param rows - Output rows.
 * @param metadata - Result metadata; defaults to the row count.
 * @returns The text result.
 */
export function blockResult(rows: readonly string[], metadata: Record<string, unknown> = { lines: rows.length }): ToolResult {
  return textResult(rows.length > 0 ? `${rows.join("\n")}\n` : "", metadata);
}
