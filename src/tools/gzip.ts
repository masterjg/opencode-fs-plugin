/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import { gzip as gzipBuffer, gunzip as gunzipBuffer } from "node:zlib";
import { promisify } from "node:util";
import type { InputType, ZlibOptions } from "node:zlib";
import { FsError, fromErrno } from "../core/errors.js";
import { mapLimit } from "../core/parallel.js";
import { outputBoundary, resolveOutputTarget, writeOutput } from "../core/safe-output.js";
import { collect } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const gzipAsync: (buffer: InputType, options?: ZlibOptions) => Promise<NonSharedBuffer> = promisify(gzipBuffer);
const gunzipAsync: (buffer: InputType, options?: ZlibOptions) => Promise<NonSharedBuffer> = promisify(gunzipBuffer);

const GzipSchema: TObject<{ paths: TOptional<TArray<TString>>; keep: TOptional<TBoolean>; force: TOptional<TBoolean>; stdout: TOptional<TBoolean>; level: TOptional<TInteger>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to compress. Omit to read stdin." })),
    keep: Type.Optional(Type.Boolean({ description: "Keep the input file (`-k`)." })),
    force: Type.Optional(Type.Boolean({ description: "Overwrite existing output (`-f`)." })),
    stdout: Type.Optional(Type.Boolean({ description: "Write compressed data to stdout (`-c`)." })),
    level: Type.Optional(Type.Integer({
      minimum: 0,
      maximum: 9,
      description: "Compression level (`-1`..`-9`).",
    })),
  },
  { additionalProperties: false },
);

const GunzipSchema: TObject<{ paths: TOptional<TArray<TString>>; keep: TOptional<TBoolean>; force: TOptional<TBoolean>; stdout: TOptional<TBoolean>; suffix: TOptional<TString>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to decompress. Omit to read stdin." })),
    keep: Type.Optional(Type.Boolean({ description: "Keep the input file (`-k`)." })),
    force: Type.Optional(Type.Boolean({ description: "Overwrite existing output (`-f`)." })),
    stdout: Type.Optional(Type.Boolean({ description: "Write decompressed data to stdout (`-c`)." })),
    suffix: Type.Optional(Type.String({ description: "Input suffix. Default: .gz." })),
  },
  { additionalProperties: false },
);

type GzipInput = Static<typeof GzipSchema>;
type GunzipInput = Static<typeof GunzipSchema>;

interface Task {
  requested: string;
  source: ResolvedTarget;
  destination: ResolvedTarget;
}

export const gzipTool: ToolSpec<GzipInput> = {
  name: "gzip",
  description:
    "Compress files or stdin with gzip semantics (`-k`, `-f`, `-c`, `-1`..`-9`). " +
    "File mode writes `<name>.gz` and removes the source unless keep is true.",
  schema: GzipSchema,
  pipeable: "filter",
  mutates: true,
  async run(ctx: RunContext, input: { force?: boolean; paths?: string[]; stdout?: boolean; keep?: boolean; level?: number; }, io: IO) : Promise<ToolResult> {
    if (input.paths === undefined || input.paths.length === 0) return await compressStdin(input, io);
    const paths: string[] = input.paths;
    const targets: Task[] = await gzipTargets(
      ctx,
      paths,
      input.stdout === true,
    );
    await assertTaskPermissions(
      ctx,
      targets,
      input.stdout === true,
    );
    const results: NonSharedBuffer[] = await mapLimit(
      targets,
      ctx.concurrency,
      async (task: Task): Promise<NonSharedBuffer> => compressOne(
        ctx,
        task,
        input,
      ),
      ctx.signal,
    );
    return await taskResult(
      input,
      paths,
      results,
    );
  },
};

export const gunzipTool: ToolSpec<GunzipInput> = {
  name: "gunzip",
  description:
    "Decompress gzip files or stdin (`-k`, `-f`, `-c`, suffix). File mode strips the suffix and removes the source unless keep is true.",
  schema: GunzipSchema,
  pipeable: "filter",
  mutates: true,
  async run(ctx: RunContext, input: { force?: boolean; paths?: string[]; stdout?: boolean; keep?: boolean; suffix?: string; }, io: IO) : Promise<ToolResult> {
    if (input.paths === undefined || input.paths.length === 0) return await decompressStdin(io);
    const paths: string[] = input.paths;
    const targets: Task[] = await gunzipTargets(
      ctx,
      paths,
      input.stdout === true,
      input.suffix ?? ".gz",
    );
    await assertTaskPermissions(
      ctx,
      targets,
      input.stdout === true,
    );
    const results: NonSharedBuffer[] = await mapLimit(
      targets,
      ctx.concurrency,
      async (task: Task): Promise<NonSharedBuffer> => decompressOne(
        ctx,
        task,
        input,
      ),
      ctx.signal,
    );
    return await taskResult(
      input,
      paths,
      results,
    );
  },
};

/**
 * Compress the piped stdin buffer.
 *
 * @param {GzipInput} input - Tool input.
 * @param {IO} io - IO streams.
 * @returns {Promise<ToolResult>} Compressed stdout.
 */
async function compressStdin(input: GzipInput, io: IO): Promise<ToolResult> {
  if (io.stdin === undefined) throw new FsError("no input files and no stdin.", "invalid");
  const compressed: NonSharedBuffer = await gzipAsync(await collect(io.stdin), { level: input.level ?? 6 });
  return {
    stdout: compressed,
    exitCode: 0,
    metadata: { stdin: true },
  };
}

/**
 * Decompress the piped stdin buffer.
 *
 * @param {IO} io - IO streams.
 * @returns {Promise<ToolResult>} Decompressed stdout.
 */
async function decompressStdin(io: IO): Promise<ToolResult> {
  if (io.stdin === undefined) throw new FsError("no input files and no stdin.", "invalid");
  /* v8 ignore next 3 */
  const data: NonSharedBuffer = await gunzipAsync(await collect(io.stdin)).catch((error: unknown): never => {
    throw fromErrno(error);
  });
  return {
    stdout: data,
    exitCode: 0,
    metadata: { stdin: true },
  };
}

/**
 * Resolve the source and `.gz` destination of every input path.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string[]} paths - Requested input paths.
 * @param {boolean} stdout - Whether output goes to stdout.
 * @returns {Promise<Task[]>} Resolved tasks.
 */
async function gzipTargets(ctx: RunContext, paths: string[], stdout: boolean): Promise<Task[]> {
  const targets: Task[] = [];
  for (const requested of paths) {
    const source: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    const destination: ResolvedTarget = stdout
      ? source
      : await resolveOutputTarget(ctx.sandbox, `${requested}.gz`);
    targets.push({
      requested,
      source,
      destination,
    });
  }
  return targets;
}

/**
 * Resolve the source and suffix-stripped destination of every input path.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string[]} paths - Requested input paths.
 * @param {boolean} stdout - Whether output goes to stdout.
 * @param {string} suffix - Input suffix to strip.
 * @returns {Promise<Task[]>} Resolved tasks.
 */
async function gunzipTargets(
  ctx: RunContext,
  paths: string[],
  stdout: boolean,
  suffix: string,
): Promise<Task[]> {
  const targets: Task[] = [];
  for (const requested of paths) {
    if (!requested.endsWith(suffix)) throw new FsError(`"${requested}" does not end with ${suffix}.`, "invalid");
    const source: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    const output: string = requested.slice(0, -suffix.length);
    const destination: ResolvedTarget = stdout
      ? source
      : await resolveOutputTarget(ctx.sandbox, output);
    targets.push({
      requested,
      source,
      destination,
    });
  }
  return targets;
}

/**
 * Assert read and write access for every task.
 *
 * @param {RunContext} ctx - Run context.
 * @param {Task[]} targets - Resolved tasks.
 * @param {boolean} stdout - Whether output goes to stdout.
 * @returns {Promise<void>} Resolves once the permission gate passes.
 */
async function assertTaskPermissions(ctx: RunContext, targets: Task[], stdout: boolean): Promise<void> {
  await ctx.permission.assert(
    targets.flatMap((task: Task): { target: ResolvedTarget; boundary: string; }[] => [
      { target: task.source, boundary: outputBoundary(task.source.full) },
      /* v8 ignore next */
      ...(stdout ? [] : [{ target: task.destination, boundary: outputBoundary(task.destination.full) }]),
    ]),
  );
}

/**
 * Compress one task, writing or returning its result.
 *
 * @param {RunContext} ctx - Run context.
 * @param {Task} task - Resolved task.
 * @param {GzipInput} input - Tool input.
 * @returns {Promise<NonSharedBuffer>} Compressed bytes, or an empty buffer in file mode.
 */
async function compressOne(ctx: RunContext, task: Task, input: GzipInput): Promise<NonSharedBuffer> {
  /* v8 ignore next */
  const data: NonSharedBuffer = await fs.readFile(task.source.full).catch((error: unknown): never => {
    throw fromErrno(error);
  });
  const compressed: NonSharedBuffer = await gzipAsync(data, { level: input.level ?? 6 });
  if (input.stdout === true) return compressed;
  await writeUnique(
    ctx,
    task.destination,
    compressed,
    input.force === true,
  );
  /* v8 ignore next */
  if (input.keep !== true) await fs.unlink(task.source.full).catch((): undefined => undefined);
  return Buffer.alloc(0);
}

/**
 * Decompress one task, writing or returning its result.
 *
 * @param {RunContext} ctx - Run context.
 * @param {Task} task - Resolved task.
 * @param {GunzipInput} input - Tool input.
 * @returns {Promise<NonSharedBuffer>} Decompressed bytes, or an empty buffer in file mode.
 */
async function decompressOne(ctx: RunContext, task: Task, input: GunzipInput): Promise<NonSharedBuffer> {
  /* v8 ignore next */
  const data: NonSharedBuffer = await fs.readFile(task.source.full).catch((error: unknown): never => {
    throw fromErrno(error);
  });
  /* v8 ignore next */
  const decompressed: NonSharedBuffer = await gunzipAsync(data).catch((error: unknown): never => {
    throw fromErrno(error);
  });
  /* v8 ignore next */
  if (input.stdout === true) return decompressed;
  await writeUnique(
    ctx,
    task.destination,
    decompressed,
    input.force === true,
  );
  /* v8 ignore next */
  if (input.keep !== true) await fs.unlink(task.source.full).catch((): undefined => undefined);
  return Buffer.alloc(0);
}

/**
 * Write bytes to a fresh destination unless overwriting is forced.
 *
 * @param {RunContext} ctx - Run context.
 * @param {ResolvedTarget} destination - Destination target.
 * @param {NonSharedBuffer} data - Bytes to write.
 * @param {boolean} force - Whether an existing file may be replaced.
 * @returns {Promise<void>} Resolves once the output is written.
 */
async function writeUnique(
  ctx: RunContext,
  destination: ResolvedTarget,
  data: NonSharedBuffer,
  force: boolean,
): Promise<void> {
  if (!force && (await exists(destination.full))) {
    throw new FsError(`Output exists: "${destination.full}"`, "exists");
  }
  await writeOutput(
    destination.full,
    data,
    false,
    0o666,
    ctx.signal,
  );
}

/**
 * Shape the command result for stdout or file mode.
 *
 * @param {{ stdout?: boolean }} input - Tool input.
 * @param {string[]} paths - Requested input paths.
 * @param {NonSharedBuffer[]} results - Per-task results.
 * @returns {Promise<ToolResult>} Command result.
 */
async function taskResult(
  input: { stdout?: boolean },
  paths: string[],
  results: NonSharedBuffer[],
): Promise<ToolResult> {
  /* v8 ignore next */
  if (input.stdout === true) {
    return {
      stdout: Buffer.concat(results),
      exitCode: 0,
      metadata: { files: paths },
    };
  }
  return textResult("", { files: paths });
}

async function exists(target: string): Promise<boolean> {
  try {
    await fs.lstat(target);
    return true;
  } catch {
    return false;
  }
}
