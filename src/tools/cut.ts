import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import { FsError } from "../core/errors.js";
import { codePoints } from "../core/format.js";
import { inputStream, lines } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; fields: TOptional<TString>; characters: TOptional<TString>; bytes: TOptional<TString>; delimiter: TOptional<TString>; outputDelimiter: TOptional<TString>; complement: TOptional<TBoolean>; onlyDelimited: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to read. Omit to read stdin." })),
    fields: Type.Optional(Type.String({ description: "Field list, e.g. 1,3-5 (`-f`)." })),
    characters: Type.Optional(Type.String({ description: "Character list (`-c`)." })),
    bytes: Type.Optional(Type.String({ description: "Byte list (`-b`)." })),
    delimiter: Type.Optional(Type.String({ description: "Input field delimiter (`-d`). Default: tab." })),
    outputDelimiter: Type.Optional(Type.String({ description: "Output field delimiter (`--output-delimiter`)." })),
    complement: Type.Optional(Type.Boolean({ description: "Select the complement (`--complement`)." })),
    onlyDelimited: Type.Optional(Type.Boolean({ description: "Print lines without the delimiter unchanged (`-s`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

type CutMode = "fields" | "chars" | "bytes";

interface CutTarget {
  requested: string;
  full: string;
  target: ResolvedTarget;
}

export const cutTool: ToolSpec<Input> = {
  name: "cut",
  description:
    "Select fields, characters or bytes with Linux `cut` semantics (`-f`, `-c`, `-b`, `-d`, " +
    "`--complement`, `--output-delimiter`, `-s`).",
  schema: Schema,
  pipeable: "filter",
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; outputDelimiter?: string; bytes?: string; fields?: string; characters?: string; delimiter?: string; complement?: boolean; onlyDelimited?: boolean; }, io: IO) : Promise<ToolResult> {
    const { mode, spec }: { mode: CutMode; spec: string } = selectMode(input);
    const ranges: { start: number; end: number; }[] = parseRanges(spec);
    const targets: CutTarget[] = await resolveTargets(ctx, input.paths ?? []);
    await assertCutTargets(ctx, targets);

    const output: string[] = [];
    const lineStream: AsyncIterable<{ text: string; newline: boolean; }> = lines(inputStream(targets.map((target: CutTarget) : string => target.full), io.stdin));
    for await (const line of lineStream) {
      output.push(cutLine(
        line.text,
        mode,
        input,
        ranges,
      ));
    }
    return textResult(output.map((line: string) : string => `${line}\n`).join(""), { lines: output.length });
  },
};

/**
 * Picks the selection mode and its field list. The order follows the tool's
 * documented precedence: fields, then characters, then bytes.
 *
 * @param {Input} input
 * @returns {{ mode: CutMode; spec: string }}
 */
function selectMode(input: Input): { mode: CutMode; spec: string } {
  if (input.fields !== undefined) return { mode: "fields", spec: input.fields };
  if (input.characters !== undefined) return { mode: "chars", spec: input.characters };
  if (input.bytes !== undefined) return { mode: "bytes", spec: input.bytes };
  throw new FsError("cut requires fields, characters, or bytes.", "invalid");
}

/**
 * @param {RunContext} ctx
 * @param {string[]} paths
 * @returns {Promise<CutTarget[]>}
 */
async function resolveTargets(ctx: RunContext, paths: string[]): Promise<CutTarget[]> {
  const targets: CutTarget[] = [];
  for (const requested of paths) {
    const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    targets.push({
      requested,
      full: target.full,
      target,
    });
  }
  return targets;
}

/**
 * @param {RunContext} ctx
 * @param {CutTarget[]} targets
 * @returns {Promise<void>}
 */
async function assertCutTargets(ctx: RunContext, targets: CutTarget[]): Promise<void> {
  if (targets.length === 0) return;
  await ctx.permission.assert(targets.map(({ target }: CutTarget) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
}

/**
 * @param {string} text
 * @param {CutMode} mode
 * @param {Input} input
 * @param {{ start: number; end: number }[]} ranges
 * @returns {string}
 */
function cutLine(
  text: string,
  mode: CutMode,
  input: Input,
  ranges: { start: number; end: number }[],
): string {
  if (mode === "fields") return cutFieldLine(
    text,
    input,
    ranges,
  );
  return select(
    unitsOf(text, mode),
    ranges,
    input.complement === true,
  ).join("");
}

/**
 * @param {string} text
 * @param {Input} input
 * @param {{ start: number; end: number }[]} ranges
 * @returns {string}
 */
function cutFieldLine(
  text: string,
  input: Input,
  ranges: { start: number; end: number }[],
): string {
  const delimiter: string = input.delimiter ?? "\t";
  if (input.onlyDelimited === true && !text.includes(delimiter)) return text;
  const fields: string[] = text.split(delimiter);
  return select(
    fields,
    ranges,
    input.complement === true,
  ).join(input.outputDelimiter ?? delimiter);
}

/**
 * @param {string} text
 * @param {CutMode} mode
 * @returns {string[]}
 */
function unitsOf(text: string, mode: CutMode): string[] {
  return mode === "chars" ? codePoints(text) : [...Buffer.from(text, "utf8")].map((byte: number) : string => String.fromCharCode(byte));
}

/**
 * Parses cut-style field or character ranges.
 *
 * @param {string} value
 * @returns {Array<{ start: number; end: number }>}
 */
function parseRanges(value: string): { start: number; end: number }[] {
  const ranges: { start: number; end: number }[] = [];
  const parts: string[] = value.split(",");
  for (const part of parts) {
    if (part.length === 0) continue;
    const match: RegExpExecArray | null = /^(\d+)(?:-(\d*))?$/.exec(part);
    if (!match) throw new FsError(`Invalid field list: ${value}`, "invalid");
    const start: number = Number(match[1]);
    const end: number = rangeEnd(start, match[2]);
    if (start < 1 || end < start) throw new FsError(`Invalid field range: ${part}`, "invalid");
    ranges.push({ start, end });
  }
  if (ranges.length === 0) throw new FsError(`Invalid field list: ${value}`, "invalid");
  return ranges;
}

/**
 * @param {number} start
 * @param {string | undefined} endText
 * @returns {number}
 */
function rangeEnd(start: number, endText: string | undefined): number {
  if (endText === undefined) return start;
  if (endText === "") return Number.POSITIVE_INFINITY;
  return Number(endText);
}

/**
 * @param {T[]} items
 * @param {{ start: number; end: number }[]} ranges
 * @param {boolean} complement
 * @returns {T[]}
 */
function select<T>(items: T[], ranges: { start: number; end: number }[], complement: boolean): T[] {
  const output: T[] = [];
  for (let index: number = 0; index < items.length; index++) {
    const position: number = index + 1;
    const selected: boolean = ranges.some((range: { start: number; end: number; }) : boolean => position >= range.start && position <= range.end);
    if (selected !== complement) output.push(items[index] as T);
  }
  return output;
}
