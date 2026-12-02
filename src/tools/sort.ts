import { Type, type Static } from "@sinclair/typebox";
import { FsError } from "../core/errors.js";
import { inputStream } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import { resolveReadTargets as resolveTargets, type InputTarget as Target } from "../core/targets.js";

const Schema = Type.Object({ paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to sort. Omit to read stdin." })), numeric: Type.Optional(Type.Boolean({ description: "Compare numerically (`-n`)." })), generalNumeric: Type.Optional(Type.Boolean({ description: "Compare general numeric values, including exponents (`-g`)." })), humanNumeric: Type.Optional(Type.Boolean({ description: "Compare human-readable sizes such as 1K, 2M (`-h`)." })), version: Type.Optional(Type.Boolean({ description: "Natural version sort (`-V`)." })), reverse: Type.Optional(Type.Boolean({ description: "Reverse the result (`-r`)." })), unique: Type.Optional(Type.Boolean({ description: "Remove duplicate lines (`-u`)." })), ignoreCase: Type.Optional(Type.Boolean({ description: "Fold case (`-f`)." })), dictionary: Type.Optional(Type.Boolean({ description: "Consider only blanks and alphanumerics (`-d`)." })), ignoreNonPrinting: Type.Optional(Type.Boolean({ description: "Ignore non-printing characters (`-i`)." })), ignoreLeadingBlanks: Type.Optional(Type.Boolean({ description: "Ignore leading blanks (`-b`)." })), stable: Type.Optional(Type.Boolean({ description: "Disable the last-resort whole-line comparison (`-s`)." })), check: Type.Optional(Type.Boolean({ description: "Check whether input is sorted (`-c`)." })), checkQuiet: Type.Optional(Type.Boolean({ description: "Check sortedness without output (`-C`)." })), zeroTerminated: Type.Optional(Type.Boolean({ description: "NUL-separated records (`-z`)." })), keys: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Sort keys in GNU -k syntax, e.g. 2,2n or 1,1 2.2,2.4." })), field: Type.Optional(Type.Integer({ minimum: 1, description: "Sort by this 1-based field (`-k`)." })), separator: Type.Optional(Type.String({ description: "Field separator (`-t`). Default: whitespace." })) }, { additionalProperties: false });

type Input = Static<typeof Schema>;

export const sortTool: ToolSpec<Input> = { name: "sort", description: "Sort records with Linux `sort` semantics (`-n`, `-g`, `-h`, `-V`, `-r`, `-u`, `-f`, `-d`, `-i`, `-b`, `-s`, `-c`, `-C`, `-z`, `-k` key ranges, `-t`).", schema: Schema, pipeable: "filter", mutates: false, run };

interface KeySpec { startField: number; startChar?: number; endField?: number; endChar?: number; modifiers: Set<string> }

type InputFlag = (input: Input) => boolean;
type TextTransform = (text: string) => string;

const VALUE_MODES: readonly (readonly [string, InputFlag, (a: string, b: string) => number])[] = [["V", (input: Input): boolean => input.version === true, versionCompare], ["g", (input: Input): boolean => input.generalNumeric === true, (a: string, b: string): number => numeric(a) - numeric(b)], ["h", (input: Input): boolean => input.humanNumeric === true, (a: string, b: string): number => humanNumeric(a) - humanNumeric(b)], ["n", (input: Input): boolean => input.numeric === true, (a: string, b: string): number => numeric(a) - numeric(b)]];

const NORMALIZE_STAGES: readonly (readonly [string, InputFlag, TextTransform])[] = [["i", (input: Input): boolean => input.ignoreNonPrinting === true, (text: string): string => text.replaceAll(NON_PRINTING, "")], ["d", (input: Input): boolean => input.dictionary === true, (text: string): string => text.replaceAll(/[^A-Za-z0-9\s]/g, "")], ["f", (input: Input): boolean => input.ignoreCase === true, (text: string): string => text.toLowerCase()]];

/**
 * Sorts or checks stdin/files.
 *
 * @param ctx - Run context.
 * @param input - Tool input.
 * @param io - IO streams.
 * @returns Sorted text or the check result.
 */
async function run(ctx: RunContext, input: Input, io: IO): Promise<ToolResult> {
  const keys: KeySpec[] | undefined = input.keys === undefined ? undefined : input.keys.map(parseKey);
  const paths: string[] = input.paths ?? [];
  const targets: Target[] = await resolveTargets(ctx, paths);
  const separator: "\n" | "\0" = input.zeroTerminated === true ? "\0" : "\n";
  const rows: string[] = await readRecords(inputStream(targets.map((target: Target): string => target.full), io.stdin), separator);
  if (input.check === true || input.checkQuiet === true) return checkRows(rows, input, keys);
  rows.sort((a: string, b: string): number => compare(a, b, input, keys));
  const result: string[] = input.unique === true ? [...new Set(rows)] : rows;
  return textResult(result.map((record: string): string => `${record}${separator}`).join(""), { lines: result.length });
}

/**
 * Collects every record from the input stream.
 *
 * @param stream - Input byte stream.
 * @param separator - Record separator.
 * @returns Records in input order.
 */
async function readRecords(stream: AsyncIterable<Buffer>, separator: string): Promise<string[]> {
  const rows: string[] = [];
  for await (const record of records(stream, separator)) rows.push(record);
  return rows;
}

/**
 * Checks adjacent records and reports the first disorder.
 *
 * @param rows - Input records.
 * @param input - Tool input.
 * @param keys - Parsed sort keys.
 * @returns The check result.
 */
function checkRows(rows: string[], input: Input, keys: KeySpec[] | undefined): ToolResult {
  for (let index: number = 1; index < rows.length; index++) {
    if (compare(String(rows[index - 1]), String(rows[index]), input, keys) > 0) return textResult(input.checkQuiet === true ? "" : `sort: disorder at line ${String(index + 1)}\n`, { checked: false, line: index + 1 }, 1);
  }
  return textResult("", { checked: true });
}

/**
 * Yields records split on the configured separator.
 *
 * @param stream - Input byte stream.
 * @param separator - Record separator.
 * @returns Record generator.
 */
async function* records(stream: AsyncIterable<Buffer>, separator: string): AsyncGenerator<string> {
  let buffer: string = "";
  for await (const chunk of stream) { const parts: string[] = (buffer + chunk.toString("utf8")).split(separator); buffer = parts.pop() ?? ""; yield* parts; }
  if (buffer.length > 0) yield buffer;
}

/**
 * Parses one GNU `-k` key expression.
 *
 * @param value - Key text.
 * @returns Parsed key.
 */
function parseKey(value: string): KeySpec {
  const match: RegExpExecArray | null = /^(\d+)(?:\.(\d+))?(?:,(\d+)(?:\.(\d+))?)?([bdfghiMnrV]*)$/.exec(value);
  if (match === null) throw new FsError(`invalid sort key: ${value}`, "invalid");
  return {
    startField: Number(match[1]),
    ...(match[2] === undefined ? {} : { startChar: Number(match[2]) }),
    ...(match[3] === undefined ? {} : { endField: Number(match[3]) }),
    ...(match[4] === undefined ? {} : { endChar: Number(match[4]) }),
    modifiers: new Set(String(match[5]).split("")),
  };
}

/**
 * Compares two records using keys or the whole line.
 *
 * @param a - Left record.
 * @param b - Right record.
 * @param input - Tool input.
 * @param keys - Parsed sort keys.
 * @returns Sort order.
 */
function compare(a: string, b: string, input: Input, keys?: KeySpec[]): number {
  if (keys === undefined || keys.length === 0) {
    const result: number = compareValue(key(a, input), key(b, input), input);
    return result === 0 ? compareWholeLine(a, b, input) : applyReverse(result, input);
  }
  const result: number = compareKeys(a, b, keys, input);
  return result === 0 ? compareWholeLine(a, b, input) : result;
}

/**
 * Compares all keys in order until one differs.
 *
 * @param a - Left record.
 * @param b - Right record.
 * @param keys - Parsed sort keys.
 * @param input - Tool input.
 * @returns Sort order.
 */
function compareKeys(a: string, b: string, keys: KeySpec[], input: Input): number {
  let result: number = 0;
  for (const spec of keys) {
    if (result !== 0) break;
    result = compareKey(a, b, spec, input);
  }
  return result;
}

/**
 * Applies the global reverse flag.
 *
 * @param result - Unreversed comparison result.
 * @param input - Tool input.
 * @returns Possibly negated result.
 */
function applyReverse(result: number, input: Input): number {
  return input.reverse === true ? -result : result;
}

/**
 * Compares the whole line when the selected key ties.
 *
 * @param a - Left record.
 * @param b - Right record.
 * @param input - Tool input.
 * @returns Sort order.
 */
function compareWholeLine(a: string, b: string, input: Input): number {
  if (input.stable === true) return 0;
  const result: number = a.localeCompare(b);
  return result === 0 ? 0 : applyReverse(result, input);
}

/**
 * Compares one key range, honouring per-key modifiers.
 *
 * @param a - Left record.
 * @param b - Right record.
 * @param spec - Key range.
 * @param input - Tool input.
 * @returns Sort order.
 */
function compareKey(a: string, b: string, spec: KeySpec, input: Input): number {
  const result: number = compareValue(keyText(a, spec, input), keyText(b, spec, input), input, spec);
  if (result === 0) return 0;
  const reverse: boolean = spec.modifiers.has("r") ? !(input.reverse === true) : input.reverse === true;
  return reverse ? -result : result;
}

/**
 * Extracts and normalizes the text covered by one key range.
 *
 * @param value - Record text.
 * @param spec - Key range.
 * @param input - Tool input.
 * @returns Key text.
 */
function keyText(value: string, spec: KeySpec, input: Input): string {
  let text: string = selectFields(value, spec, input);
  if (spec.startChar !== undefined) text = text.slice(Math.max(0, spec.startChar - 1));
  if (spec.endChar !== undefined) text = text.slice(0, Math.max(0, spec.endChar));
  if (spec.modifiers.has("b") || input.ignoreLeadingBlanks === true) text = text.trimStart();
  return text;
}

/**
 * Selects the field range covered by one key.
 *
 * @param value - Record text.
 * @param spec - Key range.
 * @param input - Tool input.
 * @returns Selected field text.
 */
function selectFields(value: string, spec: KeySpec, input: Input): string {
  const fields: string[] = splitFields(value, input.separator);
  return fields.slice(spec.startField - 1, spec.endField ?? fields.length).join(input.separator ?? " ");
}

/**
 * Splits a record into fields on the configured separator or whitespace.
 *
 * @param value - Record text.
 * @param separator - Configured separator, or undefined for whitespace.
 * @returns The field list.
 */
function splitFields(value: string, separator: string | undefined): string[] {
  return separator === undefined ? value.split(/\s+/) : value.split(separator);
}

/**
 * Checks whether a modifier applies globally or on the key.
 *
 * @param spec - Key range, if any.
 * @param modifier - Modifier letter.
 * @param global - Global flag value.
 * @returns Whether the modifier is active.
 */
function enabled(spec: KeySpec | undefined, modifier: string, global: boolean): boolean {
  return spec?.modifiers.has(modifier) === true || global;
}

/**
 * Compares two values with the first active value mode, else normalized text.
 *
 * @param left - Left value.
 * @param right - Right value.
 * @param input - Tool input.
 * @param spec - Key range, if any.
 * @returns Sort order.
 */
function compareValue(left: string, right: string, input: Input, spec?: KeySpec): number {
  const mode: (readonly [string, InputFlag, (a: string, b: string) => number]) | undefined = VALUE_MODES.find(([modifier, flag]: readonly [string, InputFlag, (a: string, b: string) => number]): boolean => enabled(spec, modifier, flag(input)));
  if (mode !== undefined) return mode[2](left, right);
  return normalizeText(left, input, spec).localeCompare(normalizeText(right, input, spec));
}

/**
 * Builds the whole-line key, optionally narrowing to one field.
 *
 * @param value - Record text.
 * @param input - Tool input.
 * @returns Key text.
 */
function key(value: string, input: Input): string {
  let text: string = input.ignoreLeadingBlanks === true ? value.trimStart() : value;
  if (input.field !== undefined) text = splitFields(text, input.separator)[input.field - 1] ?? "";
  return text;
}

/**
 * Applies the active text normalization stages.
 *
 * @param value - Input text.
 * @param input - Tool input.
 * @param spec - Key range, if any.
 * @returns Normalized text.
 */
function normalizeText(value: string, input: Input, spec?: KeySpec): string {
  let text: string = value;
  for (const [modifier, flag, apply] of NORMALIZE_STAGES) if (enabled(spec, modifier, flag(input))) text = apply(text);
  return text;
}

const NON_PRINTING = new RegExp(`[${String.fromCharCode(0)}-${String.fromCharCode(8)}${String.fromCharCode(11)}-${String.fromCharCode(31)}${String.fromCharCode(127)}]`, "g");

/**
 * Parses the leading number of a field.
 *
 * @param value - Field text.
 * @returns Parsed number, or zero.
 */
function numeric(value: string): number {
  const match: RegExpExecArray | null = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(value);
  return match === null ? 0 : Number(match[0]);
}

/**
 * Parses a human-readable size with an optional binary suffix.
 *
 * @param value - Field text.
 * @returns Parsed size, or zero.
 */
function humanNumeric(value: string): number {
  const match: RegExpExecArray | null = /^([+-]?(?:\d+\.?\d*|\.\d+))\s*([KMGTPEZY]?)/i.exec(value);
  if (match === null) return 0;
  const suffix: string = String(match[2]).toUpperCase();
  return Number(match[1]) * 1024 ** (suffix === "" ? 0 : "KMGTPEZY".indexOf(suffix) + 1);
}

/**
 * Compares two names with natural version ordering.
 *
 * @param left - Left name.
 * @param right - Right name.
 * @returns Sort order.
 */
export function versionCompare(left: string, right: string): number {
  const leftParts: [] | RegExpMatchArray = left.match(/\d+|\D+/g) ?? [];
  const rightParts: [] | RegExpMatchArray = right.match(/\d+|\D+/g) ?? [];
  const length: number = Math.max(leftParts.length, rightParts.length);
  for (let index: number = 0; index < length; index++) {
    const result: number = compareVersionPart(leftParts[index], rightParts[index]);
    if (result !== 0) return result;
  }
  return 0;
}

/**
 * Compares one version component, numeric when both are digits.
 *
 * @param a - Left component.
 * @param b - Right component.
 * @returns Sort order.
 */
function compareVersionPart(a: string | undefined, b: string | undefined): number {
  if (a === undefined) return -1;
  if (b === undefined) return 1;
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) return Number(a) - Number(b);
  return a.localeCompare(b);
}
