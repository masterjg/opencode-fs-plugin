import {
  closedObject,
  flagField,
  mutationTool,
  resolveFollowedPath,
} from './cp.js';
import {
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TBoolean,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import { splitLines } from '../core/format.js';
import { syscall } from '../core/fsutil.js';
import { typebox } from '../core/typebox.js';
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{
  left: TString;
  outputDelimiter: TOptional<TString>;
  right: TString;
  suppress1: TOptional<TBoolean>;
  suppress2: TOptional<TBoolean>;
  suppress3: TOptional<TBoolean>;
}> = closedObject({
  left: typebox.string({ description: 'First sorted file.', minLength: ONE }),
  outputDelimiter: typebox.optional(typebox.string({ description: 'Column separator. Default: tab.' })),
  right: typebox.string({ description: 'Second sorted file.', minLength: ONE }),
  suppress1: flagField('Suppress column 1 (`-1`).'),
  suppress2: flagField('Suppress column 2 (`-2`).'),
  suppress3: flagField('Suppress column 3 (`-3`).'),
});
interface CommStep {
  readonly leftStep: number;
  readonly lines: string[];
  readonly rightStep: number;
}
interface CommRows {
  readonly left: string[];
  readonly right: string[];
}

/** @param ctx - @param left - @param right - @returns */
const readRows = async (ctx: DeepReadonly<RunContext>, left: string, right: string): Promise<CommRows> => {
  const leftFull: string = await resolveFollowedPath(
    ctx,
    left,
    false,
  );
  const rightFull: string = await resolveFollowedPath(
    ctx,
    right,
    false,
  );
  const [leftRows, rightRows]: [string[], string[]] = await syscall(
    async (): Promise<[string[], string[]]> =>
      await Promise.all([
        fs.readFile(leftFull, 'utf8').then((text: string): string[] => splitLines(text)),
        fs.readFile(rightFull, 'utf8').then((text: string): string[] => splitLines(text)),
      ]),
  );
  return { left: leftRows, right: rightRows };
};

/** @param options - @param columns - @returns */
const rowPrefix = (options: DeepReadonly<Input>, columns: typeof ONE | typeof TWO): string => {
  const delimiter: string = options.outputDelimiter ?? '\t';
  const first: string = options.suppress1 ?? false ? '' : delimiter;
  if (columns === ONE) {
    return first;
  }
  return `${first}${options.suppress2 ?? false ? '' : delimiter}`;
};

/** Renders one comm column for a value. @param value - Line value. @param options - comm options. @param column - 1 for left-only, 2 for right-only, 3 for common. @returns Rendered lines. */
const columnOneValue = (value: string, options: DeepReadonly<Input>): string | undefined => {
  if (options.suppress1 ?? false) {
    return NO_VALUE;
  }
  return value;
};

const columnTwoValue = (value: string, options: DeepReadonly<Input>): string | undefined => {
  if (options.suppress2 ?? false) {
    return NO_VALUE;
  }
  return `${rowPrefix(options, ONE)}${value}`;
};

const columnThreeValue = (value: string, options: DeepReadonly<Input>): string | undefined => {
  if (options.suppress3 ?? false) {
    return NO_VALUE;
  }
  return `${rowPrefix(options, TWO)}${value}`;
};

const columnValue = (
  value: string,
  options: DeepReadonly<Input>,
  column: typeof ONE | typeof TWO | typeof THREE,
): string | undefined => {
  if (column === ONE) {
    return columnOneValue(value, options);
  }
  if (column === TWO) {
    return columnTwoValue(value, options);
  }
  return columnThreeValue(value, options);
};

const columnLines = (
  value: string,
  options: DeepReadonly<Input>,
  column: typeof ONE | typeof TWO | typeof THREE,
): string[] => {
  const line: string | undefined = columnValue(
    value,
    options,
    column,
  );
  return typeof line === 'undefined' ? [] : [line];
};

/** Builds one comparison step. @param value - Line value. @param column - 1 for left-only, 2 for right-only, 3 for common. @param options - comm options. @param leftStep - Left index advance. @param rightStep - Right index advance. @returns The comparison step. */
const makeStep = (
  value: string,
  column: typeof ONE | typeof TWO | typeof THREE,
  options: DeepReadonly<Input>,
  leftStep: number,
  rightStep: number,
): CommStep => ({
  leftStep,
  lines: columnLines(
    value,
    options,
    column,
  ),
  rightStep,
});

/** @param leftValue - @param rightValue - @param options - @returns */
const compareRows = (
  leftValue: string | undefined,
  rightValue: string | undefined,
  options: DeepReadonly<Input>,
): CommStep => {
  if (typeof leftValue !== 'undefined' && (typeof rightValue === 'undefined' || leftValue < rightValue)) {
    return makeStep(
      leftValue,
      ONE,
      options,
      ONE,
      ZERO,
    );
  }
  if (typeof rightValue !== 'undefined' && (typeof leftValue === 'undefined' || rightValue < leftValue)) {
    return makeStep(
      rightValue,
      TWO,
      options,
      ZERO,
      ONE,
    );
  }
  return makeStep(
    String(leftValue),
    THREE,
    options,
    ONE,
    ONE,
  );
};

/** @param rows - @param options - @returns */
const mergeRows = (rows: DeepReadonly<CommRows>, options: DeepReadonly<Input>): string[] => {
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
};
export const commTool: ToolSpec<Input> = mutationTool(
  'comm',
  'Compare two sorted files column by column (`-1`, `-2`, `-3`, `--output-delimiter`).',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
    const rows: CommRows = await readRows(
      ctx,
      input.left,
      input.right,
    );
    const output: string[] = mergeRows(rows, input);
    return textResult(output.length > ZERO ? `${output.join('\n')}\n` : '', { lines: output.length });
  },
  false,
);
