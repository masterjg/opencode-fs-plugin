import type {
  BigIntStats,
  Stats,
  StatsFs,
} from 'node:fs';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { type FileStats, formatEntry } from './stat-format.js';
import { OPTIONAL_NONEMPTY_PATHS_FIELD, PATHS_ALIAS_PLAIN_FIELD } from '../core/schema-fields.js';
import {
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { eachSequential } from '../core/sequential.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import { num } from '../core/fsutil.js';
import { readOnlyTool } from '../core/tool-spec.js';
import { requiredPaths } from '../core/aliases.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { SIXTEEN } from '../core/numbers.js';
import type { Static } from '@sinclair/typebox';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    filesystem: schemaOptional(schemaBoolean({ description: 'Show filesystem status (`-f`).' })),
    follow: schemaOptional(schemaBoolean({ description: 'Follow symlinks (`-L`).' })),
    format: schemaOptional(schemaString({ description: 'printf-style format string (`-c`, `--printf`).' })),
    path: PATHS_ALIAS_PLAIN_FIELD,
    paths: OPTIONAL_NONEMPTY_PATHS_FIELD,
    terse: schemaOptional(schemaBoolean({ description: 'Terse single-line output (`-t`).' })),
  },
  { additionalProperties: false },
);

const readLink = async (
  path: Ro<{ readonly full: string; readonly stats: FileStats }>,
): Promise<string | undefined> => {
  if (!path.stats.isSymbolicLink()) {
    return NO_VALUE;
  }
  return await fs.readlink(path.full).catch((): undefined => NO_VALUE);
};
const formatFilesystem = async (requested: string, full: string): Promise<string> => {
  const stats: StatsFs = await fs.statfs(full).catch((error: unknown): never => {
    throw fromErrno(error, 'access');
  });
  return [
    `  File: "${requested}"`,
    `    ID: ${num(stats.type).toString(SIXTEEN)} Namelen: 255 Type: ${num(stats.type).toString(SIXTEEN)}`,
    `Block size: ${String(num(stats.bsize))}       Fundamental block size: ${String(num(stats.bsize))}`,
    `Blocks: Total: ${String(num(stats.blocks))} Free: ${String(num(stats.bfree))} `
    + `Available: ${String(num(stats.bavail))}`,
    `Inodes: Total: ${String(num(stats.files))} Free: ${String(num(stats.ffree))}`,
  ].join('\n');
};
const formatTarget = async (
  ctx: Ctx,
  input: Ro<Input>,
  requested: string,
  target: Ro<ResolvedTarget>,
): Promise<string> => {
  if (input.filesystem ?? false) {
    return await formatFilesystem(requested, target.full);
  }
  const stats: Stats | BigIntStats
    = input.follow ?? false
      ? await ctx.sandbox.stat(target.full, requested)
      : await ctx.sandbox.lstat(target.full, requested);
  const link: string | undefined = await readLink({ full: target.full, stats });
  return await formatEntry({
    ...{ full: target.full, input },
    ...{ link, requested },
    ...{ stats },
  });
};
const statBlocks = async (
  ctx: Readonly<Ctx>,
  input: Ro<Input>,
  paths: Ro<string[]>,
): Promise<string[]> => {
  const blocks: string[] = [];
  await eachSequential(paths, async (requested): Promise<void> => {
    const target: ResolvedTarget
      = input.follow ?? false
        ? await ctx.sandbox.resolveFollow(requested)
        : await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    await ctx.permission.assert([{ boundary: target.full, target }]);
    blocks.push(await formatTarget(
      ctx,
      input,
      requested,
      target,
    ));
  });
  return blocks;
};
const run = async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
  const paths: string[] = requiredPaths(input, 'stat');
  const blocks: string[] = await statBlocks(
    ctx,
    input,
    paths,
  );
  return textResult(blocks.join('\n'), { paths });
};
export const statTool: ToolSpec<Input> = readOnlyTool<Input>(
  'stat',
  'Display file or filesystem status with Linux `stat` semantics (`-L`, `-c`, `-t`, `-f`). Supports '
  + 'common and extended tokens for path, size, type, mode, owner, times, birth time, device, inode, '
  + 'mount point, filesystem type and SELinux context.',
  [inputSchema, run],
);
