import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TOptional, TString } from "@sinclair/typebox";
import { FsError } from "../core/errors.js";
import { inputStream } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import { resolveReadTargets as resolveTargets, type InputTarget as Target } from "../core/targets.js";

const FIELDS = {
  string: (description: string): TOptional<TString> => Type.Optional(Type.String({ description })),
  int: (minimum: number, description: string): TOptional<TInteger> => Type.Optional(Type.Integer({ minimum, description })),
  bool: (description: string): TOptional<TBoolean> => Type.Optional(Type.Boolean({ description })),
  list: (description: string): TOptional<TArray<TString>> => Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description })),
};

const Schema = Type.Object(
  {
    paths: FIELDS.list("Files to sort. Omit to read stdin."),
    numeric: FIELDS.bool("Compare numerically (`-n`)."),
    generalNumeric: FIELDS.bool("Compare general numeric values, including exponents (`-g`)."),
    humanNumeric: FIELDS.bool("Compare human-readable sizes such as 1K, 2M (`-h`)."),
    version: FIELDS.bool("Natural version sort (`-V`)."),
    reverse: FIELDS.bool("Reverse the result (`-r`)."),
    unique: FIELDS.bool("Remove duplicate lines (`-u`)."),
    ignoreCase: FIELDS.bool("Fold case (`-f`)."),
    dictionary: FIELDS.bool("Consider only blanks and alphanumerics (`-d`)."),
    ignoreNonPrinting: FIELDS.bool("Ignore non-printing characters (`-i`)."),
    ignoreLeadingBlanks: FIELDS.bool("Ignore leading blanks (`-b`)."),
    stable: FIELDS.bool("Disable the last-resort whole-line comparison (`-s`)."),
    check: FIELDS.bool("Check whether input is sorted (`-c`)."),
    checkQuiet: FIELDS.bool("Check sortedness without output (`-C`)."),
    zeroTerminated: FIELDS.bool("NUL-separated records (`-z`)."),
    keys: FIELDS.list("Sort keys in GNU -k syntax, e.g. 2,2n or 1,1 2.2,2.4."),
    field: FIELDS.int(1, "Sort by this 1-based field (`-k`)."),
    separator: FIELDS.string("Field separator (`-t`). Default: whitespace."),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const sortTool: ToolSpec<Input> = {
  name: "sort",
  description:
    "Sort records with Linux `sort` semantics (`-n`, `-g`, `-h`, `-V`, `-r`, `-u`, `-f`, " +
    "`-d`, `-i`, `-b`, `-s`, `-c`, `-C`, `-z`, `-k` key ranges, `-t`).",
  schema: Schema,
  pipeable: "filter",
  mutates: false,
  async run(ctx: RunContext, input: Input, io: IO): Promise<ToolResult> {
    const keys: KeySpec[] | undefined = input.keys === undefined ? undefined : input.keys.map(parseKey);
    const paths: string[] = input.paths ?? [];
    const targets: Target[] = await resolveTargets(ctx, paths);
    const stream: AsyncGenerator<Buffer> = inputStream(targets.map((target: Target) : string => target.full), io.stdin);
    const separator: "\n" | "\0" = input.zeroTerminated === true ? "\0" : "\n";
    const rows: string[] = await readRecords(stream, separator);

    if (input.check === true || input.checkQuiet === true) {
      return checkRows(
        rows,
        input,
        keys,
      );
    }

    rows.sort((a: string, b: string) : number => compare(
      a,
      b,
      input,
      keys,
    ),
    );
    const result: string[] = input.unique === true ? [...new Set(rows)] : rows;
    return textResult(
      result.map((record: string) : string => `${record}${separator}`).join(""),
      { lines: result.length },
    );
  },
};

/**
 * @param stream -
 * @param separator -
 * @returns
 */
async function readRecords(stream: AsyncIterable<Buffer>, separator: string): Promise<string[]> {
  const rows: string[] = [];
  const recordsStream: AsyncIterable<string> = records(stream, separator);
  for await (const record of recordsStream) rows.push(record);
  return rows;
}

/**
 * @param rows -
 * @param input -
 * @param keys -
 * @returns
 */
function checkRows(rows: string[], input: Input, keys: KeySpec[] | undefined): ToolResult {
  for (let index: number = 1; index < rows.length; index++) {
    const previous: string = String(rows[index - 1]);
    const current: string = String(rows[index]);
    if (compare(
      previous,
      current,
      input,
      keys,
    ) > 0) {
      return textResult(
        input.checkQuiet === true ? "" : `sort: disorder at line ${String(index + 1)}\n`,
        { checked: false, line: index + 1 },
        1,
      );
    }
  }
  return textResult("", { checked: true });
}

/**
 * @param stream -
 * @param separator -
 * @returns
 */
async function* records(
  stream: AsyncIterable<Buffer>,
  separator: string,
): AsyncGenerator<string> {
  let buffer: string = "";
  for await (const chunk of stream) {
    buffer += chunk.toString("utf8");
    for (;;) {
      const index: number = buffer.indexOf(separator);
      if (index < 0) break;
      yield buffer.slice(0, index);
      buffer = buffer.slice(index + separator.length);
    }
  }
  if (buffer.length > 0) yield buffer;
}

interface KeySpec {
  startField: number;
  startChar?: number;
  endField?: number;
  endChar?: number;
  modifiers: Set<string>;
}

type InputFlag = (input: Input) => boolean;
type TextTransform = (text: string) => string;

const VALUE_MODES: readonly (readonly [string, InputFlag, (a: string, b: string) => number])[] = [
  ["V", (input: Input): boolean => input.version === true, versionCompare],
  ["g", (input: Input): boolean => input.generalNumeric === true, (a: string, b: string): number => numeric(a) - numeric(b)],
  ["h", (input: Input): boolean => input.humanNumeric === true, (a: string, b: string): number => humanNumeric(a) - humanNumeric(b)],
  ["n", (input: Input): boolean => input.numeric === true, (a: string, b: string): number => numeric(a) - numeric(b)],
];

const NORMALIZE_STAGES: readonly (readonly [string, InputFlag, TextTransform])[] = [
  ["i", (input: Input): boolean => input.ignoreNonPrinting === true, stripNonPrinting],
  ["d", (input: Input): boolean => input.dictionary === true, stripDictionary],
  ["f", (input: Input): boolean => input.ignoreCase === true, (text: string): string => text.toLowerCase()],
];

/**
 * @param value -
 * @returns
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
 * @param a -
 * @param b -
 * @param input -
 * @param keys -
 * @returns
 */
function compare(a: string, b: string, input: Input, keys?: KeySpec[]): number {
  if (keys === undefined || keys.length === 0) {
    const result: number = compareValue(
      key(a, input),
      key(b, input),
      input,
    );
    if (result !== 0) return applyReverse(result, input);
  } else {
    const result: number = compareKeys(
      a,
      b,
      keys,
      input,
    );
    if (result !== 0) return result;
  }
  return compareWholeLine(
    a,
    b,
    input,
  );
}

/**
 * @param a -
 * @param b -
 * @param keys -
 * @param input -
 * @returns
 */
function compareKeys(a: string, b: string, keys: KeySpec[], input: Input): number {
  let result: number = 0;
  for (const spec of keys) {
    if (result !== 0) break;
    result = compareKey(
      a,
      b,
      spec,
      input,
    );
  }
  return result;
}

/**
 * @param result -
 * @param input -
 * @returns
 */
function applyReverse(result: number, input: Input): number {
  return input.reverse === true ? -result : result;
}

/**
 * @param a -
 * @param b -
 * @param input -
 * @returns
 */
function compareWholeLine(a: string, b: string, input: Input): number {
  if (input.stable === true) return 0;
  const result: number = a.localeCompare(b);
  return result === 0 ? 0 : applyReverse(result, input);
}

/**
 * @param a -
 * @param b -
 * @param spec -
 * @param input -
 * @returns
 */
function compareKey(a: string, b: string, spec: KeySpec, input: Input): number {
  const left: string = keyText(
    a,
    spec,
    input,
  );
  const right: string = keyText(
    b,
    spec,
    input,
  );
  const result: number = compareValue(
    left,
    right,
    input,
    spec,
  );
  if (result === 0) return 0;
  const reverse: boolean = spec.modifiers.has("r") ? !(input.reverse === true) : input.reverse === true;
  return reverse ? -result : result;
}

/**
 * @param value -
 * @param spec -
 * @param input -
 * @returns
 */
function keyText(value: string, spec: KeySpec, input: Input): string {
  let text: string = selectFields(
    value,
    spec,
    input,
  );
  if (spec.startChar !== undefined) text = text.slice(Math.max(0, spec.startChar - 1));
  if (spec.endChar !== undefined) text = text.slice(0, Math.max(0, spec.endChar));
  if (spec.modifiers.has("b") || input.ignoreLeadingBlanks === true) text = text.trimStart();
  return text;
}

/**
 * @param value -
 * @param spec -
 * @param input -
 * @returns
 */
function selectFields(value: string, spec: KeySpec, input: Input): string {
  const fields: string[] = splitFields(value, input.separator);
  return fields
    .slice(spec.startField - 1, spec.endField ?? fields.length)
    .join(input.separator ?? " ");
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
 * @param spec -
 * @param modifier -
 * @param global -
 * @returns
 */
function enabled(spec: KeySpec | undefined, modifier: string, global: boolean): boolean {
  return spec?.modifiers.has(modifier) === true || global;
}

/**
 * @param left -
 * @param right -
 * @param input -
 * @param spec -
 * @returns
 */
function compareValue(left: string, right: string, input: Input, spec?: KeySpec): number {
  const mode: (readonly [string, InputFlag, (a: string, b: string) => number]) | undefined =
    VALUE_MODES.find(([modifier, flag]: readonly [string, InputFlag, (a: string, b: string) => number]): boolean => enabled(spec, modifier, flag(input)));
  if (mode !== undefined) return mode[2](left, right);
  return normalizeText(
    left,
    input,
    spec,
  ).localeCompare(normalizeText(
    right,
    input,
    spec,
  ));
}

/**
 * @param value -
 * @param input -
 * @returns
 */
function key(value: string, input: Input): string {
  let text: string = input.ignoreLeadingBlanks === true ? value.trimStart() : value;
  if (input.field !== undefined) text = splitFields(text, input.separator)[input.field - 1] ?? "";
  return text;
}

/**
 * @param value -
 * @param input -
 * @param spec -
 * @returns
 */
function normalizeText(value: string, input: Input, spec?: KeySpec): string {
  let text: string = value;
  for (const [modifier, flag, apply] of NORMALIZE_STAGES) {
    if (enabled(spec, modifier, flag(input))) text = apply(text);
  }
  return text;
}

/**
 * @param code -
 * @returns
 */
function isNonPrinting(code: number): boolean {
  return code <= 0x08 || (code >= 0x0b && code <= 0x1f) || code === 0x7f;
}

/**
 * @param value -
 * @param input -
 * @param spec -
 * @returns
 */
function stripNonPrinting(value: string): string {
  let result: string = "";
  for (let index: number = 0; index < value.length; index++) {
    const code: number = value.charCodeAt(index);
    if (!isNonPrinting(code)) result += value.charAt(index);
  }
  return result;
}

/**
 * @param value -
 * @returns
 */
function stripDictionary(value: string): string {
  return value.replaceAll(/[^A-Za-z0-9\s]/g, "");
}

/**
 * @param value -
 * @returns
 */
function numeric(value: string): number {
  const match: RegExpExecArray | null = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(value);
  return match === null ? 0 : Number(match[0]);
}

/**
 * @param value -
 * @returns
 */
function humanNumeric(value: string): number {
  const match: RegExpExecArray | null = /^([+-]?(?:\d+\.?\d*|\.\d+))\s*([KMGTPEZY]?)/i.exec(value);
  if (match === null) return 0;
  const number: number = Number(match[1]);
  const suffix: string = String(match[2]).toUpperCase();
  const power: number = suffix === "" ? 0 : "KMGTPEZY".indexOf(suffix) + 1;
  return number * 1024 ** power;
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
 * @param a -
 * @param b -
 * @returns
 */
function compareVersionPart(a: string | undefined, b: string | undefined): number {
  if (a === undefined) return -1;
  if (b === undefined) return 1;
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) return Number(a) - Number(b);
  return a.localeCompare(b);
}
