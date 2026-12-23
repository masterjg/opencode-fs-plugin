import * as path from 'node:path';
import {
  collectNames,
  missingItem,
  readDiffFile,
} from './diff-directory-entries.js';
import {
  type DiffCall,
  type DiffItem,
  type DiffTargets,
  type DirPair,
  patchFor,
  result,
  type Step,
} from './diff-common.js';
import {
  ONE,
  THREE,
  ZERO,
} from '../core/numbers.js';
import { textResult, type ToolResult } from '../core/types.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import { mapLimit } from '../core/parallel.js';
import { NO_VALUE } from '../core/absent.js';
import { pathExists } from '../core/fsutil.js';
import type { Stats } from 'node:fs';
import { throwIfAborted } from '../core/safe-output.js';

type CollectItems = (request: DeepReadonly<Step<DirPair>>) => Promise<DiffItem[]>;

/**
 * Collects the comparison items for one entry name.
 *
 * @param pair - Directory roots.
 * @param call - Run context and tool input.
 * @param name - Entry name.
 * @param collectChildren - Recursive directory collector.
 * @returns Planned items for this entry.
 */
const collectEntry = async (
  pair: DeepReadonly<DirPair>,
  call: DeepReadonly<DiffCall>,
  name: string,
  collectChildren: CollectItems,
): Promise<DiffItem[]> => {
  throwIfAborted(call.ctx.signal);
  const leftPath: string = path.join(pair.left, name);
  const rightPath: string = path.join(pair.right, name);
  const leftExists: boolean = await pathExists(leftPath);
  const rightExists: boolean = await pathExists(rightPath);
  if (!leftExists || !rightExists) {
    return [missingItem(pair, { leftExists, name })];
  }
  const leftStats: Stats = await fs.lstat(leftPath);
  const rightStats: Stats = await fs.lstat(rightPath);
  if (leftStats.isDirectory() && rightStats.isDirectory()) {
    return await collectChildren({ call, value: { left: leftPath, right: rightPath } });
  }
  if (leftStats.isDirectory() !== rightStats.isDirectory()) {
    return [{ kind: 'text', text: `File ${leftPath} is a directory while file ${rightPath} is not\n` }];
  }
  return [{
    kind: 'file',
    left: leftPath,
    right: rightPath,
  }];
};

/**
 * Collects the entries of a directory pair, descending into common subdirectories in name order.
 *
 * @param request - Directory roots with the run context and tool input.
 * @returns Planned entries in comparison order.
 */
const collectItems = async (request: DeepReadonly<Step<DirPair>>): Promise<DiffItem[]> => {
  const items: DiffItem[] = [];
  const { call } = request;
  const { value: pair } = request;
  const names: Set<string> = await collectNames({ call, value: [pair.left, pair.right] });
  await eachSequential([...names].sort(), async (name): Promise<void> => {
    items.push(...await collectEntry(
      pair,
      call,
      name,
      collectItems,
    ));
  });
  return items;
};

/**
 * Renders one planned comparison item.
 *
 * @param item - Planned item.
 * @param call - Run context and tool input.
 * @param unified - Context lines.
 * @returns Rendered lines, or undefined when files match.
 */
const renderItem = async (
  item: DeepReadonly<DiffItem>,
  call: DeepReadonly<DiffCall>,
  unified: number,
): Promise<string | undefined> => {
  if (item.kind === 'text') {
    return item.text;
  }
  const [oldData, newData]: [Buffer, Buffer] = await Promise.all([
    readDiffFile({ call, value: item.left }),
    readDiffFile({ call, value: item.right }),
  ]);
  if (oldData.equals(newData)) {
    return NO_VALUE;
  }
  return patchFor(
    item.left,
    item.right,
    oldData.toString('utf8'),
    newData.toString('utf8'),
    unified,
  );
};

/**
 * Compares two directory trees unless recursion is not requested.
 *
 * @param request - Resolved operands with the run context and tool input.
 * @returns The comparison result.
 */
export const compareDirectories = async (request: DeepReadonly<Step<DiffTargets>>): Promise<ToolResult> => {
  const { call } = request;
  const { input, ctx } = call;
  const { value: targets } = request;
  if (targets.leftStats.isDirectory() !== targets.rightStats.isDirectory()) {
    return result(false, `File ${input.left} is a directory while file ${input.right} is not\n`);
  }
  if (!(input.recursive ?? false)) {
    return result(false, `Common subdirectories: ${input.left} and ${input.right}\n`);
  }
  const pair: DirPair = { left: targets.left.full, right: targets.right.full };
  const items: DiffItem[] = await collectItems({ call, value: pair });
  const rendered: (string | undefined)[] = await mapLimit(
    items,
    Math.max(ONE, ctx.concurrency),
    async (item: DeepReadonly<DiffItem>): Promise<string | undefined> => await renderItem(
      item,
      call,
      input.unified ?? THREE,
    ),
    ctx.signal,
  );
  const lines: string[] = rendered.filter((line: string | undefined): line is string => typeof line !== 'undefined');
  return textResult(
    lines.join(''),
    { differences: lines.length > ZERO },
    lines.length > ZERO ? ONE : ZERO,
  );
};
