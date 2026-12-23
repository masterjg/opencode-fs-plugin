import type { BigIntStats, Stats } from 'node:fs';
import {
  boundaryKind,
  description,
  type DiffCall,
  type Input,
  inputSchema,
  looksBinary,
  normalizeText,
  patchFor,
  readDiffInput,
  result,
} from './diff-common.js';
import type {
  RunContext,
  ToolResult,
  ToolSpec,
} from '../core/types.js';
import { compareDirectories } from './diff-directory.js';
import type { DeepReadonly } from '../core/readonly.js';
import type { ResolvedTarget } from '../core/sandbox.js';

interface DiffOperands {
  readonly left: ResolvedTarget;
  readonly leftStats: Stats | BigIntStats;
  readonly right: ResolvedTarget;
  readonly rightStats: Stats | BigIntStats;
}

/**
 * Resolves both operands and asserts read permission on them.
 *
 * @param call - Run context and tool input.
 * @returns Resolved operands and stats.
 */
const resolveOperands = async (call: DeepReadonly<DiffCall>): Promise<DiffOperands> => {
  const { ctx, input } = call;
  const left: ResolvedTarget = await ctx.sandbox.resolveFollow(input.left);
  const right: ResolvedTarget = await ctx.sandbox.resolveFollow(input.right);
  const leftStats: Stats | BigIntStats = await ctx.sandbox.lstat(left.full, input.left);
  const rightStats: Stats | BigIntStats = await ctx.sandbox.lstat(right.full, input.right);
  const stats: readonly (Stats | BigIntStats)[] = [leftStats, rightStats];
  await ctx.permission.assert(
    [left, right].map((target: DeepReadonly<ResolvedTarget>, index: number) => ({
      boundary: ctx.sandbox.boundaryFor(target.full, boundaryKind(stats[index])),
      target,
    })),
  );
  return {
    left,
    leftStats,
    right,
    rightStats,
  };
};

/**
 * Compares the two operands, dispatching to the directory or file strategy.
 *
 * @param call - Run context and tool input.
 * @returns The comparison result.
 */
const compareFileContent = (
  input: DeepReadonly<DiffCall['input']>,
  leftData: DeepReadonly<Buffer>,
  rightData: DeepReadonly<Buffer>,
): ToolResult => {
  if (looksBinary(leftData, rightData)) {
    return result(false, `Binary files ${input.left} and ${input.right} differ\n`);
  }
  if (input.brief ?? false) {
    return result(false, `Files ${input.left} and ${input.right} differ\n`);
  }
  const oldText: string = normalizeText(leftData.toString('utf8'), input);
  const newText: string = normalizeText(rightData.toString('utf8'), input);
  if (oldText === newText) {
    return result(true);
  }
  return result(false, patchFor(
    input.left,
    input.right,
    oldText,
    newText,
    Number(input.unified),
  ));
};

const compare = async (call: DeepReadonly<DiffCall>): Promise<ToolResult> => {
  const {
    left,
    leftStats,
    right,
    rightStats,
  }: DiffOperands = await resolveOperands(call);
  if (leftStats.isDirectory() || rightStats.isDirectory()) {
    return await compareDirectories({
      call,
      value: {
        left,
        leftStats,
        right,
        rightStats,
      },
    });
  }
  const leftData: Buffer = await readDiffInput(left.full);
  const rightData: Buffer = await readDiffInput(right.full);
  if (leftData.equals(rightData)) {
    return result(true);
  }
  return compareFileContent(
    call.input,
    leftData,
    rightData,
  );
};
export const diffTool: ToolSpec<Input> = {
  description,
  mutates: false,
  name: 'diff',
  pipeable: false,
  run: async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => await compare({
    ctx,
    input,
  }),
  schema: inputSchema,
};
