import * as path from 'node:path';
import type { BigIntStats, Stats } from 'node:fs';
import {
  closedObject,
  flagField,
  mutationTool,
} from './cp.js';
import {
  eachPath,
  isNonEmpty,
  pathList,
  permissionEntry,
  reportText,
} from './rm-shared.js';
import {
  fromErrno,
  FsError,
  isMissing,
} from '../core/errors.js';
import type {
  RemovalOutcome,
  RemovalReport,
  RemovalRequest,
  RemovalTask,
  RmdirOptions,
} from './rm-types.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TArray,
  TBoolean,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { fs } from '../core/runtime.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { ZERO } from '../core/numbers.js';

type Input = Static<typeof inputSchema>;

const inputSchema: TObject<{
  ignoreNonEmpty: TOptional<TBoolean>;
  parents: TOptional<TBoolean>;
  paths: TArray<TString>;
  verbose: TOptional<TBoolean>;
}> = closedObject({
  ignoreNonEmpty: flagField('Ignore non-empty directories like `--ignore-fail-on-non-empty`.'),
  parents: flagField('Remove now-empty parent directories like `rmdir -p`.'),
  paths: pathList('Empty directories to remove, like `rmdir DIR...`.'),
  verbose: flagField('Report each removed directory like `rmdir -v`.'),
});

/**
 * Remove one empty directory, honouring the non-empty option.
 *
 * @param task - Removal task. @returns Removed paths and warnings.
 */
const removeDirectory = async function removeDirectory(
  task: DeepReadonly<RemovalTask<RmdirOptions>>,
): Promise<RemovalOutcome> {
  try {
    await fs.rmdir(task.target.full);
  } catch (error: unknown) {
    if (isNonEmpty(error) && (task.input.ignoreNonEmpty ?? false)) {
      return { removed: [], warnings: [`rmdir: ignoring non-empty directory '${task.requested}'`] };
    }
    throw fromErrno(error);
  }

  return {
    removed: [task.requested],
    warnings: task.input.verbose ?? false ? [`rmdir: removing directory, '${task.requested}'`] : [],
  };
};

/**
 * Remove now-empty parents up to the sandbox root.
 *
 * @param request - Removal request. @param start - Removed directory path. @returns Removed paths and warnings.
 */
const parentAllowed = function parentAllowed(
  sandbox: DeepReadonly<RemovalRequest<RmdirOptions>['ctx']['sandbox']>,
  current: string,
): boolean {
  return sandbox.isWithin(current) && current !== sandbox.root;
};

const removeParentDirectory = async function removeParentDirectory(current: string): Promise<boolean> {
  try {
    await fs.rmdir(current);
    return true;
  } catch (error: unknown) {
    if (isMissing(error) || isNonEmpty(error)) {
      return false;
    }
    throw fromErrno(error);
  }
};

const removeParentStep = async function removeParentStep(
  request: DeepReadonly<RemovalRequest<RmdirOptions>>,
  current: string,
): Promise<RemovalOutcome> {
  const { sandbox } = request.ctx;
  if (!parentAllowed(sandbox, current)) {
    return { removed: [], warnings: [] };
  }
  const target: ResolvedTarget = await sandbox.resolveExisting(current);
  await request.ctx.permission.assert([permissionEntry(request.ctx, target)]);
  if (!await removeParentDirectory(current)) {
    return { removed: [], warnings: [] };
  }
  const label: string = sandbox.resource(current);
  const rest: RemovalOutcome = await removeParentStep(request, path.dirname(current));
  return {
    removed: [label, ...rest.removed],
    warnings:
      request.input.verbose ?? false ? [`rmdir: removing directory, '${label}'`, ...rest.warnings] : rest.warnings,
  };
};

/**
 * Remove now-empty parents up to the sandbox root.
 *
 * @param request - Removal request. @param start - Removed directory path. @returns Removed paths and warnings.
 */
const removeParents = async function removeParents(
  request: DeepReadonly<RemovalRequest<RmdirOptions>>,
  start: string,
): Promise<RemovalOutcome> {
  return await removeParentStep(request, path.dirname(start));
};

/**
 * Remove one requested directory and its emptied parents.
 *
 * @param request - Removal request. @returns Removed paths and warnings.
 */
const removeOne = async function removeOne(
  request: DeepReadonly<RemovalRequest<RmdirOptions>>,
): Promise<RemovalOutcome> {
  const target: ResolvedTarget = await request.ctx.sandbox.resolveExisting(request.requested);
  request.ctx.sandbox.assertSafeToDelete(target.full);
  await request.ctx.permission.assert([permissionEntry(request.ctx, target)]);

  const stats: Stats | BigIntStats = await request.ctx.sandbox.lstat(target.full, request.requested);
  if (stats.isSymbolicLink()) {
    throw new FsError(`"${request.requested}" is a symlink; use rm to remove the link.`, 'not-directory');
  }
  if (!stats.isDirectory()) {
    throw new FsError(`"${request.requested}" is not a directory.`, 'not-directory');
  }

  const outcome: RemovalOutcome = await removeDirectory({
    ...request,
    stats,
    target,
  });
  if (outcome.removed.length === ZERO || !(request.input.parents ?? false)) {
    return outcome;
  }
  const parents: RemovalOutcome = await removeParents(request, target.full);
  return {
    removed: [...outcome.removed, ...parents.removed],
    warnings: [...outcome.warnings, ...parents.warnings],
  };
};

export const rmdirTool: ToolSpec<Input> = mutationTool(
  'rmdir',
  'Remove one or more empty directories with Linux `rmdir` semantics (`-p`, `-v`, `--ignore-fail-on-non-empty`). '
  + 'Symlinks and non-empty directories are refused.',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
    const report: RemovalReport = { removed: [], warnings: [] };
    await eachPath(input.paths, async (requested: string): Promise<void> => {
      const outcome: RemovalOutcome = await removeOne({
        ctx,
        input,
        requested,
      });
      report.removed.push(...outcome.removed);
      report.warnings.push(...outcome.warnings);
    });
    return textResult(
      reportText([
        ...report.warnings,
        ...input.verbose ?? false ? report.removed.map((item: string): string => `Directory removed: ${item}`) : [],
      ]),
      { removed: report.removed },
    );
  },
);
