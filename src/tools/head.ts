import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import { collect, inputStream, lines, readFiles } from "../core/stream.js";
import { FsError } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; lines: TOptional<TInteger>; skip: TOptional<TInteger>; bytes: TOptional<TInteger>; quiet: TOptional<TBoolean>; verbose: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to read. Omit to read stdin." })),
    lines: Type.Optional(Type.Integer({ minimum: 1, description: "Number of lines. Default: 10 (`-n`)." })),
    skip: Type.Optional(
      Type.Integer({ minimum: 0, description: "Skip this many leading lines before output (`sed -n 'a,bp'` ranges)." }),
    ),
    bytes: Type.Optional(Type.Integer({ minimum: 1, description: "Number of bytes (`-c`)." })),
    quiet: Type.Optional(Type.Boolean({ description: "Never print file headers (`-q`)." })),
    verbose: Type.Optional(Type.Boolean({ description: "Always print file headers (`-v`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface Target {
  requested: string;
  full: string;
  target: ResolvedTarget;
}

export const headTool: ToolSpec<Input> = {
  name: "head",
  description:
    "Output the first part of files or stdin with Linux `head` semantics (`-n`, `-c`, `-q`, `-v`). " +
    "`skip` selects a line range such as `sed -n '20,40p'`.",
  schema: Schema,
  pipeable: "filter",
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; verbose?: boolean; lines?: number; bytes?: number; skip?: number; quiet?: boolean; }, io: IO): Promise<ToolResult> {
    assertCountOptions(input);
    const count: number = input.bytes ?? input.lines ?? 10;
    const skip: number = input.skip ?? 0;
    const paths: string[] = input.paths ?? [];
    const targets: Target[] = await resolveTargets(ctx, paths);
    const output: Buffer[] = targets.length === 0
      ? [
        await readStdin(
          input,
          io,
          count,
          skip,
        ),
      ]
      : await readTargets(
        targets,
        input,
        count,
        skip,
      );
    return textResult(Buffer.concat(output).toString("utf8"), { paths });
  },
};

/**
 * Reject the mutually exclusive head options.
 *
 * @param {{ lines?: number; bytes?: number; skip?: number }} input - Tool input.
 * @returns {void}
 */
function assertCountOptions(input: { lines?: number; bytes?: number; skip?: number }): void {
  if (input.lines !== undefined && input.bytes !== undefined) {
    throw new FsError("head accepts either lines or bytes, not both.", "invalid");
  }
  if (input.skip !== undefined && input.bytes !== undefined) {
    throw new FsError("head skip applies to lines, not bytes.", "invalid");
  }
}

/**
 * Resolve the requested paths and assert read access for all of them.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string[]} paths - Requested paths.
 * @returns {Promise<Target[]>} Resolved targets.
 */
async function resolveTargets(ctx: RunContext, paths: string[]): Promise<Target[]> {
  const targets: Target[] = [];
  for (const requested of paths) {
    const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    targets.push({
      requested,
      full: target.full,
      target,
    });
  }
  if (targets.length > 0) {
    await ctx.permission.assert(targets.map(({ target }: Target): { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
  }
  return targets;
}

/**
 * Read the truncated stdin buffer.
 *
 * @param {{ bytes?: number }} input - Tool input.
 * @param {IO} io - IO streams.
 * @param {number} count - Byte or line count.
 * @param {number} skip - Lines to skip.
 * @returns {Promise<Buffer>} Selected bytes.
 */
async function readStdin(
  input: { bytes?: number },
  io: IO,
  count: number,
  skip: number,
): Promise<Buffer> {
  return input.bytes === undefined
    ? await takeLines(
      inputStream([], io.stdin),
      count,
      skip,
    )
    : await collect(inputStream([], io.stdin), input.bytes);
}

/**
 * Read every target, with optional `==> name <==` headers.
 *
 * @param {Target[]} targets - Resolved targets.
 * @param {{ bytes?: number; quiet?: boolean; verbose?: boolean }} input - Tool input.
 * @param {number} count - Byte or line count.
 * @param {number} skip - Lines to skip.
 * @returns {Promise<Buffer[]>} Blocks in input order.
 */
async function readTargets(
  targets: Target[],
  input: { bytes?: number; quiet?: boolean; verbose?: boolean },
  count: number,
  skip: number,
): Promise<Buffer[]> {
  const output: Buffer[] = [];
  for (const target of targets) {
    if (needsHeader(targets.length, input)) output.push(Buffer.from(`==> ${target.requested} <==\n`));
    output.push(await readOne(
      target,
      input,
      count,
      skip,
    ));
  }
  return output;
}

/**
 * Decide whether a file header is printed.
 *
 * @param {number} count - Number of targets.
 * @param {{ quiet?: boolean; verbose?: boolean }} input - Tool input.
 * @returns {boolean} True when a header is printed.
 */
function needsHeader(count: number, input: { quiet?: boolean; verbose?: boolean }): boolean {
  if (input.quiet === true) return false;
  return count > 1 || input.verbose === true;
}

/**
 * Read the truncated content of one target.
 *
 * @param {Target} target - Resolved target.
 * @param {{ bytes?: number }} input - Tool input.
 * @param {number} count - Byte or line count.
 * @param {number} skip - Lines to skip.
 * @returns {Promise<Buffer>} Selected bytes.
 */
async function readOne(
  target: Target,
  input: { bytes?: number },
  count: number,
  skip: number,
): Promise<Buffer> {
  return input.bytes === undefined
    ? await takeLines(
      readFiles([target.full]),
      count,
      skip,
    )
    : await collect(readFiles([target.full]), input.bytes);
}

/**
 * @param {AsyncIterable<Buffer>} stream
 * @param {number} count
 * @param {number} [skip]
 * @returns {Promise<Buffer>}
 */
async function takeLines(stream: AsyncIterable<Buffer>, count: number, skip?: number): Promise<Buffer> {
  const output: string[] = [];
  let seen: number = 0;
  let taken: number = 0;
  const lineStream: AsyncIterable<{ text: string; newline: boolean; }> = lines(stream);
  for await (const line of lineStream) {
    if (skip !== undefined && seen++ < skip) continue;
    output.push(line.text + (line.newline ? "\n" : ""));
    taken++;
    if (taken >= count) break;
  }
  return Buffer.from(output.join(""), "utf8");
}
