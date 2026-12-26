import * as path from 'node:path';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  schemaArray,
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { eachSequential } from '../core/sequential.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import type { InputTarget } from '../core/targets.js';
import { NO_VALUE } from '../core/absent.js';
import { readOnlyTool } from '../core/tool-spec.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';
import type { Stats } from 'node:fs';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    paths: schemaArray(schemaString({ minLength: ONE }), { description: 'Paths to test.', minItems: ONE }),
    quiet: schemaOptional(schemaBoolean({ description: 'Print nothing; use the exit code (`-q`).' })),
  },
  { additionalProperties: false },
);
export type CheckedPath = InputTarget;
const MOUNT_STATE: Readonly<{ no: string; yes: string }> = { no: 'not a', yes: 'a' };
const reportLine = (requested: string, mounted: boolean, quiet: boolean): string | undefined => {
  if (quiet) {
    return NO_VALUE;
  }
  return `${requested} is ${mounted ? MOUNT_STATE.yes : MOUNT_STATE.no} mountpoint`;
};
const mountResult = (lines: Ro<string[]>, allMounted: boolean): ToolResult => textResult(
  lines.length > ZERO ? `${lines.join('\n')}\n` : '',
  { mountpoints: allMounted },
  allMounted ? ZERO : ONE,
);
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
const resolveTarget = async (ctx: Ctx, requested: string, follow: boolean): Promise<ResolvedTarget> => {
  if (follow) {
    return await ctx.sandbox.resolveFollow(requested);
  }
  return await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
};
export const checkPaths = async (ctx: Ctx, requested: readonly string[], follow: boolean): Promise<CheckedPath[]> => {
  const entries: CheckedPath[] = [];
  await eachSequential(requested, async (item): Promise<void> => {
    const target: ResolvedTarget = await resolveTarget(
      ctx,
      item,
      follow,
    );
    entries.push({ ...{ full: target.full, requested: item }, ...{ target } });
  });
  await ctx.permission.assert(
    entries.map(({ target, full }: Ro<CheckedPath>): { boundary: string; target: ResolvedTarget } => ({
      boundary: full,
      target,
    })),
  );
  return entries;
};
export const mountpointTool: ToolSpec<Input> = readOnlyTool<Input>(
  'mountpoint',
  'Report whether paths are mount points by comparing device ids with their parent (`-q`).',
  [
    inputSchema,
    async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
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
          lines.push(line.slice(ZERO));
        }
      });
      return mountResult(lines, allMounted);
    },
  ],
);
export const checkPath = async (ctx: Ctx, requested: string, follow: boolean): Promise<CheckedPath> => {
  const target: ResolvedTarget = await resolveTarget(
    ctx,
    requested,
    follow,
  );
  await ctx.permission.assert([{ boundary: target.full, target }]);
  return { ...{ full: target.full, requested }, ...{ target } };
};
