import type {
  BigIntStats,
  Stats,
  StatsFs,
} from 'node:fs';
import {
  type FileStats,
  formatEntry,
} from './stat-format.js';
import { ONE, SIXTEEN } from '../core/numbers.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { closedObject } from '../core/text-tool.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import { num } from '../core/fsutil.js';
import { requiredPaths } from '../core/aliases.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Static } from '@sinclair/typebox';
import { typebox } from '../core/typebox.js';

const inputSchema = closedObject({
  filesystem: typebox.optional(typebox.boolean({ description: 'Show filesystem status (`-f`).' })),
  follow: typebox.optional(typebox.boolean({ description: 'Follow symlinks (`-L`).' })),
  format: typebox.optional(typebox.string({ description: 'printf-style format string (`-c`, `--printf`).' })),
  path: typebox.optional(typebox.string({ description: 'Alias for a single element of `paths`.' })),
  paths: typebox.optional(typebox.array(typebox.string({ minLength: ONE }), { minItems: ONE })),
  terse: typebox.optional(typebox.boolean({ description: 'Terse single-line output (`-t`).' })),
});
type Input = Static<typeof inputSchema>;

/**
 * Reads a symlink target when the entry is a link.
 *
 * @param path - Entry path and stats.
 * @returns Link target, or undefined.
 */
const readLink = async (
  path: DeepReadonly<{ readonly full: string; readonly stats: FileStats }>,
): Promise<string | undefined> => {
  if (!path.stats.isSymbolicLink()) {
    return NO_VALUE;
  }
  return await fs.readlink(path.full).catch((): undefined => NO_VALUE);
};

/**
 * Renders filesystem status for one path.
 *
 * @param requested - Requested path.
 * @param full - Resolved path.
 * @returns Filesystem status block.
 */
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
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  requested: string,
  target: DeepReadonly<ResolvedTarget>,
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
    full: target.full,
    input,
    link,
    requested,
    stats,
  });
};

const statBlocks = async function statBlocks(
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  paths: DeepReadonly<string[]>,
): Promise<string[]> {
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

/**
 * Renders file or filesystem status for every requested path.
 *
 * @param ctx - Run context.
 * @param input - Tool input.
 * @returns Joined status blocks.
 */
const run = async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
  const paths: string[] = requiredPaths(input, 'stat');
  const blocks: string[] = await statBlocks(
    ctx,
    input,
    paths,
  );
  return textResult(blocks.join('\n'), { paths });
};
export const statTool = {
  description:
    'Display file or filesystem status with Linux `stat` semantics (`-L`, `-c`, `-t`, `-f`). Supports common and '
    + 'extended tokens for path, size, type, mode, owner, times, birth time, device, inode, mount point, filesystem '
    + 'type and SELinux context.',
  mutates: false,
  name: 'stat',
  pipeable: false,
  run,
  schema: inputSchema,
} satisfies ToolSpec<Input>;
