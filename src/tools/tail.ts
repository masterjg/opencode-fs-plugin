import type { FileHandle, FileReadResult } from "node:fs/promises";
import { timeoutMsField } from "../core/schema-fields.js";
import { Type, type Static } from "@sinclair/typebox";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { fs } from "../core/runtime.js";
import { collect, inputStream, readFiles } from "../core/stream.js";
import { closedObject } from "../core/text-tool.js";
import { textResult, type ToolSpec } from "../core/types.js";
import { FsError } from "../core/errors.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema = closedObject({ paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to read. Omit to read stdin." })), lines: Type.Optional(Type.Integer({ minimum: 1, description: "Number of lines. Default: 10 (`-n`)." })), bytes: Type.Optional(Type.Integer({ minimum: 1, description: "Number of bytes from the end (`-c`)." })), fromStart: Type.Optional(Type.Boolean({ description: "Treat lines as a 1-based starting line (`-n +N`)." })), quiet: Type.Optional(Type.Boolean({ description: "Never print file headers (`-q`)." })), verbose: Type.Optional(Type.Boolean({ description: "Always print file headers (`-v`)." })), follow: Type.Optional(Type.Boolean({ description: "Follow appended data for a bounded interval (`-f`)." })), timeoutMs: timeoutMsField("Follow duration. Default: 10000."), intervalMs: Type.Optional(Type.Integer({ minimum: 50, maximum: 10_000, description: "Follow poll interval. Default: 250." })), maxBytes: Type.Optional(Type.Integer({ minimum: 1, description: "Maximum appended bytes to return. Default: 1048576." })) });

/**
 * Outputs the trailing part of files or stdin.
 *
 * @param ctx - Run context.
 * @param input - Tool input.
 * @param io - IO streams.
 * @returns Selected text.
 */
const run = async (ctx: RunContext, input: Input, io: IO): Promise<ToolResult> => {
  assertCountOptions(input);
  const view: TailView = { count: input.bytes ?? input.lines ?? 10, input };
  const paths: string[] = input.paths ?? [];
  const targets: Target[] = await Promise.all(paths.map(async (requested: string): Promise<Target> => await resolveTarget(ctx, requested, input.follow === true)));
  if (targets.length > 0) await ctx.permission.assert(targets.map(({ target }: Target): { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
  if (input.follow === true) {
    if (targets.length !== 1) throw new FsError("follow requires exactly one file.", "invalid");
    const target: Target | undefined = targets[0];
    assert(target !== undefined);
    return textResult(Buffer.concat(await followOutput(ctx, target, view)).toString("utf8"), { paths });
  }
  return textResult(Buffer.concat(await readOutput(targets, view, io)).toString("utf8"), { paths });
};

interface FollowOptions { readonly timeoutMs: number; readonly intervalMs: number; readonly maxBytes: number; }

interface Target { requested: string; full: string; target: ResolvedTarget; }

interface FollowState { output: Buffer[]; offset: number; appended: number; }

interface TailView { readonly count: number; readonly input: Input; }

interface FollowRun { readonly view: TailView; readonly full: string; readonly options: FollowOptions; readonly state: FollowState; readonly signal: AbortSignal; readonly deadline: number; }

/**
 * Rejects mutually exclusive count options.
 *
 * @param input - Tool input.
 */
function assertCountOptions(input: Input): void {
  if (input.lines !== undefined && input.bytes !== undefined) throw new FsError("tail accepts either lines or bytes, not both.", "invalid");
}

/**
 * Resolves one target, allowing creation only in follow mode.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param follow - Whether a missing path may be created.
 * @returns Resolved target.
 */
const resolveTarget = async (ctx: RunContext, requested: string, follow: boolean): Promise<Target> => {
  const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested).catch(async (error: unknown): Promise<ResolvedTarget> => {
    if (follow && error instanceof FsError && error.code === "not-found") return await ctx.sandbox.resolveForCreate(requested);
    throw error;
  });
  return { requested, full: target.full, target };
};

/**
 * Renders the follow-mode headers and appended data.
 *
 * @param ctx - Run context.
 * @param target - Resolved follow target.
 * @param view - Output settings.
 * @returns Rendered headers and appended data.
 */
async function followOutput(ctx: RunContext, target: Target, view: TailView): Promise<Buffer[]> {
  const output: Buffer[] = [];
  const options: FollowOptions = followOptions(view.input);
  if (view.input.quiet !== true && view.input.verbose === true) output.push(header(target.requested));
  output.push(await follow({ view, full: target.full, options, state: { output: [], offset: 0, appended: 0 }, signal: ctx.signal, deadline: Date.now() + options.timeoutMs }));
  return output;
}

/**
 * Renders stdin or one block per target.
 *
 * @param targets - Resolved targets.
 * @param view - Output settings.
 * @param io - IO streams.
 * @returns Rendered output chunks.
 */
async function readOutput(targets: Target[], view: TailView, io: IO): Promise<Buffer[]> {
  const output: Buffer[] = [];
  if (targets.length === 0) output.push(tailBuffer(await collect(inputStream([], io.stdin)), view));
  for (const target of targets) {
    if (needsHeader(targets.length, view.input)) output.push(header(target.requested));
    output.push(tailBuffer(await collect(readFiles([target.full])), view));
  }
  return output;
}

/**
 * Builds a file header line.
 *
 * @param requested - Requested path.
 * @returns Header bytes.
 */
function header(requested: string): Buffer {
  return Buffer.from(`==> ${requested} <==\n`);
}

/**
 * Decides whether a file header is printed.
 *
 * @param count - Number of targets.
 * @param input - Tool input.
 * @returns True when a header is printed.
 */
function needsHeader(count: number, input: Input): boolean {
  return input.quiet !== true && (count > 1 || input.verbose === true);
}

/**
 * Follows a file until the deadline or abort.
 *
 * @param run - Follow target, options, state and cancellation.
 * @returns Collected appended data.
 */
async function follow(run: FollowRun): Promise<Buffer> {
  if (run.signal.aborted) return Buffer.alloc(0);
  const initial: Buffer | undefined = await fs.readFile(run.full).catch((): undefined => undefined);
  if (initial !== undefined) { run.state.output.push(tailBuffer(initial, run.view)); run.state.offset = initial.length; }
  while (shouldContinue(run)) await pollOnce(run);
  return Buffer.concat(run.state.output);
}

/**
 * Clamps the follow options to their bounds.
 *
 * @param input - Tool input.
 * @returns Effective follow options.
 */
function followOptions(input: Input): FollowOptions {
  return { timeoutMs: Math.min(600_000, Math.max(100, input.timeoutMs ?? 10_000)), intervalMs: Math.min(10_000, Math.max(50, input.intervalMs ?? 250)), maxBytes: input.maxBytes ?? 1024 * 1024 };
}

/**
 * Decides whether the bounded window is still open.
 *
 * @param run - Follow target, options, state and cancellation.
 * @returns True while the bounded window is open.
 */
function shouldContinue(run: FollowRun): boolean {
  return Date.now() < run.deadline && !run.signal.aborted && run.state.appended < run.options.maxBytes;
}

/**
 * Runs one follow poll cycle.
 *
 * @param run - Follow target, options, state and cancellation.
 * @returns Resolves after one poll cycle.
 */
async function pollOnce(run: FollowRun): Promise<void> {
  const stats: Awaited<ReturnType<typeof fs.stat>> | undefined = await fs.stat(run.full).catch((): undefined => undefined);
  if (stats === undefined) run.state.offset = 0;
  else {
    if (stats.size < run.state.offset) run.state.offset = 0;
    if (stats.size > run.state.offset) await appendNew(run, stats.size);
  }
  await delay(run.options.intervalMs, run.signal);
}

/**
 * Collects newly appended bytes up to the global bound.
 *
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
 * Reads a byte range from a file.
 *
 * @param full - File path.
 * @param start - Start offset.
 * @param length - Number of bytes.
 * @returns Read bytes.
 */
async function readRange(full: string, start: number, length: number): Promise<Buffer> {
  const handle: FileHandle = await fs.open(full, "r");
  try {
    const buffer: Buffer<ArrayBuffer> = Buffer.alloc(Math.max(0, length));
    const { bytesRead }: FileReadResult<Buffer<ArrayBuffer>> = await handle.read(buffer, 0, buffer.length, start);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

/**
 * Waits for a timer or an abort.
 *
 * @param ms - Delay in milliseconds.
 * @param signal - Cancellation signal.
 * @returns Resolves when the delay ends or the signal aborts.
 */
async function delay(ms: number, signal: AbortSignal): Promise<void> {
  await sleep(ms, undefined, { signal }).catch((): undefined => undefined);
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
  const slice: string[] = input.fromStart === true ? parts.slice(count - 1) : parts.slice(Math.max(0, parts.length - count));
  return Buffer.from(slice.join("\n") + (trailing ? "\n" : ""), "utf8");
}

type Input = Static<typeof Schema>;

export const tailTool = { name: "tail", description: "Output the last part of files or stdin with Linux `tail` semantics (`-n`, `-n +N`, `-c`, `-q`, `-v`). Bounded follow mode (`-f`) requires one file and a timeout.", schema: Schema, pipeable: "filter", mutates: false, run } satisfies ToolSpec<Input>;
