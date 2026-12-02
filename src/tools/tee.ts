import { type Static } from "@sinclair/typebox";
import assert from "node:assert/strict";

import { pathsFrom } from "../core/aliases.js";
import { FsError } from "../core/errors.js";
import { mapLimit } from "../core/parallel.js";
import { outputBoundary, resolveOutputTarget, writeOutput } from "../core/safe-output.js";
import { collect } from "../core/stream.js";
import { boolField, closedObject, defineTool, pathsField, textField } from "../core/text-tool.js";
import type { IO, RunContext } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

interface OutputTarget {
  readonly requested: string;
  readonly target: ResolvedTarget;
}

interface TeeResult {
  stdout: Buffer;
  exitCode: 0;
  metadata: { files: string[]; append: boolean };
}

const Schema = closedObject({
  append: boolField("Append instead of overwriting (`-a`)."), content: textField("Text to write when no stdin is available."), path: textField("Alias for a single element of `paths`.", 1), paths: pathsField("Files to write. Empty means pass through only."),
});

export const teeTool = defineTool("filter", "tee", "Copy stdin to one or more files and stdout with Linux `tee` semantics (`-a`). Use `content` when calling it outside a pipe.", Schema, async (ctx, input, io): Promise<TeeResult> => {
  const paths: string[] = pathsFrom(input) ?? [];
  if (paths.length === 0 && input.content === undefined && io.stdin === undefined) {
    throw new FsError("tee needs files, content, or stdin.", "invalid");
  }
  const data: Buffer = await teeData(input, io);
  const targets: OutputTarget[] = await resolveTargets(ctx, paths);
  await writeTargets(ctx, targets, data, { append: input.append === true });
  return {
    stdout: data,
    exitCode: 0,
    metadata: { files: paths, append: input.append === true },
  };
}, true);

/**
 * Selects the content buffer from the explicit text or stdin.
 *
 * @param input - Tool input.
 * @param io - IO streams.
 * @returns The bytes to write.
 */
async function teeData(input: Static<typeof Schema>, io: IO): Promise<Buffer> {
  if (input.content !== undefined) return Buffer.from(input.content, "utf8");
  const stdin: AsyncIterable<Buffer> | undefined = io.stdin;
  assert(stdin !== undefined);
  return await collect(stdin);
}

/**
 * Resolves output targets and asserts write access.
 *
 * @param ctx - Run context.
 * @param paths - Requested output paths.
 * @returns Resolved output targets.
 */
async function resolveTargets(ctx: RunContext, paths: readonly string[]): Promise<OutputTarget[]> {
  /**
   * Resolves one requested output path.
   *
   * @param requested - Requested output path.
   * @returns The resolved output target.
   */
  const resolveOne = async (requested: string): Promise<OutputTarget> => ({ requested, target: await resolveOutputTarget(ctx.sandbox, requested) });
  const targets: OutputTarget[] = await mapLimit(paths, ctx.concurrency, resolveOne, ctx.signal);
  await ctx.permission.assert(
    targets.map(({ target }: OutputTarget): { target: ResolvedTarget; boundary: string } => ({ target, boundary: outputBoundary(target.full) })),
  );
  return targets;
}

/**
 * Writes the buffer to every resolved target.
 *
 * @param ctx - Run context.
 * @param targets - Resolved output targets.
 * @param data - Bytes to write.
 * @param options - Write options.
 * @returns Nothing when every write succeeds.
 */
async function writeTargets(ctx: RunContext, targets: OutputTarget[], data: Buffer, options: { append: boolean }): Promise<void> {
  for (const target of targets) {
    await writeOutput(target.target.full, data, options.append, 0o666, ctx.signal);
  }
}
