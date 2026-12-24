import * as path from 'node:path';
import type { BigIntStats, Stats } from 'node:fs';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import {
  eachPath,
  isNonEmpty,
  permissionEntry,
  reportText,
} from './rm-shared.js';
import {
  fromErrno,
  FsError,
  isMissing,
} from '../core/errors.js';
import { ONE, ZERO } from '../core/numbers.js';
import type {
  RemovalOutcome,
  RemovalReport,
  RemovalRequest,
  RemovalTask,
  RmdirOptions,
} from './rm-types.js';
import {
  schemaArray,
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { fs } from '../core/runtime.js';
import { mutatingTool } from '../core/tool-spec.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    ignoreNonEmpty: schemaOptional(
      schemaBoolean({ description: 'Ignore non-empty directories like `--ignore-fail-on-non-empty`.' }),
    ),
    parents: schemaOptional(
      schemaBoolean({ description: 'Remove now-empty parent directories like `rmdir -p`.' }),
    ),
    paths: schemaArray(
      schemaString({ minLength: ONE }),
      { description: 'Empty directories to remove, like `rmdir DIR...`.', minItems: ONE },
    ),
    verbose: schemaOptional(schemaBoolean({ description: 'Report each removed directory like `rmdir -v`.' })),
  },
  { additionalProperties: false },
);
const removeDirectory = async function removeDirectory(task: Ro<RemovalTask<RmdirOptions>>): Promise<RemovalOutcome> {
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
const parentAllowed = function parentAllowed(
  sandbox: Ro<RemovalRequest<RmdirOptions>['ctx']['sandbox']>,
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
  request: Ro<RemovalRequest<RmdirOptions>>,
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
const removeParents = async function removeParents(
  request: Ro<RemovalRequest<RmdirOptions>>,
  start: string,
): Promise<RemovalOutcome> {
  return await removeParentStep(request, path.dirname(start));
};
const removeOne = async function removeOne(request: Ro<RemovalRequest<RmdirOptions>>): Promise<RemovalOutcome> {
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
  return { removed: [...outcome.removed, ...parents.removed], warnings: [...outcome.warnings, ...parents.warnings] };
};
export const rmdirTool: ToolSpec<Input> = mutatingTool<Input>(
  'rmdir',
  'Remove one or more empty directories with Linux `rmdir` semantics (`-p`, `-v`, '
  + '`--ignore-fail-on-non-empty`). Symlinks and non-empty directories are refused.',
  [
    inputSchema,
    async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
      const report: RemovalReport = { removed: [], warnings: [] };
      await eachPath(input.paths, async (requested: string): Promise<void> => {
        const outcome: RemovalOutcome = await removeOne({ ...{ ctx, input }, ...{ requested } });
        report.removed.push(...outcome.removed.slice());
        report.warnings.push(...outcome.warnings.slice());
      });
      return textResult(
        reportText([
          ...report.warnings,
          ...input.verbose ?? false ? report.removed.map((item: string): string => `Directory removed: ${item}`) : [],
        ]),
        { removed: report.removed },
      );
    },
  ],
);
