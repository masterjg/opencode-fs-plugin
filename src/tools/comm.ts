import { Type, type Static } from "@sinclair/typebox";
import type { TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import { syscall } from "../core/fsutil.js";
import { splitLines } from "../core/format.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import { closedObject, flagField, mutationTool, resolveFollowedPath } from "./cp.js";

type Input = Static<typeof Schema>;

const Schema: TObject<{ left: TString; right: TString; suppress1: TOptional<TBoolean>; suppress2: TOptional<TBoolean>; suppress3: TOptional<TBoolean>; outputDelimiter: TOptional<TString>; }> = closedObject({
  left: Type.String({ minLength: 1, description: "First sorted file." }),
  right: Type.String({ minLength: 1, description: "Second sorted file." }),
  suppress1: flagField("Suppress column 1 (`-1`)."),
  suppress2: flagField("Suppress column 2 (`-2`)."),
  suppress3: flagField("Suppress column 3 (`-3`)."),
  outputDelimiter: Type.Optional(Type.String({ description: "Column separator. Default: tab." })),
});

interface CommStep {
  readonly lines: string[];
  readonly leftStep: number;
  readonly rightStep: number;
}

interface CommRows {
  readonly left: string[];
  readonly right: string[];
}

export const commTool: ToolSpec<Input> = mutationTool("comm", "Compare two sorted files column by column (`-1`, `-2`, `-3`, `--output-delimiter`).", Schema, async (ctx: RunContext, input: Input) : Promise<ToolResult> => {
  const rows: CommRows = await readRows(
    ctx,
    input.left,
    input.right,
  );
  const output: string[] = mergeRows(rows, input);
  return textResult(output.length > 0 ? `${output.join("\n")}\n` : "", { lines: output.length });
}, false);

/**
 * @param ctx -
 * @param left -
 * @param right -
 * @returns
 */
async function readRows(ctx: RunContext, left: string, right: string): Promise<CommRows> {
  const leftFull: string = await resolveFollowedPath(ctx, left, false);
  const rightFull: string = await resolveFollowedPath(ctx, right, false);
  const [leftRows, rightRows]: [string[], string[]] = await syscall(async () : Promise<[string[], string[]]> => Promise.all([
    fs.readFile(leftFull, "utf8").then((text: string) : string[] => splitLines(text)),
    fs.readFile(rightFull, "utf8").then((text: string) : string[] => splitLines(text)),
  ]));
  return { left: leftRows, right: rightRows };
}

/**
 * @param rows -
 * @param options -
 * @returns
 */
function mergeRows(rows: CommRows, options: Input): string[] {
  const output: string[] = [];
  let leftIndex: number = 0;
  let rightIndex: number = 0;
  while (leftIndex < rows.left.length || rightIndex < rows.right.length) {
    const step: CommStep = compareRows(
      rows.left[leftIndex],
      rows.right[rightIndex],
      options,
    );
    output.push(...step.lines);
    leftIndex += step.leftStep;
    rightIndex += step.rightStep;
  }
  return output;
}

/**
 * @param leftValue -
 * @param rightValue -
 * @param options -
 * @returns
 */
function compareRows(leftValue: string | undefined, rightValue: string | undefined, options: Input): CommStep {
  if (leftValue !== undefined && (rightValue === undefined || leftValue < rightValue)) {
    return makeStep(leftValue, 1, options, 1, 0);
  }
  if (rightValue !== undefined && (leftValue === undefined || rightValue < leftValue)) {
    return makeStep(rightValue, 2, options, 0, 1);
  }
  return makeStep(String(leftValue), 3, options, 1, 1);
}

/**
 * Builds one comparison step.
 *
 * @param value - Line value.
 * @param column - 1 for left-only, 2 for right-only, 3 for common.
 * @param options - comm options.
 * @param leftStep - Left index advance.
 * @param rightStep - Right index advance.
 * @returns The comparison step.
 */
function makeStep(value: string, column: 1 | 2 | 3, options: Input, leftStep: number, rightStep: number): CommStep {
  return {
    lines: columnLines(value, options, column),
    leftStep,
    rightStep,
  };
}

/**
 * Renders one comm column for a value.
 *
 * @param value - Line value.
 * @param options - comm options.
 * @param column - 1 for left-only, 2 for right-only, 3 for common.
 * @returns Rendered lines.
 */
function columnLines(value: string, options: Input, column: 1 | 2 | 3): string[] {
  if (column === 1) return options.suppress1 === true ? [] : [value];
  if (column === 2) return options.suppress2 === true ? [] : [`${rowPrefix(options, 1)}${value}`];
  return options.suppress3 === true ? [] : [`${rowPrefix(options, 2)}${value}`];
}

/**
 * @param options -
 * @param columns -
 * @returns
 */
function rowPrefix(options: Input, columns: 1 | 2): string {
  const delimiter: string = options.outputDelimiter ?? "\t";
  const first: string = options.suppress1 === true ? "" : delimiter;
  if (columns === 1) return first;
  return `${first}${options.suppress2 === true ? "" : delimiter}`;
}
