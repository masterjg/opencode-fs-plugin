import type { FileHandle, FileReadResult } from "node:fs/promises";
import { timeoutMsField } from "../core/schema-fields.js";
import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TOptional, TString } from "@sinclair/typebox";
import assert from "node:assert/strict";
import { fs } from "../core/runtime.js";
import { collect, inputStream, readFiles } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import { FsError } from "../core/errors.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const FIELDS = {
  int: (minimum: number, description: string, maximum?: number): TOptional<TInteger> => Type.Optional(Type.Integer({
    minimum,
    description,
    ...(maximum === undefined ? {} : { maximum }),
  })),
  bool: (description: string): TOptional<TBoolean> => Type.Optional(Type.Boolean({ description })),
  list: (description: string): TOptional<TArray<TString>> => Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description })),
};

const Schema = Type.Object(
  {
    paths: FIELDS.list("Files to read. Omit to read stdin."),
    lines: FIELDS.int(1, "Number of lines. Default: 10 (`-n`)."),
    bytes: FIELDS.int(1, "Number of bytes from the end (`-c`)."),
    fromStart: FIELDS.bool("Treat lines as a 1-based starting line (`-n +N`)."),
    quiet: FIELDS.bool("Never print file headers (`-q`)."),
    verbose: FIELDS.bool("Always print file headers (`-v`)."),
    follow: FIELDS.bool("Follow appended data for a bounded interval (`-f`)."),
    timeoutMs: timeoutMsField("Follow duration. Default: 10000."),
    intervalMs: FIELDS.int(50, "Follow poll interval. Default: 250.", 10_000),
    maxBytes: FIELDS.int(1, "Maximum appended bytes to return. Default: 1048576."),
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

interface TailView {
  readonly count: number;
  readonly input: Input;
}

interface FollowRun {
  readonly view: TailView;
  readonly full: string;
  readonly options: FollowOptions;
  readonly state: FollowState;
  readonly signal: AbortSignal;
  readonly deadline: number;
}

export const tailTool: ToolSpec<Input> = {
  name: "tail",
  description:
    "Output the last part of files or stdin with Linux `tail` semantics (`-n`, `-n +N`, `-c`, `-q`, `-v`). " +
    "Bounded follow mode (`-f`) requires one file and a timeout.",
  schema: Schema,
  pipeable: "filter",
  mutates: false,
  async run(ctx: RunContext, input: Input, io: IO): Promise<ToolResult> {
    assertCountOptions(input);
    const view: TailView = { count: input.bytes ?? input.lines ?? 10, input };
    const paths: string[] = input.paths ?? [];
    const targets: Target[] = await resolveTargets(
      ctx,
      paths,
      input.follow === true,
    );
    if (targets.length > 0) {
      await ctx.permission.assert(targets.map(({ target }: Target) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
    }

    if (input.follow === true) {
      if (targets.length !== 1) throw new FsError("follow requires exactly one file.", "invalid");
      const target: Target | undefined = targets[0];
      assert(target !== undefined);
      return textResult(Buffer.concat(await followOutput(ctx, target, view)).toString("utf8"), { paths });
    }
    const output: Buffer[] = await readOutput(targets, view, io);
    return textResult(Buffer.concat(output).toString("utf8"), { paths });
  },
};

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
 * @param ctx - Run context.
 * @param target - Resolved follow target.
 * @param view - Output settings.
 * @returns Rendered headers and appended data.
 */
async function followOutput(ctx: RunContext, target: Target, view: TailView): Promise<Buffer[]> {
  const output: Buffer[] = [];
  const options: FollowOptions = followOptions(view.input);
  if (view.input.quiet !== true && view.input.verbose === true) output.push(header(target.requested));
  output.push(await follow({
    view,
    full: target.full,
    options,
    state: {
      output: [],
      offset: 0,
      appended: 0,
    },
    signal: ctx.signal,
    deadline: Date.now() + options.timeoutMs,
  }));
  return output;
}

/**
 * @param targets - Resolved targets.
 * @param view - Output settings.
 * @param io - IO streams.
 * @returns Rendered output chunks.
 */
async function readOutput(targets: Target[], view: TailView, io: IO): Promise<Buffer[]> {
  if (targets.length === 0) {
    return [tailBuffer(await collect(inputStream([], io.stdin)), view)];
  }
  const output: Buffer[] = [];
  for (const target of targets) {
    if (needsHeader(targets.length, view.input)) output.push(header(target.requested));
    output.push(tailBuffer(await collect(readFiles([target.full])), view));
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
 * @param run - Follow target, options, state and cancellation.
 * @returns Collected appended data.
 */
async function follow(run: FollowRun): Promise<Buffer> {
  if (run.signal.aborted) return Buffer.alloc(0);
  await readInitial(run);
  while (shouldContinue(run)) await pollOnce(run);
  return Buffer.concat(run.state.output);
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
 * @param run - Follow target, options, state and cancellation.
 * @returns Resolves once the initial window is collected.
 */
async function readInitial(run: FollowRun): Promise<void> {
  try {
    const initial: Buffer = await fs.readFile(run.full);
    run.state.output.push(tailBuffer(initial, run.view));
    run.state.offset = initial.length;
  } catch {
    // Follow starts when the file appears.
  }
}

/**
 * @param run - Follow target, options, state and cancellation.
 * @returns True while the bounded window is open.
 */
function shouldContinue(run: FollowRun): boolean {
  return Date.now() < run.deadline && !run.signal.aborted && run.state.appended < run.options.maxBytes;
}

/**
 * @param run - Follow target, options, state and cancellation.
 * @returns Resolves after one poll cycle.
 */
async function pollOnce(run: FollowRun): Promise<void> {
  let stats: Awaited<ReturnType<typeof fs.stat>>;
  try {
    stats = await fs.stat(run.full);
  } catch {
    run.state.offset = 0;
    await delay(run.options.intervalMs, run.signal);
    return;
  }
  if (stats.size < run.state.offset) run.state.offset = 0;
  if (stats.size > run.state.offset) await appendNew(run, stats.size);
  await delay(run.options.intervalMs, run.signal);
}

/**
 * @param run - Follow target, options, state and cancellation.
 * @param size - Current file size.
 * @returns Resolves once the new bytes are collected.
 */
async function appendNew(run: FollowRun, size: number): Promise<void> {
  const length: number = Math.min(size - run.state.offset, run.options.maxBytes - run.state.appended);
  const data: Buffer = await readRange(run.full, run.state.offset, length);
  if (data.length > 0) {
    run.state.output.push(data);
    run.state.offset += data.length;
    run.state.appended += data.length;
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
 * Selects the requested trailing lines or bytes.
 *
 * @param data - Input bytes.
 * @param view - Output settings.
 * @returns Selected bytes.
 */
function tailBuffer(data: Buffer, view: TailView): Buffer {
  const { count, input } = view;
  if (input.bytes !== undefined) return data.subarray(Math.max(0, data.length - count));
  const text: string = data.toString("utf8");
  const trailing: boolean = text.endsWith("\n");
  const parts: string[] = text.split("\n");
  if (trailing) parts.pop();
  if (input.fromStart === true) return Buffer.from(parts.slice(count - 1).join("\n") + (trailing ? "\n" : ""), "utf8");
  return Buffer.from(parts.slice(Math.max(0, parts.length - count)).join("\n") + (trailing ? "\n" : ""), "utf8");
}
