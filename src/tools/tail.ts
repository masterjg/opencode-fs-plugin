/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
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

function assertFollowTarget(input: Input, targets: Target[]): void {
  if (input.follow === true && targets.length !== 1) {
    throw new FsError("follow requires exactly one file.", "invalid");
  }
}

async function collectOutput(
  ctx: RunContext,
  input: Input,
  targets: Target[],
  count: number,
  io: IO,
): Promise<Buffer[]> {
  return input.follow === true
    ? followOutput(
      ctx,
      targets[0] as Target,
      count,
      input,
    )
    : readOutput(
      targets,
      count,
      input,
      io,
    );
}

function assertCountOptions(input: Input): void {
  if (input.lines !== undefined && input.bytes !== undefined) {
    throw new FsError("tail accepts either lines or bytes, not both.", "invalid");
  }
}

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

async function readOutput(targets: Target[], count: number, input: Input, io: IO): Promise<Buffer[]> {
  if (targets.length === 0) {
    const data: Buffer<ArrayBufferLike> = await collect(await inputStream([], io.stdin));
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

async function readEach(targets: Target[], count: number, input: Input): Promise<Buffer[]> {
  const output: Buffer[] = [];
  for (const target of targets) {
    if (needsHeader(targets.length, input)) output.push(header(target.requested));
    const data: Buffer<ArrayBufferLike> = await collect(readFiles([target.full]));
    output.push(tailBuffer(
      data,
      count,
      input,
    ));
  }
  return output;
}

function header(requested: string): Buffer {
  return Buffer.from(`==> ${requested} <==\n`);
}

function needsHeader(count: number, input: Input): boolean {
  if (input.quiet === true) return false;
  return count > 1 || input.verbose === true;
}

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

function followOptions(input: Input): FollowOptions {
  return {
    timeoutMs: Math.min(600_000, Math.max(100, input.timeoutMs ?? 10_000)),
    intervalMs: Math.min(10_000, Math.max(50, input.intervalMs ?? 250)),
    maxBytes: input.maxBytes ?? 1024 * 1024,
  };
}

async function readInitial(full: string, count: number, input: Input, state: FollowState): Promise<void> {
  try {
    const initial: NonSharedBuffer = await fs.readFile(full);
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

function shouldContinue(deadline: number, signal: AbortSignal, state: FollowState, options: FollowOptions): boolean {
  return Date.now() < deadline && !signal.aborted && state.appended < options.maxBytes;
}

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

async function appendNew(full: string, size: number, options: FollowOptions, state: FollowState): Promise<void> {
  const length: number = Math.min(size - state.offset, options.maxBytes - state.appended);
  const data: Buffer<ArrayBufferLike> = await readRange(
    full,
    state.offset,
    length,
  );
  /* v8 ignore next -- the file can shrink between stat and read */
  if (data.length > 0) {
    state.output.push(data);
    state.offset += data.length;
    state.appended += data.length;
  }
}

async function readRange(full: string, start: number, length: number): Promise<Buffer> {
  const handle: fs.FileHandle = await fs.open(full, "r");
  try {
    const buffer: Buffer<ArrayBuffer> = Buffer.alloc(Math.max(0, length));
    const { bytesRead }: fs.FileReadResult<Buffer<ArrayBuffer>> = await handle.read(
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

function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve: (value: void | PromiseLike<void>) => void) : void => {
    /* v8 ignore next 4 -- follow checks the signal before calling delay */
    if (signal.aborted) {
      resolve();
      return;
    }
    const timer: NodeJS.Timeout = setTimeout(() : void => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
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

function tailBuffer(data: Buffer, count: number, input: Input): Buffer {
  if (input.bytes !== undefined) return data.subarray(Math.max(0, data.length - count));
  const text: string = data.toString("utf8");
  const trailing: boolean = text.endsWith("\n");
  const parts: string[] = text.split("\n");
  if (trailing) parts.pop();
  /* v8 ignore next */
  if (input.fromStart === true) return Buffer.from(parts.slice(count - 1).join("\n") + (trailing ? "\n" : ""), "utf8");
  return Buffer.from(parts.slice(Math.max(0, parts.length - count)).join("\n") + (trailing ? "\n" : ""), "utf8");
}
