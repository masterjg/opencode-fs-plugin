import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import { FsError } from "../core/errors.js";
import { inputStream } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; numeric: TOptional<TBoolean>; generalNumeric: TOptional<TBoolean>; humanNumeric: TOptional<TBoolean>; version: TOptional<TBoolean>; reverse: TOptional<TBoolean>; unique: TOptional<TBoolean>; ignoreCase: TOptional<TBoolean>; dictionary: TOptional<TBoolean>; ignoreNonPrinting: TOptional<TBoolean>; ignoreLeadingBlanks: TOptional<TBoolean>; stable: TOptional<TBoolean>; check: TOptional<TBoolean>; checkQuiet: TOptional<TBoolean>; zeroTerminated: TOptional<TBoolean>; keys: TOptional<TArray<TString>>; field: TOptional<TInteger>; separator: TOptional<TString>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to sort. Omit to read stdin." })),
    numeric: Type.Optional(Type.Boolean({ description: "Compare numerically (`-n`)." })),
    generalNumeric: Type.Optional(Type.Boolean({ description: "Compare general numeric values, including exponents (`-g`)." })),
    humanNumeric: Type.Optional(Type.Boolean({ description: "Compare human-readable sizes such as 1K, 2M (`-h`)." })),
    version: Type.Optional(Type.Boolean({ description: "Natural version sort (`-V`)." })),
    reverse: Type.Optional(Type.Boolean({ description: "Reverse the result (`-r`)." })),
    unique: Type.Optional(Type.Boolean({ description: "Remove duplicate lines (`-u`)." })),
    ignoreCase: Type.Optional(Type.Boolean({ description: "Fold case (`-f`)." })),
    dictionary: Type.Optional(Type.Boolean({ description: "Consider only blanks and alphanumerics (`-d`)." })),
    ignoreNonPrinting: Type.Optional(Type.Boolean({ description: "Ignore non-printing characters (`-i`)." })),
    ignoreLeadingBlanks: Type.Optional(Type.Boolean({ description: "Ignore leading blanks (`-b`)." })),
    stable: Type.Optional(Type.Boolean({ description: "Disable the last-resort whole-line comparison (`-s`)." })),
    check: Type.Optional(Type.Boolean({ description: "Check whether input is sorted (`-c`)." })),
    checkQuiet: Type.Optional(Type.Boolean({ description: "Check sortedness without output (`-C`)." })),
    zeroTerminated: Type.Optional(Type.Boolean({ description: "NUL-separated records (`-z`)." })),
    keys: Type.Optional(
      Type.Array(Type.String({ minLength: 1 }), {
        description: "Sort keys in GNU -k syntax, e.g. 2,2n or 1,1 2.2,2.4.",
      }),
    ),
    field: Type.Optional(Type.Integer({ minimum: 1, description: "Sort by this 1-based field (`-k`)." })),
    separator: Type.Optional(Type.String({ description: "Field separator (`-t`). Default: whitespace." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface Target {
  requested: string;
  full: string;
  target: ResolvedTarget;
}

export const sortTool: ToolSpec<Input> = {
  name: "sort",
  description:
    "Sort records with Linux `sort` semantics (`-n`, `-g`, `-h`, `-V`, `-r`, `-u`, `-f`, " +
    "`-d`, `-i`, `-b`, `-s`, `-c`, `-C`, `-z`, `-k` key ranges, `-t`).",
  schema: Schema,
  pipeable: "filter",
  mutates: false,
  async run(ctx: RunContext, input: { reverse?: boolean; keys?: string[]; paths?: string[]; ignoreCase?: boolean; separator?: string; zeroTerminated?: boolean; numeric?: boolean; generalNumeric?: boolean; humanNumeric?: boolean; version?: boolean; unique?: boolean; dictionary?: boolean; ignoreNonPrinting?: boolean; ignoreLeadingBlanks?: boolean; stable?: boolean; check?: boolean; checkQuiet?: boolean; field?: number; }, io: IO) : Promise<ToolResult> {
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
 * @param {RunContext} ctx
 * @param {string[]} paths
 * @returns {Promise<Target[]>}
 */
async function resolveTargets(ctx: RunContext, paths: string[]): Promise<Target[]> {
  const targets: Target[] = [];
  for (const requested of paths) {
    const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    targets.push({
      requested,
      full: target.full,
      target,
    });
  }
  if (targets.length > 0) {
    await ctx.permission.assert(targets.map(({ target }: Target) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
  }
  return targets;
}

/**
 * @param {AsyncIterable<Buffer>} stream
 * @param {string} separator
 * @returns {Promise<string[]>}
 */
async function readRecords(stream: AsyncIterable<Buffer>, separator: string): Promise<string[]> {
  const rows: string[] = [];
  const recordsStream: AsyncIterable<string> = records(stream, separator);
  for await (const record of recordsStream) rows.push(record);
  return rows;
}

/**
 * @param {string[]} rows
 * @param {Input} input
 * @param {KeySpec[] | undefined} keys
 * @returns {ToolResult}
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
 * @param {AsyncIterable<Buffer>} stream
 * @param {string} separator
 * @returns {AsyncGenerator<string>}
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

/**
 * @param {string} value
 * @returns {KeySpec}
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
 * @param {string} a
 * @param {string} b
 * @param {Input} input
 * @param {KeySpec[]} [keys]
 * @returns {number}
 */
function compare(a: string, b: string, input: Input, keys?: KeySpec[]): number {
  const result: number = comparePrimary(
    a,
    b,
    input,
    keys,
  );
  if (result !== 0) return result;
  return compareWholeLine(
    a,
    b,
    input,
  );
}

/**
 * @param {string} a
 * @param {string} b
 * @param {Input} input
 * @param {KeySpec[]} [keys]
 * @returns {number}
 */
function comparePrimary(a: string, b: string, input: Input, keys?: KeySpec[]): number {
  if (keys === undefined || keys.length === 0) {
    const result: number = compareValue(
      key(a, input),
      key(b, input),
      input,
    );
    return result === 0 ? 0 : applyReverse(result, input);
  }
  return compareKeys(
    a,
    b,
    keys,
    input,
  );
}

/**
 * @param {string} a
 * @param {string} b
 * @param {KeySpec[]} keys
 * @param {Input} input
 * @returns {number}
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
 * @param {number} result
 * @param {Input} input
 * @returns {number}
 */
function applyReverse(result: number, input: Input): number {
  return input.reverse === true ? -result : result;
}

/**
 * @param {string} a
 * @param {string} b
 * @param {Input} input
 * @returns {number}
 */
function compareWholeLine(a: string, b: string, input: Input): number {
  if (input.stable === true) return 0;
  const result: number = a.localeCompare(b);
  return result === 0 ? 0 : applyReverse(result, input);
}

/**
 * @param {string} a
 * @param {string} b
 * @param {KeySpec} spec
 * @param {Input} input
 * @returns {number}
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
 * @param {string} value
 * @param {KeySpec} spec
 * @param {Input} input
 * @returns {string}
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
 * @param {string} value
 * @param {KeySpec} spec
 * @param {Input} input
 * @returns {string}
 */
function selectFields(value: string, spec: KeySpec, input: Input): string {
  const fields: string[] = input.separator === undefined ? value.split(/\s+/) : value.split(input.separator);
  return fields
    .slice(spec.startField - 1, spec.endField ?? fields.length)
    .join(input.separator ?? " ");
}

/**
 * @param {KeySpec | undefined} spec
 * @param {string} modifier
 * @param {boolean} global
 * @returns {boolean}
 */
function enabled(spec: KeySpec | undefined, modifier: string, global: boolean): boolean {
  return spec?.modifiers.has(modifier) === true || global;
}

/**
 * @param {string} left
 * @param {string} right
 * @param {Input} input
 * @param {KeySpec} [spec]
 * @returns {number}
 */
function compareValue(left: string, right: string, input: Input, spec?: KeySpec): number {
  if (enabled(
    spec,
    "V",
    input.version === true,
  )) {
    return versionCompare(left, right);
  }
  if (enabled(
    spec,
    "g",
    input.generalNumeric === true,
  )) {
    return numeric(left) - numeric(right);
  }
  if (enabled(
    spec,
    "h",
    input.humanNumeric === true,
  )) {
    return humanNumeric(left) - humanNumeric(right);
  }
  if (enabled(
    spec,
    "n",
    input.numeric === true,
  )) {
    return numeric(left) - numeric(right);
  }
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
 * @param {string} value
 * @param {Input} input
 * @returns {string}
 */
function key(value: string, input: Input): string {
  let text: string = input.ignoreLeadingBlanks === true ? value.trimStart() : value;
  if (input.field !== undefined) {
    const fields: string[] = input.separator === undefined ? text.split(/\s+/) : text.split(input.separator);
    text = fields[input.field - 1] ?? "";
  }
  return text;
}

/**
 * @param {string} value
 * @param {Input} input
 * @param {KeySpec} [spec]
 * @returns {string}
 */
function normalizeText(value: string, input: Input, spec?: KeySpec): string {
  let text: string = stripNonPrinting(
    value,
    input,
    spec,
  );
  text = stripDictionary(
    text,
    input,
    spec,
  );
  return foldCase(
    text,
    input,
    spec,
  );
}

/**
 * @param {number} code
 * @returns {boolean}
 */
function isNonPrinting(code: number): boolean {
  return code <= 0x08 || (code >= 0x0b && code <= 0x1f) || code === 0x7f;
}

/**
 * @param {string} value
 * @param {Input} input
 * @param {KeySpec} [spec]
 * @returns {string}
 */
function stripNonPrinting(value: string, input: Input, spec?: KeySpec): string {
  if (!enabled(
    spec,
    "i",
    input.ignoreNonPrinting === true,
  )) return value;
  let result: string = "";
  for (let index: number = 0; index < value.length; index++) {
    const code: number = value.charCodeAt(index);
    if (!isNonPrinting(code)) result += value.charAt(index);
  }
  return result;
}

/**
 * @param {string} value
 * @param {Input} input
 * @param {KeySpec} [spec]
 * @returns {string}
 */
function stripDictionary(value: string, input: Input, spec?: KeySpec): string {
  return enabled(
    spec,
    "d",
    input.dictionary === true,
  ) ? value.replaceAll(/[^A-Za-z0-9\s]/g, "") : value;
}

/**
 * @param {string} value
 * @param {Input} input
 * @param {KeySpec} [spec]
 * @returns {string}
 */
function foldCase(value: string, input: Input, spec?: KeySpec): string {
  return enabled(
    spec,
    "f",
    input.ignoreCase === true,
  ) ? value.toLowerCase() : value;
}

/**
 * @param {string} value
 * @returns {number}
 */
function numeric(value: string): number {
  const match: RegExpExecArray | null = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(value);
  return match === null ? 0 : Number(match[0]);
}

/**
 * @param {string} value
 * @returns {number}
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
 * @param {string} left
 * @param {string} right
 * @returns {number}
 */
function versionCompare(left: string, right: string): number {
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
 * @param {string | undefined} a
 * @param {string | undefined} b
 * @returns {number}
 */
function compareVersionPart(a: string | undefined, b: string | undefined): number {
  if (a === undefined) return -1;
  if (b === undefined) return 1;
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) return Number(a) - Number(b);
  return a.localeCompare(b);
}
