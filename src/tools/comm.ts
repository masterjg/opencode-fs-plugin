/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import { fromErrno } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ left: TString; right: TString; suppress1: TOptional<TBoolean>; suppress2: TOptional<TBoolean>; suppress3: TOptional<TBoolean>; outputDelimiter: TOptional<TString>; }> = Type.Object(
  {
    left: Type.String({ minLength: 1, description: "First sorted file." }),
    right: Type.String({ minLength: 1, description: "Second sorted file." }),
    suppress1: Type.Optional(Type.Boolean({ description: "Suppress column 1 (`-1`)." })),
    suppress2: Type.Optional(Type.Boolean({ description: "Suppress column 2 (`-2`)." })),
    suppress3: Type.Optional(Type.Boolean({ description: "Suppress column 3 (`-3`)." })),
    outputDelimiter: Type.Optional(Type.String({ description: "Column separator. Default: tab." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface CommOptions {
  readonly suppress1?: boolean;
  readonly suppress2?: boolean;
  readonly suppress3?: boolean;
  readonly outputDelimiter?: string;
}

interface CommStep {
  readonly lines: string[];
  readonly leftStep: number;
  readonly rightStep: number;
}

interface CommRows {
  readonly left: string[];
  readonly right: string[];
}

export const commTool: ToolSpec<Input> = {
  name: "comm",
  description: "Compare two sorted files column by column (`-1`, `-2`, `-3`, `--output-delimiter`).",
  schema: Schema,
  pipeable: false,
  mutates: false,
  async run(ctx: RunContext, input: { suppress1?: boolean; suppress2?: boolean; suppress3?: boolean; outputDelimiter?: string; left: string; right: string; }) : Promise<ToolResult> {
    const rows: CommRows = await readRows(
      ctx,
      input.left,
      input.right,
    );
    const output: string[] = mergeRows(
      rows.left,
      rows.right,
      input,
    );
    return textResult(output.length > 0 ? `${output.join("\n")}\n` : "", { lines: output.length });
  },
};

async function readRows(ctx: RunContext, left: string, right: string): Promise<CommRows> {
  const leftFull: string = await resolve(ctx, left);
  const rightFull: string = await resolve(ctx, right);
  try {
    const [leftRows, rightRows]: [string[], string[]] = await Promise.all([
      fs.readFile(leftFull, "utf8").then((text: string) : string[] => splitLines(text)),
      fs.readFile(rightFull, "utf8").then((text: string) : string[] => splitLines(text)),
    ]);
    return { left: leftRows, right: rightRows };
  } catch (error: unknown) {
    throw fromErrno(error);
  }
}

function mergeRows(leftRows: readonly string[], rightRows: readonly string[], options: CommOptions): string[] {
  const output: string[] = [];
  let leftIndex: number = 0;
  let rightIndex: number = 0;
  while (leftIndex < leftRows.length || rightIndex < rightRows.length) {
    const step: CommStep = compareRows(
      leftRows[leftIndex],
      rightRows[rightIndex],
      options,
    );
    output.push(...step.lines);
    leftIndex += step.leftStep;
    rightIndex += step.rightStep;
  }
  return output;
}

function compareRows(leftValue: string | undefined, rightValue: string | undefined, options: CommOptions): CommStep {
  if (leftOnly(leftValue, rightValue)) {
    return {
      lines: leftLines(leftValue, options),
      leftStep: 1,
      rightStep: 0,
    };
  }
  if (rightOnly(leftValue, rightValue)) {
    return {
      lines: rightLines(rightValue, options),
      leftStep: 0,
      rightStep: 1,
    };
  }
  return {
    lines: commonLines(leftValue, options),
    leftStep: 1,
    rightStep: 1,
  };
}

function leftOnly(leftValue: string | undefined, rightValue: string | undefined): boolean {
  return leftValue !== undefined && (rightValue === undefined || leftValue < rightValue);
}

function rightOnly(leftValue: string | undefined, rightValue: string | undefined): boolean {
  return rightValue !== undefined && (leftValue === undefined || rightValue < leftValue);
}

function leftLines(value: string | undefined, options: CommOptions): string[] {
  if (value === undefined || options.suppress1 === true) return [];
  return [value];
}

function rightLines(value: string | undefined, options: CommOptions): string[] {
  if (value === undefined || options.suppress2 === true) return [];
  return [`${rowPrefix(options, 1)}${value}`];
}

function commonLines(value: string | undefined, options: CommOptions): string[] {
  if (value === undefined || options.suppress3 === true) return [];
  return [`${rowPrefix(options, 2)}${value}`];
}

function rowPrefix(options: CommOptions, columns: 1 | 2): string {
  const delimiter: string = options.outputDelimiter ?? "\t";
  const first: string = options.suppress1 === true ? "" : delimiter;
  if (columns === 1) return first;
  return `${first}${options.suppress2 === true ? "" : delimiter}`;
}

async function resolve(ctx: RunContext, requested: string): Promise<string> {
  const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
  await ctx.permission.assert([{ target, boundary: target.full }]);
  return target.full;
}

function splitLines(text: string): string[] {
  const rows: string[] = text.split("\n");
  /* v8 ignore next */
  if (rows.at(-1) === "") rows.pop();
  return rows;
}
