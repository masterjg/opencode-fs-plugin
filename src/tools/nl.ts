/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import { collect, inputStream, lines } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; all: TOptional<TBoolean>; start: TOptional<TInteger>; width: TOptional<TInteger>; separator: TOptional<TString>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to read. Omit to read stdin." })),
    all: Type.Optional(Type.Boolean({ description: "Number blank lines too (`-ba`)." })),
    start: Type.Optional(Type.Integer({ minimum: 1, description: "First line number (`-v`). Default: 1." })),
    width: Type.Optional(Type.Integer({
      minimum: 1,
      maximum: 20,
      description: "Number width (`-w`). Default: 6.",
    })),
    separator: Type.Optional(Type.String({ description: "Number separator (`-s`). Default: tab." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const nlTool: ToolSpec<Input> = {
  name: "nl",
  description: "Number lines of files or stdin (`-ba`, `-v`, `-w`, `-s`).",
  schema: Schema,
  pipeable: "source",
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; all?: boolean; width?: number; start?: number; separator?: string; }, io: IO): Promise<ToolResult> {
    const targets: Target[] = await resolveTargets(ctx, input.paths ?? []);
    const data: Buffer<ArrayBufferLike> = await collect(inputStream(targets.map((target: Target): string => target.full), io.stdin));
    const result: NumberedText = await numberLines(data, input);
    return textResult(result.text, { lines: result.count });
  },
};

interface Target {
  requested: string;
  full: string;
  target: ResolvedTarget;
}

interface NumberedText {
  text: string;
  count: number;
}

/**
 * Resolve the requested paths and assert access for all of them.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string[]} paths - Requested paths.
 * @returns {Promise<Target[]>} Resolved targets.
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
    await ctx.permission.assert(targets.map(({ target }: Target): { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
  }
  return targets;
}

/**
 * Number the rows of the collected buffer.
 *
 * @param {Buffer} data - Input bytes.
 * @param {{ all?: boolean; width?: number; start?: number; separator?: string }} input - Tool input.
 * @returns {Promise<NumberedText>} Numbered text and row count.
 */
async function numberLines(
  data: Buffer,
  input: { all?: boolean; width?: number; start?: number; separator?: string },
): Promise<NumberedText> {
  const width: number = input.width ?? 6;
  const separator: string = input.separator ?? "\t";
  let number: number = (input.start ?? 1) - 1;
  const output: string[] = [];
  const lineStream: AsyncIterable<{ text: string; newline: boolean; }> = lines({ async *[Symbol.asyncIterator](): AsyncGenerator<Buffer<ArrayBufferLike>, void, unknown> { yield data; } });
  for await (const line of lineStream) {
    const numbered: boolean = input.all === true || line.text.length > 0;
    if (numbered) number++;
    output.push(numberedRow(
      line.text,
      line.newline,
      number,
      width,
      separator,
      numbered,
    ));
  }
  return { text: output.join(""), count: output.length };
}

/**
 * Assemble one numbered output row.
 *
 * @param {string} text - Row text.
 * @param {boolean} newline - Whether the row ended with a newline.
 * @param {number} value - Current line number.
 * @param {number} width - Gutter width.
 * @param {string} separator - Number separator.
 * @param {boolean} numbered - Whether this row is numbered.
 * @returns {string} Output row.
 */
function numberedRow(
  text: string,
  newline: boolean,
  value: number,
  width: number,
  separator: string,
  numbered: boolean,
): string {
  return linePrefix(
    value,
    width,
    separator,
    numbered,
  ) + text + (newline ? "\n" : "");
}

/**
 * Render the line-number gutter.
 *
 * @param {number} value - Current line number.
 * @param {number} width - Gutter width.
 * @param {string} separator - Number separator.
 * @param {boolean} numbered - Whether this row is numbered.
 * @returns {string} Gutter text.
 */
function linePrefix(value: number, width: number, separator: string, numbered: boolean): string {
  return numbered
    ? `${String(value).padStart(width)}${separator}`
    : " ".repeat(width + separator.length);
}
