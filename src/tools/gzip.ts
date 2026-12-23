import { fromErrno, FsError } from '../core/errors.js';
import {
  gunzip as gunzipBuffer,
  gzip as gzipBuffer,
  type InputType,
  type ZlibOptions,
} from 'node:zlib';
import {
  type IO,
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import {
  NINE,
  ONE,
  SIX,
  ZERO,
} from '../core/numbers.js';
import {
  outputBoundary,
  resolveOutputTarget,
  writeOutput,
} from '../core/safe-output.js';
import type {
  Static,
  TArray,
  TBoolean,
  TInteger,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import { boolField } from '../core/text-tool.js';
import { collect } from '../core/stream.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import { mapLimit } from '../core/parallel.js';
import { NO_VALUE } from '../core/absent.js';
import { OCTAL_666 } from '../core/numbers-base.js';
import { pathExists } from '../core/fsutil.js';
import { promisify } from 'node:util';
import type { ResolvedTarget } from '../core/sandbox.js';
import { typebox } from '../core/typebox.js';
type Zipper = (buffer: DeepReadonly<InputType>, options?: DeepReadonly<ZlibOptions>) => Promise<Buffer>;
const gzipAsync: Zipper = promisify(gzipBuffer);
const gunzipAsync: Zipper = promisify(gunzipBuffer);
const keepField: TOptional<TBoolean> = boolField('Keep the input file (`-k`).');
const forceField: TOptional<TBoolean> = boolField('Overwrite existing output (`-f`).');

/** Builds the shared path list field for one direction. @param verb - Operation verb used in the description. @returns The optional path array field. */
const pathsField = (verb: string): TOptional<TArray<TString>> =>
  typebox.optional(
    typebox.array(typebox.string({ minLength: ONE }), { description: `Files to ${verb}. Omit to read stdin.` }),
  );

/** Builds the shared stdout field for one direction. @param verb - Operation verb used in the description. @returns The optional boolean field. */
const stdoutField = (verb: string): TOptional<TBoolean> =>
  typebox.optional(typebox.boolean({ description: `Write ${verb} data to stdout (\`-c\`).` }));
const gzipSchema: TObject<{
  force: TOptional<TBoolean>;
  keep: TOptional<TBoolean>;
  level: TOptional<TInteger>;
  paths: TOptional<TArray<TString>>;
  stdout: TOptional<TBoolean>;
}> = typebox.object(
  {
    force: forceField,
    keep: keepField,
    level: typebox.optional(
      typebox.integer({
        description: 'Compression level (`-1`..`-9`).',
        maximum: NINE,
        minimum: ZERO,
      }),
    ),
    paths: pathsField('compress'),
    stdout: stdoutField('compressed'),
  },
  { additionalProperties: false },
);
const gunzipSchema: TObject<{
  force: TOptional<TBoolean>;
  keep: TOptional<TBoolean>;
  paths: TOptional<TArray<TString>>;
  stdout: TOptional<TBoolean>;
  suffix: TOptional<TString>;
}> = typebox.object(
  {
    force: forceField,
    keep: keepField,
    paths: pathsField('decompress'),
    stdout: stdoutField('decompressed'),
    suffix: typebox.optional(typebox.string({ description: 'Input suffix. Default: .gz.' })),
  },
  { additionalProperties: false },
);
type GzipInput = Static<typeof gzipSchema>;
type GunzipInput = Static<typeof gunzipSchema>;
interface TransformInput {
  force?: boolean;
  keep?: boolean;
  paths?: string[];
  stdout?: boolean;
}
interface Task {
  destination: ResolvedTarget;
  requested: string;
  source: ResolvedTarget;
}
interface TransformMode {
  readonly destination: (requested: string) => string;
  readonly transform: (data: DeepReadonly<Buffer>) => Promise<Buffer>;
}
interface TransformRequest {
  readonly input: TransformInput;
  readonly io: IO;
  readonly mode: TransformMode;
}

/** Reads one source, transforming and then writing it. @param call - Run context, resolved task, tool input and direction. @returns Transformed bytes, or an empty buffer in file mode. */
const destinationBlocked = async (input: DeepReadonly<TransformInput>, task: DeepReadonly<Task>): Promise<boolean> =>
  !(input.force ?? false) && await pathExists(task.destination.full);

const removeSourceUnlessKept = async (input: DeepReadonly<TransformInput>, task: DeepReadonly<Task>): Promise<void> => {
  if (input.keep ?? false) {
    return;
  }
  await fs.unlink(task.source.full).catch((): undefined => NO_VALUE);
};

const transformOne = async ({
  ctx,
  task,
  input,
  mode,
}: DeepReadonly<{
  ctx: RunContext;
  input: TransformInput;
  mode: TransformMode;
  task: Task;
}>): Promise<Buffer> => {
  const data: Buffer = await fs.readFile(task.source.full).catch((error: unknown): never => {
    throw fromErrno(error);
  });
  const result: Buffer = await mode.transform(data);
  if (input.stdout ?? false) {
    return result;
  }
  if (await destinationBlocked(input, task)) {
    throw new FsError(`Output exists: "${task.destination.full}"`, 'exists');
  }
  await writeOutput(
    task.destination.full,
    result,
    { mode: OCTAL_666, signal: ctx.signal },
  );
  await removeSourceUnlessKept(input, task);
  return Buffer.alloc(ZERO);
};

/** Resolves the source and destination of every input path. @param ctx - Run context. @param paths - Requested input paths. @param stdout - Whether output goes to stdout. @param mode - Direction-specific transform. @returns Resolved tasks. */
const transformTargets = async (
  ctx: DeepReadonly<RunContext>,
  paths: DeepReadonly<string[]>,
  stdout: boolean,
  mode: TransformMode,
): Promise<Task[]> => {
  const targets: Task[] = [];
  await eachSequential(paths, async (requested): Promise<void> => {
    const outputPath: string | undefined = stdout ? NO_VALUE : mode.destination(requested);
    const source: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    const destination: ResolvedTarget
      = typeof outputPath === 'undefined' ? source : await resolveOutputTarget(ctx.sandbox, outputPath);
    targets.push({
      destination,
      requested,
      source,
    });
  });
  return targets;
};

/** Runs the shared stdin/file transform pipeline. @param ctx - Run context. @param request - Tool input, IO streams and direction. @returns Command result. */
const runTransform = async (
  ctx: DeepReadonly<RunContext>,
  request: DeepReadonly<TransformRequest>,
): Promise<ToolResult> => {
  const {
    input,
    io,
    mode,
  } = request;
  const paths: readonly string[] = input.paths ?? [];
  if (paths.length === ZERO) {
    if (typeof io.stdin === 'undefined') {
      throw new FsError('no input files and no stdin.', 'invalid');
    }
    return {
      exitCode: ZERO,
      metadata: { stdin: true },
      stdout: await mode.transform(await collect(io.stdin)),
    };
  }
  const stdout: boolean = input.stdout ?? false;
  const targets: Task[] = await transformTargets(
    ctx,
    paths,
    stdout,
    mode,
  );
  await ctx.permission.assert(
    targets.flatMap((task: DeepReadonly<Task>): { boundary: string; target: ResolvedTarget }[] => [
      { boundary: outputBoundary(task.source.full), target: task.source },
      ...stdout ? [] : [{ boundary: outputBoundary(task.destination.full), target: task.destination }],
    ]),
  );
  const results: Buffer[] = await mapLimit(
    targets,
    ctx.concurrency,
    async (task: DeepReadonly<Task>): Promise<Buffer> =>
      await transformOne({
        ctx,
        input,
        mode,
        task,
      }),
    ctx.signal,
  );
  return stdout
    ? {
      exitCode: ZERO,
      metadata: { files: paths },
      stdout: Buffer.concat(results),
    }
    : textResult('', { files: paths });
};
export const gzipTool: ToolSpec<GzipInput> = {
  description:
    'Compress files or stdin with gzip semantics (`-k`, `-f`, `-c`, `-1`..`-9`). File mode writes `<name>.gz` and removes the source unless keep is true.',
  mutates: true,
  name: 'gzip',
  pipeable: 'filter',
  run: async (
    ctx: DeepReadonly<RunContext>,
    input: DeepReadonly<GzipInput>,
    io: DeepReadonly<IO>,
  ): Promise<ToolResult> =>
    await runTransform(ctx, {
      input,
      io,
      mode: {
        destination: (requested: string): string => `${requested}.gz`,
        transform: async (data: DeepReadonly<Buffer>): Promise<Buffer> =>
          await gzipAsync(data, { level: input.level ?? SIX }),
      },
    }),
  schema: gzipSchema,
};
export const gunzipTool: ToolSpec<GunzipInput> = {
  description:
    'Decompress gzip files or stdin (`-k`, `-f`, `-c`, suffix). File mode strips the suffix and removes the source unless keep is true.',
  mutates: true,
  name: 'gunzip',
  pipeable: 'filter',
  run: async (
    ctx: DeepReadonly<RunContext>,
    input: DeepReadonly<GunzipInput>,
    io: DeepReadonly<IO>,
  ): Promise<ToolResult> => {
    const suffix: string = input.suffix ?? '.gz';
    return await runTransform(ctx, {
      input,
      io,
      mode: {
        destination: (requested: string): string => {
          if (!requested.endsWith(suffix)) {
            throw new FsError(`"${requested}" does not end with ${suffix}.`, 'invalid');
          }
          return requested.slice(ZERO, -suffix.length);
        },
        transform: async (data: DeepReadonly<Buffer>): Promise<Buffer> =>
          await gunzipAsync(data).catch((error: unknown): never => {
            throw fromErrno(error);
          }),
      },
    });
  },
  schema: gunzipSchema,
};
