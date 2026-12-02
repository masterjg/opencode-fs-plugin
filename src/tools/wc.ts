import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import { codePointLength } from "../core/format.js";
import { collect, inputStream, readFiles } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; lines: TOptional<TBoolean>; words: TOptional<TBoolean>; bytes: TOptional<TBoolean>; chars: TOptional<TBoolean>; maxLineLength: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to count. Omit to read stdin." })),
    lines: Type.Optional(Type.Boolean({ description: "Count lines (`-l`)." })),
    words: Type.Optional(Type.Boolean({ description: "Count words (`-w`)." })),
    bytes: Type.Optional(Type.Boolean({ description: "Count bytes (`-c`)." })),
    chars: Type.Optional(Type.Boolean({ description: "Count characters (`-m`)." })),
    maxLineLength: Type.Optional(Type.Boolean({ description: "Print the longest line length (`-L`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface Counts {
  lines: number;
  words: number;
  bytes: number;
  chars: number;
  maxLine: number;
}

interface Target {
  requested: string;
  full: string;
  target: ResolvedTarget;
}

interface NamedCounts {
  name: string;
  counts: Counts;
}

export const wcTool: ToolSpec<Input> = {
  name: "wc",
  description:
    "Count lines, words, bytes, characters or maximum line length with Linux `wc` semantics " +
    "(`-l`, `-w`, `-c`, `-m`, `-L`).",
  schema: Schema,
  pipeable: "sink",
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; lines?: boolean; bytes?: boolean; words?: boolean; chars?: boolean; maxLineLength?: boolean; }, io: IO) : Promise<ToolResult> {
    const paths: string[] = input.paths ?? [];
    const targets: Target[] = await resolveTargets(ctx, paths);
    const results: NamedCounts[] = await measureTargets(
      targets,
      io,
    );
    const total: Counts = sumCounts(results);
    if (results.length > 1) results.push({ name: "total", counts: total });

    const defaults: boolean = !wantsAny(input);
    const rows: string[] = results.map((result: NamedCounts) : string => format(
      result.counts,
      result.name,
      input,
      defaults,
    ),
    );
    return textResult(`${rows.join("\n")}\n`, { total });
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
 * @param {Target[]} targets
 * @param {IO} io
 * @returns {Promise<NamedCounts[]>}
 */
async function measureTargets(targets: Target[], io: IO): Promise<NamedCounts[]> {
  if (targets.length === 0) {
    return [{ name: "", counts: count(await collect(inputStream([], io.stdin))) }];
  }
  const results: NamedCounts[] = [];
  for (const target of targets) {
    results.push({ name: target.requested, counts: count(await collect(readFiles([target.full]))) });
  }
  return results;
}

/**
 * @param {NamedCounts[]} results
 * @returns {Counts}
 */
function sumCounts(results: NamedCounts[]): Counts {
  return results.reduce(
    (sum: Counts, result: NamedCounts) : Counts => ({
      lines: sum.lines + result.counts.lines,
      words: sum.words + result.counts.words,
      bytes: sum.bytes + result.counts.bytes,
      chars: sum.chars + result.counts.chars,
      maxLine: Math.max(sum.maxLine, result.counts.maxLine),
    }),
    {
      lines: 0,
      words: 0,
      bytes: 0,
      chars: 0,
      maxLine: 0,
    },
  );
}

/**
 * @param {Input} input
 * @returns {boolean}
 */
function wantsAny(input: Input): boolean {
  return input.lines === true || input.words === true || input.bytes === true || input.chars === true || input.maxLineLength === true;
}

/**
 * @param {Buffer} data
 * @returns {Counts}
 */
function count(data: Buffer): Counts {
  const text: string = data.toString("utf8");
  const lines: number = text.length === 0 ? 0 : text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
  const words: number = text.trim().length === 0 ? 0 : text.trim().split(/\s+/).length;
  const maxLine: number = text.split("\n").reduce((max: number, line: string) : number => Math.max(max, codePointLength(line)), 0);
  return {
    lines,
    words,
    bytes: data.length,
    chars: codePointLength(text),
    maxLine,
  };
}

/**
 * @param {Counts} counts
 * @param {Input} input
 * @param {boolean} defaults
 * @returns {[boolean, number][]}
 */
function columns(counts: Counts, input: Input, defaults: boolean): [boolean, number][] {
  return [
    [defaults || input.lines === true, counts.lines],
    [defaults || input.words === true, counts.words],
    [defaults || input.bytes === true, counts.bytes],
    [input.chars === true, counts.chars],
    [input.maxLineLength === true, counts.maxLine],
  ];
}

/**
 * @param {Counts} counts
 * @param {string} name
 * @param {Input} input
 * @param {boolean} defaults
 * @returns {string}
 */
function format(counts: Counts, name: string, input: Input, defaults: boolean): string {
  const values: number[] = [];
  const entries: [boolean, number][] = columns(
    counts,
    input,
    defaults,
  );
  for (const [enabled, value] of entries) {
    if (enabled) values.push(value);
  }
  return `${values.map((value: number) : string => String(value).padStart(7)).join(" ")}${name === "" ? "" : ` ${name}`}`;
}
