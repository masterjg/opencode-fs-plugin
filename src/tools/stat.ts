import type {
  BigIntStats,
  Stats,
  StatsFs,
} from 'node:fs';
import {
  BYTE_COUNT,
  EIGHT,
  FOUR,
  ONE,
  SIXTEEN,
  THOUSAND,
  TWO,
  ZERO,
} from '../core/numbers.js';
import {
  fs,
  getRuntime,
  type Runtime,
} from '../core/runtime.js';
import {
  lookupGroup,
  lookupUser,
  modeString,
  num,
  typeName,
} from '../core/fsutil.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { bitwiseAnd } from '../core/bitwise.js';
import { closedObject } from '../core/text-tool.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { formatOctalMode } from '../core/mode.js';
import { fromErrno } from '../core/errors.js';
import { NO_VALUE } from '../core/absent.js';
import { OCTAL_7777 } from '../core/numbers-base.js';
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
type FileStats = Awaited<ReturnType<typeof fs.lstat>>;
interface StatView {
  readonly full: string;
  readonly input: Input;
  readonly link: string | undefined;
  readonly requested: string;
  readonly stats: FileStats;
}

/** Reads a symlink target when the entry is a link. @param path - Entry path and stats. @returns Link target, or undefined. */
const readLink = async (path: DeepReadonly<Pick<StatView, 'full' | 'stats'>>): Promise<string | undefined> => {
  if (!path.stats.isSymbolicLink()) {
    return NO_VALUE;
  }
  return await fs.readlink(path.full).catch((): undefined => NO_VALUE);
};

/** Renders the default multi-line format. @param view - Requested path, stats and link target. @returns Default multi-line output. */
const defaultFormat = async (view: DeepReadonly<StatView>): Promise<string> => {
  const {
    requested,
    stats,
    link,
  } = view;
  const user: string = await lookupUser(num(stats.uid));
  const group: string = await lookupGroup(num(stats.gid));
  const name: string = typeof link === 'undefined' ? `'${requested}'` : `'${requested}' -> '${link}'`;
  const birth: string = stats.birthtimeMs === ZERO ? '-' : stats.birthtime.toISOString();
  return [
    `  File: ${name}`,
    `  Size: ${String(num(stats.size))}\tBlocks: ${String(num(stats.blocks))}\tIO Block: ${String(num(stats.blksize))}  ${typeName(stats)}`,
    `Device: ${String(num(stats.dev))}\tInode: ${String(num(stats.ino))}\tLinks: ${String(num(stats.nlink))}`,
    `Access: (${formatOctalMode(num(stats.mode))}/${modeString(stats)})  Uid: (${String(num(stats.uid))}/${user})   Gid: (${String(num(stats.gid))}/${group})`,
    `Access: ${stats.atime.toISOString()}`,
    `Modify: ${stats.mtime.toISOString()}`,
    `Change: ${stats.ctime.toISOString()}`,
    ` Birth: ${birth}`,
  ].join('\n');
};

/** Decodes one backslash escape. @param escaped - Escaped character, or undefined at the end. @returns Decoded text. */
const decodeEscape = (escaped: string): string => {
  if (escaped === 'n') {
    return '\n';
  }
  if (escaped === 't') {
    return '\t';
  }
  if (escaped === '\\') {
    return '\\';
  }
  return `\\${escaped}`;
};

/** Expands one printf-style format string. @param format - Format string. @param values - Token values. @returns Expanded text. */
const renderFormat = (format: string, values: DeepReadonly<ReadonlyMap<string, string>>): string =>
  format.replaceAll(
    /\\(?<escaped>[\s\S])|%(?<token>[\s\S])?/gu,
    (...args: DeepReadonly<[
      string,
string | undefined,
string | undefined,
    ]>): string => {
      const escaped: string | undefined = args[ONE];
      const token: string | undefined = args[TWO];
      if (typeof escaped !== 'undefined') {
        return decodeEscape(escaped);
      }
      if (typeof token === 'undefined' || token === '%') {
        return '%';
      }
      return values.get(token) ?? `%${token}`;
    },
  );

/** Renders the terse single-line format. @param view - Requested path and stats. @returns One space-separated line. */
const terseFormat = (view: DeepReadonly<StatView>): string => {
  const { requested, stats } = view;
  return [
    requested,
    num(stats.size),
    num(stats.blocks),
    num(stats.mode).toString(SIXTEEN),
    num(stats.uid),
    num(stats.gid),
    num(stats.dev),
    num(stats.ino),
    num(stats.nlink),
    num(stats.rdev).toString(SIXTEEN),
    Math.floor(num(stats.atimeMs) / THOUSAND),
    Math.floor(num(stats.mtimeMs) / THOUSAND),
    Math.floor(num(stats.ctimeMs) / THOUSAND),
    Math.floor(num(stats.birthtimeMs) / THOUSAND),
    num(stats.blksize),
  ].join(' ');
};
const mountPointCache: WeakMap<Runtime, Promise<string[]>> = new WeakMap<Runtime, Promise<string[]>>();

/** Reads and decodes the mount table. @returns Mount point list. */
const loadMountPoints = async (): Promise<string[]> => {
  const text: string = await fs.readFile('/proc/self/mountinfo', 'utf8').catch((): string => '');
  return text.split('\n').flatMap((line: string): string[] => {
    const point: string | undefined = line.split(' ')[FOUR];
    return typeof point === 'undefined'
      ? []
      : [
        point.replaceAll(/\\(?<octal>[0-7]{3})/gu, (...args: DeepReadonly<[string, string]>): string =>
          String.fromCharCode(Number.parseInt(args[ONE], 8))),
      ];
  });
};

/** Resolves the mount point containing a path. @param full - Absolute path. @returns Deepest covering mount point. */
const mountPoint = async (full: string): Promise<string> => {
  const runtime: Runtime = getRuntime();
  const pending: Promise<string[]> = mountPointCache.get(runtime) ?? loadMountPoints();
  mountPointCache.set(runtime, pending);
  let best: string = '/';
  for (const point of await pending) {
    if ((full === point || full.startsWith(point === '/' ? '/' : `${point}/`)) && point.length > best.length) {
      best = point;
    }
  }
  return best;
};

/** Builds the custom-format token map. @param view - Requested path, resolved path, stats and link target. @returns Format token values. */
const formatValues = async (view: DeepReadonly<StatView>): Promise<ReadonlyMap<string, string>> => {
  const {
    full,
    link,
    requested,
    stats,
  } = view;
  const group: string = await lookupGroup(num(stats.gid));
  const user: string = await lookupUser(num(stats.uid));
  const mount: string = await mountPoint(full);
  return new Map<string, string>([
    ['a', bitwiseAnd(num(stats.mode), OCTAL_7777).toString(EIGHT)],
    ['A', modeString(stats)],
    ['b', String(num(stats.blocks))],
    ['B', String(num(stats.blksize))],
    ['C', '?'],
    ['d', String(num(stats.dev))],
    ['F', typeName(stats)],
    ['f', num(stats.mode).toString(SIXTEEN)],
    ['g', String(num(stats.gid))],
    ['G', group],
    ['h', String(num(stats.nlink))],
    ['i', String(num(stats.ino))],
    ['L', full],
    ['m', mount],
    ['n', requested],
    ['N', typeof link === 'undefined' ? `'${requested}'` : `'${requested}' -> '${link}'`],
    ['o', String(num(stats.blksize))],
    ['r', num(stats.rdev).toString(SIXTEEN)],
    ['s', String(num(stats.size))],
    ['t', Math.floor(num(stats.rdev) / BYTE_COUNT).toString(SIXTEEN)],
    ['T', (num(stats.rdev) % BYTE_COUNT).toString(SIXTEEN)],
    ['u', String(num(stats.uid))],
    ['U', user],
    ['w', stats.birthtimeMs === ZERO ? '-' : stats.birthtime.toISOString()],
    ['W', String(Math.floor(num(stats.birthtimeMs) / THOUSAND))],
    ['x', stats.atime.toISOString()],
    ['X', String(Math.floor(num(stats.atimeMs) / THOUSAND))],
    ['y', stats.mtime.toISOString()],
    ['Y', String(Math.floor(num(stats.mtimeMs) / THOUSAND))],
    ['z', stats.ctime.toISOString()],
    ['Z', String(Math.floor(num(stats.ctimeMs) / THOUSAND))],
  ]);
};

/** Renders one entry with the requested formatter. @param view - Requested path, resolved path, stats and link target. @returns Formatted output. */
const formatEntry = async (view: DeepReadonly<StatView>): Promise<string> => {
  if (typeof view.input.format === 'undefined') {
    return view.input.terse ?? false ? terseFormat(view) : await defaultFormat(view);
  }
  return renderFormat(view.input.format, await formatValues(view));
};

/** Renders filesystem status for one path. @param requested - Requested path. @param full - Resolved path. @returns Filesystem status block. */
const formatFilesystem = async (requested: string, full: string): Promise<string> => {
  const stats: StatsFs = await fs.statfs(full).catch((error: unknown): never => {
    throw fromErrno(error, 'access');
  });
  return [
    `  File: "${requested}"`,
    `    ID: ${num(stats.type).toString(SIXTEEN)} Namelen: 255 Type: ${num(stats.type).toString(SIXTEEN)}`,
    `Block size: ${String(num(stats.bsize))}       Fundamental block size: ${String(num(stats.bsize))}`,
    `Blocks: Total: ${String(num(stats.blocks))} Free: ${String(num(stats.bfree))} Available: ${String(num(stats.bavail))}`,
    `Inodes: Total: ${String(num(stats.files))} Free: ${String(num(stats.ffree))}`,
  ].join('\n');
};

/** Renders file or filesystem status for every requested path. @param ctx - Run context. @param input - Tool input. @returns Joined status blocks. */
const run = async ({ ctx, input }: DeepReadonly<{ ctx: RunContext; input: Input }>): Promise<ToolResult> => {
  const blocks: string[] = [];
  const paths: string[] = requiredPaths(input, 'stat');
  await eachSequential(paths, async (requested): Promise<void> => {
    const target: ResolvedTarget
      = input.follow ?? false
        ? await ctx.sandbox.resolveFollow(requested)
        : await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    await ctx.permission.assert([{ boundary: target.full, target }]);
    if (input.filesystem ?? false) {
      blocks.push(await formatFilesystem(requested, target.full));
      return;
    }
    const stats: Stats | BigIntStats
      = input.follow ?? false
        ? await ctx.sandbox.stat(target.full, requested)
        : await ctx.sandbox.lstat(target.full, requested);
    const link: string | undefined = await readLink({ full: target.full, stats });
    blocks.push(
      await formatEntry({
        full: target.full,
        input,
        link,
        requested,
        stats,
      }),
    );
  });
  return textResult(blocks.join('\n'), { paths });
};
export const statTool = {
  description:
    'Display file or filesystem status with Linux `stat` semantics (`-L`, `-c`, `-t`, `-f`). Supports common and extended tokens for path, size, type, mode, owner, times, birth time, device, inode, mount point, filesystem type and SELinux context.',
  mutates: false,
  name: 'stat',
  pipeable: false,
  run: async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> =>
    await run({ ctx, input }),
  schema: inputSchema,
} satisfies ToolSpec<Input>;
