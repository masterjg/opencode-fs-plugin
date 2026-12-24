import type { BigIntStats, Stats } from 'node:fs';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import {
  fromErrno,
  FsError,
  isMissing,
} from '../core/errors.js';
import { permissionEntry, reportText } from './rm-shared.js';
import type {
  RemovalOutcome,
  RemovalReport,
  RemovalRequest,
  RemovalTask,
} from './rm-types.js';
import { decodeSchema } from '../core/json-schema.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
const emptyReport = (): RemovalReport => ({ removed: [], warnings: [] });
const resolveRemoval = async (ctx: Ctx, requested: string, force: boolean): Promise<ResolvedTarget | undefined> => {
  try {
    return await ctx.sandbox.resolveExisting(requested);
  } catch (error: unknown) {
    if (force && error instanceof FsError && error.code === 'not-found') {
      return NO_VALUE;
    }
    throw error;
  }
};
type Input = InputSchemaInput;
type InputSchemaSpec = `
dir:b?
force:b?
paths:s[]
recursive:b?
verbose:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","required":["paths"],\
"properties":{"dir":{"description":"Remove empty directories like \`rm -d\`.","type":"boolean"},\
"force":{"description":"Ignore missing files and never prompt (\`-f\`).","type":"boolean"},\
"paths":{"minItems":1,"description":"Files, symlinks or directories to remove, like \`rm FILE...\`.",\
"type":"array","items":{"minLength":1,"type":"string"}},"recursive":{"description":"Remove directories \
and their contents recursively (\`-r\`, \`-R\`).","type":"boolean"},"verbose":{"description":"Report each \
removed path like \`rm -v\`.","type":"boolean"}}}
`);
const entryBoundary = (ctx: Ctx, target: Ro<ResolvedTarget>, stats: Ro<Stats | BigIntStats>): string => {
  if (stats.isDirectory() && !stats.isSymbolicLink()) {
    return target.full;
  }
  return ctx.sandbox.boundaryFor(target.full, 'file');
};
const unlinkOrRemove = async (task: Ro<RemovalTask>): Promise<void> => {
  if (!task.stats.isDirectory() || task.stats.isSymbolicLink()) {
    await fs.unlink(task.target.full);
    return;
  }
  if (task.input.recursive ?? false) {
    await fs.rm(task.target.full, { force: false, recursive: true });
    return;
  }
  if (!(task.input.dir ?? false)) {
    throw new FsError(`"${task.requested}" is a directory; use recursive: true or dir: true.`, 'not-file');
  }
  await fs.rmdir(task.target.full);
};
const removalFailure = (task: Ro<RemovalTask>, error: unknown): RemovalOutcome => {
  if ((task.input.force ?? false) && isMissing(error)) {
    return { removed: [], warnings: [] };
  }
  if (error instanceof FsError) {
    throw error;
  }
  throw fromErrno(error);
};
const removedWarnings = (task: Ro<RemovalTask>): string[] => {
  if (task.input.verbose ?? false) {
    return [`removed '${task.requested}'`];
  }
  return [];
};
const removeEntry = async (task: Ro<RemovalTask>): Promise<RemovalOutcome> => {
  try {
    await unlinkOrRemove(task);
  } catch (error: unknown) {
    return removalFailure(task, error);
  }
  return { removed: [task.requested], warnings: removedWarnings(task) };
};
const removeOne = async (request: Ro<RemovalRequest>): Promise<RemovalOutcome> => {
  const target: ResolvedTarget | undefined = await resolveRemoval(
    request.ctx,
    request.requested,
    request.input.force ?? false,
  );
  if (typeof target === 'undefined') {
    return { removed: [], warnings: [] };
  }
  request.ctx.sandbox.assertSafeToDelete(target.full);
  const stats: Stats | BigIntStats = mk(await request.ctx.sandbox.lstat(target.full, request.requested), /m141/u);
  await request.ctx.permission.assert([
    permissionEntry(
      request.ctx,
      target,
      entryBoundary(
        request.ctx,
        target,
        stats,
      ),
    ),
  ]);
  return await removeEntry({
    ...request,
    stats,
    target,
  });
};
const RM_META: string = `
{"description":"Remove files, symlinks or directories with Linux \`rm\` semantics (\`-r\`, \`-f\`, \`-d\`,\
 \`-v\`). Symlinks are removed as links; their targets are never touched. The project root is a hard \
stop.","mutates":true,"name":"rm","pipeable":false}
`;
export const rmTool: ToolSpec<Input> = toolSpec<Input>(RM_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
    const report: RemovalReport = emptyReport();
    await eachSequential(input.paths, async (requested): Extract<Exclude<Promise<void>, never>, unknown> => {
      const outcome: Extract<RemovalOutcome, unknown> = await removeOne({ ...{ ctx, input }, ...{ requested } });
      report.removed.push(...outcome.removed);
      report.warnings.push(...outcome.warnings);
    });
    return mk(textResult(reportText(report.warnings, input.verbose), { removed: report.removed }), /m1ic/u);
  },
]);
