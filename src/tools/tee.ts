import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import assert from "node:assert/strict";

import { pathsFrom } from "../core/aliases.js";
import { FsError } from "../core/errors.js";
import { outputBoundary, resolveOutputTarget, writeOutput } from "../core/safe-output.js";
import { collect } from "../core/stream.js";
import type { ToolSpec } from "../core/types.js";
import type { IO, RunContext } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; path: TOptional<TString>; append: TOptional<TBoolean>; content: TOptional<TString>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to write. Empty means pass through only." })),
    path: Type.Optional(Type.String({ minLength: 1, description: "Alias for a single element of `paths`." })),
    append: Type.Optional(Type.Boolean({ description: "Append instead of overwriting (`-a`)." })),
    content: Type.Optional(Type.String({ description: "Text to write when no stdin is available." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface Target {
  requested: string;
  target: ResolvedTarget;
}

export const teeTool: ToolSpec<Input> = {
  name: "tee",
  description:
    "Copy stdin to one or more files and stdout with Linux `tee` semantics (`-a`). " +
    "Use `content` when calling it outside a pipe.",
  schema: Schema,
  pipeable: "filter",
  mutates: true,
  async run(ctx: RunContext, input: { content?: string; paths?: string[]; path?: string; append?: boolean; }, io: IO) : Promise<{ stdout: Buffer; exitCode: 0; metadata: { files: string[]; append: boolean; }; }> {
    const paths: string[] = pathsFrom(input) ?? [];
    if (paths.length === 0 && input.content === undefined && io.stdin === undefined) {
      throw new FsError("tee needs files, content, or stdin.", "invalid");
    }
    const data: Buffer = await teeData(input, io);
    const targets: Target[] = await resolveTargets(ctx, paths);
    await writeTargets(
      ctx,
      targets,
      data,
      input.append === true,
    );
    return {
      stdout: data,
      exitCode: 0,
      metadata: { files: paths, append: input.append === true },
    };
  },
};

/**
 * @param {Input} input
 * @param {IO} io
 * @returns {Promise<Buffer>}
 */
async function teeData(input: Input, io: IO): Promise<Buffer> {
  if (input.content !== undefined) return Buffer.from(input.content, "utf8");
  const stdin: AsyncIterable<Buffer> | undefined = io.stdin;
  assert(stdin !== undefined);
  return await collect(stdin);
}

/**
 * @param {RunContext} ctx
 * @param {string[]} paths
 * @returns {Promise<Target[]>}
 */
async function resolveTargets(ctx: RunContext, paths: string[]): Promise<Target[]> {
  const targets: Target[] = [];
  for (const requested of paths) {
    const target: ResolvedTarget = await resolveOutputTarget(ctx.sandbox, requested);
    targets.push({ requested, target });
  }
  await ctx.permission.assert(
    targets.map(({ target }: Target) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: outputBoundary(target.full) })),
  );
  return targets;
}

/**
 * @param {RunContext} ctx
 * @param {Target[]} targets
 * @param {Buffer} data
 * @param {boolean} append
 * @returns {Promise<void>}
 */
async function writeTargets(
  ctx: RunContext,
  targets: Target[],
  data: Buffer,
  append: boolean,
): Promise<void> {
  for (const target of targets) {
    await writeOutput(
      target.target.full,
      data,
      append,
      0o666,
      ctx.signal,
    );
  }
}
