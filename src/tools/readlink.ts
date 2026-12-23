import * as path from 'node:path';
import {
  errnoCode,
  fromErrno,
  FsError,
  isMissing,
} from '../core/errors.js';
import {
  NUMBER_40,
  ONE,
  ZERO,
} from '../core/numbers.js';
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
  TLiteral,
  TObject,
  TOptional,
  TString,
  TUnion,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { typebox } from '../core/typebox.js';
type Mode = 'raw' | 'canonical' | 'existing' | 'missing';
const MODES: ReadonlySet<Mode> = new Set([
  'raw',
  'canonical',
  'existing',
  'missing',
]);
const inputSchema: TObject<{
  mode: TOptional<TUnion<TLiteral<Mode>[]>>;
  noNewline: TOptional<TBoolean>;
  paths: TArray<TString>;
}> = typebox.object(
  {
    mode: typebox.optional(
      typebox.union(
        [...MODES].map((value: Mode): TLiteral<Mode> => typebox.literal(value)),
        { description: 'raw, canonical (-f), existing (-e), or missing (-m). Default: raw.' },
      ),
    ),
    noNewline: typebox.optional(typebox.boolean({ description: 'Do not append a newline (`-n`).' })),
    paths: typebox.array(typebox.string({ minLength: ONE }), { minItems: ONE }),
  },
  { additionalProperties: false },
);
const DEFAULT_MODE = 'raw';
type Input = Static<typeof inputSchema>;

/** Resolve the requested path with the mode-specific sandbox resolver. @param ctx - Run context. @param requested - Requested path. @param mode - Readlink mode. @returns Resolved target. */
const resolveRequested = async (
  ctx: DeepReadonly<RunContext>,
  { requested, mode }: DeepReadonly<{ mode: Mode; requested: string }>,
): Promise<ResolvedTarget> => {
  if (mode === 'missing') {
    return await ctx.sandbox.resolveForCreate(requested);
  }
  return await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
};

/** Print the raw symlink target. @param requested - Requested path. @param full - Resolved path. @returns Link target. */
const rawLink = async ({ requested, full }: Readonly<{ full: string; requested: string }>): Promise<string> =>
  await fs.readlink(full).catch((error: unknown): never => {
    if (errnoCode(error) === 'EINVAL') {
      throw new FsError(`"${requested}" is not a symbolic link.`, 'not-file');
    }
    throw fromErrno(error);
  });

/** A canonical path tail and the requested path used in errors. */
interface DanglingRequest {
  readonly requested: string;
  readonly start: string;
}

/** Follow a canonical path tail until the first missing component. @param request - Path to resolve and the requested path for errors. @returns Resolved path. */
const resolveDanglingStep = async (request: DanglingRequest, current: string, depth: number): Promise<string> => {
  if (depth >= NUMBER_40) {
    throw new FsError(`Too many symbolic links: "${request.requested}".`, 'io');
  }
  const stats: Awaited<ReturnType<typeof fs.lstat>> | undefined = await fs
    .lstat(current)
    .catch((): undefined => NO_VALUE);
  if (!(stats?.isSymbolicLink() ?? false)) {
    return current;
  }
  const link: string = await fs.readlink(current);
  return await resolveDanglingStep(
    request,
    path.resolve(path.dirname(current), link),
    depth + ONE,
  );
};
const resolveDangling = async (request: DanglingRequest): Promise<string> =>
  await resolveDanglingStep(
    request,
    request.start,
    ZERO,
  );

/** Print the canonical path, resolving a dangling tail manually. @param ctx - Run context. @param requested - Requested path. @param full - Resolved path. @returns Canonical path. */
const canonicalLink = async ({
  ctx,
  requested,
  full,
}: DeepReadonly<
  Readonly<{
    ctx: RunContext;
    full: string;
    requested: string;
  }>
>): Promise<string> => {
  try {
    return await fs.realpath(full);
  } catch (error: unknown) {
    if (!isMissing(error)) {
      throw fromErrno(error);
    }
  }
  const parent: ResolvedTarget = await ctx.sandbox.resolveParent(requested);
  return await resolveDangling({ requested, start: path.join(parent.full, path.basename(full)) });
};

/** Render one path in the requested readlink mode. @param ctx - Run context. @param requested - Requested path. @param full - Resolved path. @param mode - Readlink mode. @returns Rendered path. */
const resolveLink = async (
  ctx: DeepReadonly<RunContext>,
  {
    requested,
    full,
    mode,
  }: DeepReadonly<{
    full: string;
    mode: Mode;
    requested: string;
  }>,
): Promise<string> => {
  if (mode === 'raw') {
    return await rawLink({ full, requested });
  }
  if (mode === 'existing') {
    return await fs.realpath(full).catch((error: unknown): never => {
      if (!isMissing(error)) {
        throw fromErrno(error, 'access');
      }
      throw new FsError(`Not found: "${requested}"`, 'not-found');
    });
  }
  if (mode === 'canonical') {
    return await canonicalLink({
      ctx,
      full,
      requested,
    });
  }
  return (await ctx.sandbox.resolveForCreate(requested)).full;
};
export const readlinkTool = {
  description:
    'Print symbolic-link targets or canonical paths with Linux `readlink` semantics (`-f`, `-e`, `-m`, `-n`).',
  mutates: false,
  name: 'readlink',
  pipeable: false,
  async run(ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> {
    const mode: Mode = input.mode ?? DEFAULT_MODE;
    const results: string[] = [];
    await eachSequential(input.paths, async (requested): Promise<void> => {
      const target: ResolvedTarget = await resolveRequested(ctx, { mode, requested });
      await ctx.permission.assert([{ boundary: target.full, target }]);
      results.push(
        await resolveLink(ctx, {
          full: target.full,
          mode,
          requested,
        }),
      );
    });
    const text: string = results.join(input.noNewline ?? false ? '' : '\n');
    return textResult(input.noNewline ?? false ? text : `${text}\n`, { mode, paths: input.paths });
  },
  schema: inputSchema,
} satisfies ToolSpec<Input>;
