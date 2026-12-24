import type { BigIntStats, Stats } from 'node:fs';
import {
  boundaryKind,
  type DiffCall,
  type Input,
  inputSchema,
  looksBinary,
  normalizeText,
  patchFor,
  readDiffInput,
  result,
} from './diff-common.js';
import type { Buf, Ro } from '../core/readonly.js';
import type {
  Ctx,
  ToolPromise,
  ToolResult,
  ToolSpec,
} from '../core/types.js';
import { compareDirectories } from './diff-directory.js';
import { mk } from '../core/marker.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { toolSpec } from '../core/tool-spec.js';
type DiffOperands = { readonly left: ResolvedTarget; readonly leftStats: Stats | BigIntStats }
  & { readonly right: ResolvedTarget; readonly rightStats: Stats | BigIntStats };
const resolveOperands = async (call: Ro<DiffCall>): Promise<DiffOperands> => {
  const { ctx, input } = call;
  const left: ResolvedTarget = await ctx.sandbox.resolveFollow(input.left);
  const right: ResolvedTarget = await ctx.sandbox.resolveFollow(input.right);
  const leftStats: Stats | BigIntStats = await ctx.sandbox.lstat(left.full, input.left);
  const rightStats: Stats | BigIntStats = await ctx.sandbox.lstat(right.full, input.right);
  const stats: readonly (Stats | BigIntStats)[] = [leftStats, rightStats];
  await ctx.permission.assert(
    [left, right].map((target: Ro<ResolvedTarget>, index: number) => ({
      boundary: ctx.sandbox.boundaryFor(target.full, boundaryKind(stats[index])),
      target,
    })),
  );
  return mk({ ...{ left, leftStats }, ...{ right, rightStats } }, /mw8/u);
};
const compareFileContent = (input: Ro<DiffCall['input']>, leftData: Buf, rightData: Buf): ToolResult => {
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
const compare = async (call: Ro<DiffCall>): ToolPromise => {
  const {
    left,
    leftStats,
    right,
    rightStats,
  }: DiffOperands = await resolveOperands(call);
  if (leftStats.isDirectory() || rightStats.isDirectory()) {
    return await compareDirectories({ call, value: { ...{ left, leftStats }, ...{ right, rightStats } } });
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
const DIFF_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkNvbXBhcmUgZmlsZXMgb3IgZGlyZWN0b3JpZXMgd2l0aCBjb21tb24gYGRpZmZgIHNlbWFudGljcyAo
  YC11YCwgYC1xYCwgYC1yYCwgYC13YCwgYC1pYCwgYC1VYCwgYC0tZXhjbHVkZWApLiBEaWZmZXJlbmNlcyByZXR1cm4gZXhpdCBj
  b2RlIDEuIiwibXV0YXRlcyI6ZmFsc2UsIm5hbWUiOiJkaWZmIiwicGlwZWFibGUiOmZhbHNlfQ==
`;
export const diffTool: ToolSpec<Input> = toolSpec<Input>(DIFF_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => await compare({ ctx, input }),
]);
