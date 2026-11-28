/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import { FsError } from "../core/errors.js";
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

export const trTool: ToolSpec<Input> = {
  name: "tr",
  description:
    "Translate or delete characters with Linux `tr` semantics (`-d`, `-s`, `-c`) and simple ranges/classes.",
  schema: Schema,
  pipeable: "filter",
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; complement?: boolean; delete?: boolean; set2?: string; squeeze?: boolean; set1: string; }, io: IO) : Promise<ToolResult> {
    const paths: string[] = input.paths ?? [];
    const targets: Array<{ requested: string; full: string; target: ResolvedTarget }> = [];
    for (const requested of (((paths as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
      const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
      targets.push({ requested, full: target.full, target });
    }
    if (targets.length > 0) {
      await ctx.permission.assert(targets.map(({ target }: { requested: string; full: string; target: ResolvedTarget; }) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
    }

    const source: string[] = input.complement === true ? complement(expandSet(input.set1)) : expandSet(input.set1);
    const replacement: string[] = input.set2 === undefined ? [] : expandSet(input.set2);
    const output: string[] = [];
    for await (const line of (((lines(inputStream(targets.map((target: { requested: string; full: string; target: ResolvedTarget; }) : string => target.full), io.stdin)) as unknown as AsyncIterable<{ text: string; newline: boolean; }>) as unknown as AsyncIterable<{ text: string; newline: boolean; }>) as unknown as AsyncIterable<{ text: string; newline: boolean; }>)) {
      let text: string = "";
      let previous: string = "";
      for (const char of ((([...line.text] as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
        if (input.delete === true) {
          if (source.includes(char)) continue;
          text += char;
        } else {
          const index: number = source.indexOf(char);
          const mapped: string = index >= 0 && replacement.length > 0 ? replacement[Math.min(index, replacement.length - 1)] as string : char;
          if (input.squeeze === true && mapped === previous && source.includes(char)) continue;
          text += mapped;
          previous = mapped;
        }
      }
      output.push(text);
    }
    return textResult(output.map((line: string) : string => `${line}\n`).join(""), { lines: output.length });
  },
};

/**
 * Expands a tr character set expression.
 *
 * @param {string} value
 * @returns {string[]}
 */
export function expandSet(value: string): string[] {
  const output: string[] = [];
  for (let index: number = 0; index < value.length; index++) {
    const char: string = value[index] as string;
    if (char === "\\") {
      const next: string | undefined = value[++index];
      if (next === undefined) throw new FsError("trailing escape in set.", "invalid");
      /* v8 ignore next */
      output.push(next === "n" ? "\n" : next === "t" ? "\t" : next === "r" ? "\r" : next);
      continue;
    }
    if (char === "[" && value[index + 1] === ":") {
      const end: number = value.indexOf(":]", index + 2);
      if (end < 0) throw new FsError("unterminated character class.", "invalid");
      output.push(...characterClass(value.slice(index + 2, end)));
      index = end + 1;
      continue;
    }
    if (value[index + 1] === "-" && value[index + 2] !== undefined) {
      const start: number = char.codePointAt(0) as number;
      const end: number = value.codePointAt(index + 2) as number;
      if (end < start) throw new FsError("invalid set range.", "invalid");
      for (let code: number = start; code <= end; code++) output.push(String.fromCodePoint(code));
      index += 2;
      continue;
    }
    output.push(char);
  }
  return output;
}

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

function complement(set: string[]): string[] {
  const output: string[] = [];
  for (let code: number = 0; code < 256; code++) {
    const char: string = String.fromCharCode(code);
    if (!set.includes(char)) output.push(char);
  }
  return output;
}
