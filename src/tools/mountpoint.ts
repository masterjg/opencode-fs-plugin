import * as path from 'node:path';
import {
  closedObject,
  flagField,
  readTool,
} from './cp.js';
import { ONE, ZERO } from '../core/numbers.js';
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
import { eachSequential } from '../core/sequential.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import type { InputTarget } from '../core/targets.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Stats } from 'node:fs';
import { typebox } from '../core/typebox.js';
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{ paths: TArray<TString>; quiet: TOptional<TBoolean> }> = closedObject({
  paths: typebox.array(typebox.string({ minLength: ONE }), { description: 'Paths to test.', minItems: ONE }),
  quiet: flagField('Print nothing; use the exit code (`-q`).'),
});

/** A requested path resolved through the sandbox and cleared by the permission gate. */
export type CheckedPath = InputTarget;

/** Wording for the two mount-point outcomes. */
const MOUNT_STATE: Readonly<{ no: string; yes: string }> = { no: 'not a', yes: 'a' };

/**
 * Renders one mount-point report line.
 *
 * @param requested - Requested path.
 * @param mounted - Whether the path is a mount point.
 * @param quiet - Whether output is suppressed.
 * @returns Report line, or undefined when quiet.
 */
const reportLine = (requested: string, mounted: boolean, quiet: boolean): string | undefined => {
  if (quiet) {
    return NO_VALUE;
  }
  return `${requested} is ${mounted ? MOUNT_STATE.yes : MOUNT_STATE.no} mountpoint`;
};

/**
 * Shapes the command result and exit code.
 *
 * @param lines - Report lines.
 * @param allMounted - Whether every path is a mount point.
 * @returns Command result.
 */
const mountResult = (lines: DeepReadonly<string[]>, allMounted: boolean): ToolResult =>
  textResult(
    lines.length > ZERO ? `${lines.join('\n')}\n` : '',
    { mountpoints: allMounted },
    allMounted ? ZERO : ONE,
  );

/**
 * Tests whether a resolved path is a mount point.
 *
 * @param full - Resolved absolute path.
 * @returns True when the path is a mount point.
 */
const isMountPoint = async (full: string): Promise<boolean> => {
  if (full === path.parse(full).root) {
    return true;
  }
  try {
    const [stats, parent]: [Stats, Stats] = await Promise.all([fs.stat(full), fs.stat(path.dirname(full))]);
    return stats.dev !== parent.dev;
  } catch (error: unknown) {
    throw fromErrno(error);
  }
};

/**
 * Resolves one path, following its final symlink when asked.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param follow - Whether to follow a final symlink.
 * @returns The resolved sandbox target.
 */
const resolveTarget = async (
  ctx: DeepReadonly<RunContext>,
  requested: string,
  follow: boolean,
): Promise<ResolvedTarget> => {
  if (follow) {
    return await ctx.sandbox.resolveFollow(requested);
  }
  return await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
};

/**
 * Resolves requested paths and asserts access to all of them.
 *
 * @param ctx - Run context.
 * @param requested - Requested paths in caller order.
 * @param follow - Whether to follow a final symlink.
 * @returns The resolved paths in caller order.
 */
export const checkPaths = async (
  ctx: DeepReadonly<RunContext>,
  requested: readonly string[],
  follow: boolean,
): Promise<CheckedPath[]> => {
  const entries: CheckedPath[] = [];
  await eachSequential(requested, async (item): Promise<void> => {
    const target: ResolvedTarget = await resolveTarget(
      ctx,
      item,
      follow,
    );
    entries.push({
      full: target.full,
      requested: item,
      target,
    });
  });
  await ctx.permission.assert(
    entries.map(({ target, full }: DeepReadonly<CheckedPath>): { boundary: string; target: ResolvedTarget } => ({
      boundary: full,
      target,
    })),
  );
  return entries;
};
export const mountpointTool: ToolSpec<Input> = readTool<Input>(
  'mountpoint',
  'Report whether paths are mount points by comparing device ids with their parent (`-q`).',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
    const targets: CheckedPath[] = await checkPaths(
      ctx,
      input.paths,
      false,
    );
    const lines: string[] = [];
    let allMounted: boolean = true;
    await eachSequential(targets, async (target): Promise<void> => {
      const mounted: boolean = await isMountPoint(target.full);
      allMounted &&= mounted;
      const line: string | undefined = reportLine(
        target.requested,
        mounted,
        input.quiet ?? false,
      );
      if (typeof line !== 'undefined') {
        lines.push(line);
      }
    });
    return mountResult(lines, allMounted);
  },
);

/**
 * Resolves one requested path and asserts access to it.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param follow - Whether to follow a final symlink.
 * @returns The resolved path.
 */
export const checkPath = async (
  ctx: DeepReadonly<RunContext>,
  requested: string,
  follow: boolean,
): Promise<CheckedPath> => {
  const target: ResolvedTarget = await resolveTarget(
    ctx,
    requested,
    follow,
  );
  await ctx.permission.assert([{ boundary: target.full, target }]);
  return {
    full: target.full,
    requested,
    target,
  };
};
