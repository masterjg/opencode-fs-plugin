import type { FileHandle, FileReadResult } from "node:fs/promises";
import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import assert from "node:assert/strict";
import { fs } from "../core/runtime.js";
import { collect, inputStream, readFiles } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import { FsError } from "../core/errors.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; lines: TOptional<TInteger>; bytes: TOptional<TInteger>; fromStart: TOptional<TBoolean>; quiet: TOptional<TBoolean>; verbose: TOptional<TBoolean>; follow: TOptional<TBoolean>; timeoutMs: TOptional<TInteger>; intervalMs: TOptional<TInteger>; maxBytes: TOptional<TInteger>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to read. Omit to read stdin." })),
    lines: Type.Optional(Type.Integer({ minimum: 1, description: "Number of lines. Default: 10 (`-n`)." })),
    bytes: Type.Optional(Type.Integer({ minimum: 1, description: "Number of bytes from the end (`-c`)." })),
    fromStart: Type.Optional(Type.Boolean({ description: "Treat lines as a 1-based starting line (`-n +N`)." })),
    quiet: Type.Optional(Type.Boolean({ description: "Never print file headers (`-q`)." })),
    verbose: Type.Optional(Type.Boolean({ description: "Always print file headers (`-v`)." })),
    follow: Type.Optional(Type.Boolean({ description: "Follow appended data for a bounded interval (`-f`)." })),
    timeoutMs: Type.Optional(
      Type.Integer({
        minimum: 100,
        maximum: 600_000,
        description: "Follow duration. Default: 10000.",
      }),
    ),
    intervalMs: Type.Optional(
      Type.Integer({
        minimum: 50,
        maximum: 10_000,
        description: "Follow poll interval. Default: 250.",
      }),
    ),
    maxBytes: Type.Optional(
      Type.Integer({ minimum: 1, description: "Maximum appended bytes to return. Default: 1048576." }),
    ),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface Target {
  requested: string;
  full: string;
  target: ResolvedTarget;
}

interface FollowOptions {
  timeoutMs: number;
  intervalMs: number;
  maxBytes: number;
}

interface FollowState {
  output: Buffer[];
  offset: number;
  appended: number;
}

export const tailTool: ToolSpec<Input> = {
  name: "tail",
  description:
    "Output the last part of files or stdin with Linux `tail` semantics (`-n`, `-n +N`, `-c`, `-q`, `-v`). " +
    "Bounded follow mode (`-f`) requires one file and a timeout.",
  schema: Schema,
  pipeable: "filter",
  mutates: false,
  async run(ctx: RunContext, input: { timeoutMs?: number; paths?: string[]; verbose?: boolean; lines?: number; maxBytes?: number; bytes?: number; follow?: boolean; quiet?: boolean; fromStart?: boolean; intervalMs?: number; }, io: IO) : Promise<ToolResult> {
    assertCountOptions(input);
    const count: number = input.bytes ?? input.lines ?? 10;
    const paths: string[] = input.paths ?? [];
    const targets: Target[] = await resolveTargets(
      ctx,
      paths,
      input.follow === true,
    );
    if (targets.length > 0) {
      await ctx.permission.assert(targets.map(({ target }: Target) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
    }

    assertFollowTarget(input, targets);
    const output: Buffer[] = await collectOutput(
      ctx,
      input,
      targets,
      count,
      io,
    );
    return textResult(Buffer.concat(output).toString("utf8"), { paths });
  },
};

/**
 * @param input -
 * @param targets -
 */
function assertFollowTarget(input: Input, targets: Target[]): void {
  if (input.follow === true && targets.length !== 1) {
    throw new FsError("follow requires exactly one file.", "invalid");
  }
}

/**
 * @param ctx -
 * @param input -
 * @param targets -
 * @param count -
 * @param io -
 * @returns
 */
async function collectOutput(
  ctx: RunContext,
  input: Input,
  targets: Target[],
  count: number,
  io: IO,
): Promise<Buffer[]> {
  if (input.follow === true) {
    const target: Target | undefined = targets[0];
    assert(target !== undefined);
    return followOutput(
      ctx,
      target,
      count,
      input,
    );
  }
  return readOutput(
    targets,
    count,
    input,
    io,
  );
}

/**
 * @param input -
 */
function assertCountOptions(input: Input): void {
  if (input.lines !== undefined && input.bytes !== undefined) {
    throw new FsError("tail accepts either lines or bytes, not both.", "invalid");
  }
}

/**
 * @param ctx -
 * @param paths -
 * @param follow -
 * @returns
 */
async function resolveTargets(ctx: RunContext, paths: string[], follow: boolean): Promise<Target[]> {
  const targets: Target[] = [];
  for (const requested of paths) {
    const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested).catch(async (error: unknown) : Promise<ResolvedTarget> => {
      if (follow && error instanceof FsError && error.code === "not-found") {
        return ctx.sandbox.resolveForCreate(requested);
      }
      throw error;
    });
    targets.push({
      requested,
      full: target.full,
      target,
    });
  }
  return targets;
}

/**
 * @param ctx -
 * @param target -
 * @param count -
 * @param input -
 * @returns
 */
async function followOutput(ctx: RunContext, target: Target, count: number, input: Input): Promise<Buffer[]> {
  const output: Buffer[] = [];
  if (input.quiet !== true && input.verbose === true) {
    output.push(header(target.requested));
  }
  output.push(await follow(
    target.full,
    count,
    input,
    ctx.signal,
  ),
  );
  return output;
}

/**
 * @param targets -
 * @param count -
 * @param input -
 * @param io -
 * @returns
 */
async function readOutput(targets: Target[], count: number, input: Input, io: IO): Promise<Buffer[]> {
  if (targets.length === 0) {
    const data: Buffer = await collect(inputStream([], io.stdin));
    return [tailBuffer(
      data,
      count,
      input,
    )];
  }
  return readEach(
    targets,
    count,
    input,
  );
}

/**
 * @param targets -
 * @param count -
 * @param input -
 * @returns
 */
async function readEach(targets: Target[], count: number, input: Input): Promise<Buffer[]> {
  const output: Buffer[] = [];
  for (const target of targets) {
    if (needsHeader(targets.length, input)) output.push(header(target.requested));
    const data: Buffer = await collect(readFiles([target.full]));
    output.push(tailBuffer(
      data,
      count,
      input,
    ));
  }
  return output;
}

/**
 * @param requested -
 * @returns
 */
function header(requested: string): Buffer {
  return Buffer.from(`==> ${requested} <==\n`);
}

/**
 * @param count -
 * @param input -
 * @returns
 */
function needsHeader(count: number, input: Input): boolean {
  if (input.quiet === true) return false;
  return count > 1 || input.verbose === true;
}

/**
 * @param full -
 * @param count -
 * @param input -
 * @param signal -
 * @returns
 */
async function follow(
  full: string,
  count: number,
  input: Input,
  signal: AbortSignal,
): Promise<Buffer> {
  const options: FollowOptions = followOptions(input);
  const deadline: number = Date.now() + options.timeoutMs;
  const state: FollowState = {
    output: [],
    offset: 0,
    appended: 0,
  };
  if (signal.aborted) return Buffer.alloc(0);

  await readInitial(
    full,
    count,
    input,
    state,
  );

  while (shouldContinue(
    deadline,
    signal,
    state,
    options,
  )) {
    await pollOnce(
      full,
      options,
      state,
      signal,
    );
  }
  return Buffer.concat(state.output);
}

/**
 * @param input -
 * @returns
 */
function followOptions(input: Input): FollowOptions {
  return {
    timeoutMs: Math.min(600_000, Math.max(100, input.timeoutMs ?? 10_000)),
    intervalMs: Math.min(10_000, Math.max(50, input.intervalMs ?? 250)),
    maxBytes: input.maxBytes ?? 1024 * 1024,
  };
}

/**
 * @param full -
 * @param count -
 * @param input -
 * @param state -
 * @returns
 */
async function readInitial(full: string, count: number, input: Input, state: FollowState): Promise<void> {
  try {
    const initial: Buffer = await fs.readFile(full);
    state.output.push(tailBuffer(
      initial,
      count,
      input,
    ));
    state.offset = initial.length;
  } catch {
    // Follow starts when the file appears.
  }
}

/**
 * @param deadline -
 * @param signal -
 * @param state -
 * @param options -
 * @returns
 */
function shouldContinue(deadline: number, signal: AbortSignal, state: FollowState, options: FollowOptions): boolean {
  return Date.now() < deadline && !signal.aborted && state.appended < options.maxBytes;
}

/**
 * @param full -
 * @param options -
 * @param state -
 * @param signal -
 * @returns
 */
async function pollOnce(full: string, options: FollowOptions, state: FollowState, signal: AbortSignal): Promise<void> {
  let stats: Awaited<ReturnType<typeof fs.stat>>;
  try {
    stats = await fs.stat(full);
  } catch {
    state.offset = 0;
    await delay(options.intervalMs, signal);
    return;
  }
  if (stats.size < state.offset) state.offset = 0;
  if (stats.size > state.offset) {
    await appendNew(
      full,
      stats.size,
      options,
      state,
    );
  }
  await delay(options.intervalMs, signal);
}

/**
 * @param full -
 * @param size -
 * @param options -
 * @param state -
 * @returns
 */
async function appendNew(full: string, size: number, options: FollowOptions, state: FollowState): Promise<void> {
  const length: number = Math.min(size - state.offset, options.maxBytes - state.appended);
  const data: Buffer = await readRange(
    full,
    state.offset,
    length,
  );
  if (data.length > 0) {
    state.output.push(data);
    state.offset += data.length;
    state.appended += data.length;
  }
}

/**
 * @param full -
 * @param start -
 * @param length -
 * @returns
 */
async function readRange(full: string, start: number, length: number): Promise<Buffer> {
  const handle: FileHandle = await fs.open(full, "r");
  try {
    const buffer: Buffer<ArrayBuffer> = Buffer.alloc(Math.max(0, length));
    const { bytesRead }: FileReadResult<Buffer<ArrayBuffer>> = await handle.read(
      buffer,
      0,
      buffer.length,
      start,
    );
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

/**
 * @param ms -
 * @param signal -
 * @returns
 */
function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve: (value: void | PromiseLike<void>) => void) : void => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const timer: NodeJS.Timeout = setTimeout(() : void => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    /** onAbort. */
    const onAbort: () => void = (): void => {
      clearTimeout(timer);
      resolve();
    };
    signal.addEventListener(
      "abort",
      onAbort,
      { once: true },
    );
  });
}

/**
 * @param data -
 * @param count -
 * @param input -
 * @returns
 */
function tailBuffer(data: Buffer, count: number, input: Input): Buffer {
  if (input.bytes !== undefined) return data.subarray(Math.max(0, data.length - count));
  const text: string = data.toString("utf8");
  const trailing: boolean = text.endsWith("\n");
  const parts: string[] = text.split("\n");
  if (trailing) parts.pop();
  if (input.fromStart === true) return Buffer.from(parts.slice(count - 1).join("\n") + (trailing ? "\n" : ""), "utf8");
  return Buffer.from(parts.slice(Math.max(0, parts.length - count)).join("\n") + (trailing ? "\n" : ""), "utf8");
}
