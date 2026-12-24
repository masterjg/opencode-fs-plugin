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
import type {
  RemovalOutcome,
  RemovalReport,
  RemovalRequest,
  RemovalTask,
  RmdirOptions,
} from './rm-types.js';
import { decodeSchema } from '../core/json-schema.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { ZERO } from '../core/numbers.js';
type Input = InputSchemaInput;
type InputSchemaSpec = `
ignoreNonEmpty:b?
parents:b?
paths:s[]
verbose:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","required":["paths"],\
"properties":{"ignoreNonEmpty":{"description":"Ignore non-empty directories like \
\`--ignore-fail-on-non-empty\`.","type":"boolean"},"parents":{"description":"Remove now-empty parent \
directories like \`rmdir -p\`.","type":"boolean"},"paths":{"minItems":1,"description":"Empty directories \
to remove, like \`rmdir DIR...\`.","type":"array","items":{"minLength":1,"type":"string"}},\
"verbose":{"description":"Report each removed directory like \`rmdir -v\`.","type":"boolean"}}}
`);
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
  const target: ResolvedTarget = mk(await sandbox.resolveExisting(current), /m13z/u);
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
  request: Extract<Exclude<Extract<Ro<RemovalRequest<RmdirOptions>>, unknown>, never>, unknown>,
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
const RMDIR_META: string = `
{"description":"Remove one or more empty directories with Linux \`rmdir\` semantics (\`-p\`, \`-v\`, \
\`--ignore-fail-on-non-empty\`). Symlinks and non-empty directories are refused.","mutates":true,\
"name":"rmdir","pipeable":false}
`;
export const rmdirTool: ToolSpec<Input> = toolSpec<Input>(RMDIR_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
    const report: RemovalReport = { removed: [], warnings: [] };
    await eachPath(input.paths, async (requested: string): Extract<Exclude<Promise<void>, never>, unknown> => {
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
]);
