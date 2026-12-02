import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import { FsError } from "../core/errors.js";
import { codePoints } from "../core/format.js";
import { inputStream, lines } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; set1: TString; set2: TOptional<TString>; delete: TOptional<TBoolean>; squeeze: TOptional<TBoolean>; complement: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to read. Omit to read stdin." })),
    set1: Type.String({ description: "Source character set." }),
    set2: Type.Optional(Type.String({ description: "Replacement character set." })),
    delete: Type.Optional(Type.Boolean({ description: "Delete characters in set1 (`-d`)." })),
    squeeze: Type.Optional(Type.Boolean({ description: "Squeeze repeated characters (`-s`)." })),
    complement: Type.Optional(Type.Boolean({ description: "Use the complement of set1 (`-c`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface Target {
  requested: string;
  full: string;
  target: ResolvedTarget;
}

interface TranslateOptions {
  delete: boolean;
  squeeze: boolean;
}

export const trTool: ToolSpec<Input> = {
  name: "tr",
  description:
    "Translate or delete characters with Linux `tr` semantics (`-d`, `-s`, `-c`) and simple ranges/classes.",
  schema: Schema,
  pipeable: "filter",
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; complement?: boolean; delete?: boolean; set2?: string; squeeze?: boolean; set1: string; }, io: IO) : Promise<ToolResult> {
    const paths: string[] = input.paths ?? [];
    const targets: Target[] = await resolveTargets(ctx, paths);
    const source: string[] = input.complement === true ? complement(expandSet(input.set1)) : expandSet(input.set1);
    const replacement: string[] = input.set2 === undefined ? [] : expandSet(input.set2);
    const options: TranslateOptions = {
      delete: input.delete === true,
      squeeze: input.squeeze === true,
    };
    const output: string[] = [];
    const lineStream: AsyncIterable<{ text: string; newline: boolean; }> = lines(inputStream(targets.map((target: Target) : string => target.full), io.stdin));
    for await (const line of lineStream) {
      output.push(translateLine(
        line.text,
        source,
        replacement,
        options,
      ));
    }
    return textResult(output.map((line: string) : string => `${line}\n`).join(""), { lines: output.length });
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
 * @param {string} text
 * @param {string[]} source
 * @param {string[]} replacement
 * @param {TranslateOptions} options
 * @returns {string}
 */
function translateLine(text: string, source: string[], replacement: string[], options: TranslateOptions): string {
  let output: string = "";
  let previous: string = "";
  const chars: string[] = codePoints(text);
  for (const char of chars) {
    if (options.delete) {
      if (source.includes(char)) continue;
      output += char;
      continue;
    }
    const mapped: string = mapChar(
      char,
      source,
      replacement,
    );
    if (options.squeeze && mapped === previous && source.includes(char)) continue;
    output += mapped;
    previous = mapped;
  }
  return output;
}

/**
 * @param {string} char
 * @param {string[]} source
 * @param {string[]} replacement
 * @returns {string}
 */
function mapChar(char: string, source: string[], replacement: string[]): string {
  const index: number = source.indexOf(char);
  if (index < 0) return char;
  const mapped: string | undefined = replacement[Math.min(index, replacement.length - 1)];
  return mapped ?? char;
}

/**
 * Expands a tr character set expression.
 *
 * @param {string} value
 * @returns {string[]}
 */
function expandSet(value: string): string[] {
  const output: string[] = [];
  let index: number = 0;
  while (index < value.length) {
    index += expandAt(
      value,
      index,
      output,
    );
  }
  return output;
}

/**
 * @param {string} value
 * @param {number} index
 * @param {string[]} output
 * @returns {number}
 */
function expandAt(value: string, index: number, output: string[]): number {
  const char: string = value.charAt(index);
  if (char === "\\") {
    return expandEscape(
      value,
      index,
      output,
    );
  }
  if (char === "[" && value[index + 1] === ":") {
    return expandClass(
      value,
      index,
      output,
    );
  }
  if (value[index + 1] === "-" && value[index + 2] !== undefined) {
    expandRange(
      value,
      index,
      output,
    );
    return 3;
  }
  output.push(char);
  return 1;
}

/**
 * @param {string} value
 * @param {number} index
 * @param {string[]} output
 * @returns {number}
 */
function expandEscape(value: string, index: number, output: string[]): number {
  const next: string | undefined = value[index + 1];
  if (next === undefined) throw new FsError("trailing escape in set.", "invalid");
  output.push(next === "n" ? "\n" : next === "t" ? "\t" : next === "r" ? "\r" : next);
  return 2;
}

/**
 * @param {string} value
 * @param {number} index
 * @param {string[]} output
 * @returns {number}
 */
function expandClass(value: string, index: number, output: string[]): number {
  const end: number = value.indexOf(":]", index + 2);
  if (end < 0) throw new FsError("unterminated character class.", "invalid");
  output.push(...characterClass(value.slice(index + 2, end)));
  return end + 2 - index;
}

/**
 * @param {string} value
 * @param {number} index
 * @param {string[]} output
 */
function expandRange(value: string, index: number, output: string[]): void {
  const start: number = Number(value.codePointAt(index));
  const end: number = Number(value.codePointAt(index + 2));
  if (end < start) throw new FsError("invalid set range.", "invalid");
  for (let code: number = start; code <= end; code++) output.push(String.fromCodePoint(code));
}

/**
 * @param {string} name
 * @returns {string[]}
 */
function characterClass(name: string): string[] {
  const ranges: Record<string, [number, number]> = {
    alpha: [65, 122],
    digit: [48, 57],
    upper: [65, 90],
    lower: [97, 122],
    space: [9, 32],
  };
  const range: [number, number] | undefined = ranges[name];
  if (range === undefined) throw new FsError(`Unknown character class: ${name}`, "invalid");
  const output: string[] = [];
  for (let code: number = range[0]; code <= range[1]; code++) {
    if (name === "alpha" && code > 90 && code < 97) continue;
    output.push(String.fromCharCode(code));
  }
  return output;
}

/**
 * @param {string[]} set
 * @returns {string[]}
 */
function complement(set: string[]): string[] {
  const output: string[] = [];
  for (let code: number = 0; code < 256; code++) {
    const char: string = String.fromCharCode(code);
    if (!set.includes(char)) output.push(char);
  }
  return output;
}
