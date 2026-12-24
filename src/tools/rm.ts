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
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJwYXRocyJdLCJwcm9wZXJ0
  aWVzIjp7ImRpciI6eyJkZXNjcmlwdGlvbiI6IlJlbW92ZSBlbXB0eSBkaXJlY3RvcmllcyBsaWtlIGBybSAtZGAuIiwidHlwZSI6
  ImJvb2xlYW4ifSwiZm9yY2UiOnsiZGVzY3JpcHRpb24iOiJJZ25vcmUgbWlzc2luZyBmaWxlcyBhbmQgbmV2ZXIgcHJvbXB0IChg
  LWZgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJwYXRocyI6eyJtaW5JdGVtcyI6MSwiZGVzY3JpcHRpb24iOiJGaWxlcywgc3ltbGlu
  a3Mgb3IgZGlyZWN0b3JpZXMgdG8gcmVtb3ZlLCBsaWtlIGBybSBGSUxFLi4uYC4iLCJ0eXBlIjoiYXJyYXkiLCJpdGVtcyI6eyJt
  aW5MZW5ndGgiOjEsInR5cGUiOiJzdHJpbmcifX0sInJlY3Vyc2l2ZSI6eyJkZXNjcmlwdGlvbiI6IlJlbW92ZSBkaXJlY3Rvcmll
  cyBhbmQgdGhlaXIgY29udGVudHMgcmVjdXJzaXZlbHkgKGAtcmAsIGAtUmApLiIsInR5cGUiOiJib29sZWFuIn0sInZlcmJvc2Ui
  OnsiZGVzY3JpcHRpb24iOiJSZXBvcnQgZWFjaCByZW1vdmVkIHBhdGggbGlrZSBgcm0gLXZgLiIsInR5cGUiOiJib29sZWFuIn19
  fQ==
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
  eyJkZXNjcmlwdGlvbiI6IlJlbW92ZSBmaWxlcywgc3ltbGlua3Mgb3IgZGlyZWN0b3JpZXMgd2l0aCBMaW51eCBgcm1gIHNlbWFu
  dGljcyAoYC1yYCwgYC1mYCwgYC1kYCwgYC12YCkuIFN5bWxpbmtzIGFyZSByZW1vdmVkIGFzIGxpbmtzOyB0aGVpciB0YXJnZXRz
  IGFyZSBuZXZlciB0b3VjaGVkLiBUaGUgcHJvamVjdCByb290IGlzIGEgaGFyZCBzdG9wLiIsIm11dGF0ZXMiOnRydWUsIm5hbWUi
  OiJybSIsInBpcGVhYmxlIjpmYWxzZX0=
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
