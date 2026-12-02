import { collect, inputStream, lines, readFiles } from "../core/stream.js";
import { FsError } from "../core/errors.js";
import { boolField, closedObject, defineTool, intField, pathsField } from "../core/text-tool.js";
import { textResult } from "../core/types.js";
import { resolveReadTargets, type InputTarget } from "../core/targets.js";

const Schema = closedObject({
  lines: intField("Number of lines. Default: 10 (`-n`).", 1), skip: intField("Skip this many leading lines before output (`sed -n 'a,bp'` ranges).", 0), bytes: intField("Number of bytes (`-c`).", 1), quiet: boolField("Never print file headers (`-q`)."), verbose: boolField("Always print file headers (`-v`)."), paths: pathsField("Files to read. Omit to read stdin."),
});
export const headTool = defineTool("filter", "head", "Output the first part of files or stdin with Linux `head` semantics (`-n`, `-c`, `-q`, `-v`). `skip` selects a line range such as `sed -n '20,40p'`.", Schema, async (ctx, input, io) => {
  assertCountOptions(input);
  const count: number = input.bytes ?? input.lines ?? 10;
  const skip: number = input.skip ?? 0;
  const paths: string[] = input.paths ?? [];
  const targets: InputTarget[] = await resolveReadTargets(ctx, paths);
  const output: Buffer[] = targets.length === 0
    ? [
      await selectBytes(inputStream([], io.stdin), input.bytes, count, skip),
    ]
    : await readTargets(targets, input, count, skip);
  return textResult(Buffer.concat(output).toString("utf8"), { paths });
});

/**
 * Rejects the mutually exclusive head options.
 *
 * @param input - Tool input.
 * @returns Nothing; throws on an invalid option pair.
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
 * Reads every target, with optional `==> name <==` headers.
 *
 * @param targets - Resolved targets.
 * @param input - Tool input.
 * @param count - Byte or line count.
 * @param skip - Lines to skip.
 * @returns Blocks in input order.
 */
async function readTargets(
  targets: InputTarget[],
  input: { bytes?: number; quiet?: boolean; verbose?: boolean },
  count: number,
  skip: number,
): Promise<Buffer[]> {
  const output: Buffer[] = [];
  for (const target of targets) {
    if (needsHeader(targets.length, input)) output.push(Buffer.from(`==> ${target.requested} <==\n`));
    output.push(await readOne(target, input, count, skip));
  }
  return output;
}

/**
 * Decides whether a file header is printed.
 *
 * @param count - Number of targets.
 * @param input - Tool input.
 * @returns True when a header is printed.
 */
function needsHeader(count: number, input: { quiet?: boolean; verbose?: boolean }): boolean {
  if (input.quiet === true) return false;
  return count > 1 || input.verbose === true;
}

/**
 * Reads the truncated content of one target.
 *
 * @param target - Resolved target.
 * @param input - Tool input.
 * @param count - Byte or line count.
 * @param skip - Lines to skip.
 * @returns Selected bytes.
 */
async function readOne(target: InputTarget, input: { bytes?: number }, count: number, skip: number): Promise<Buffer> {
  return selectBytes(readFiles([target.full]), input.bytes, count, skip);
}

/**
 * Selects a leading byte count or a line range from one stream.
 *
 * @param stream - Input stream.
 * @param bytes - Byte count when set.
 * @param count - Line count.
 * @param skip - Lines to skip.
 * @returns Selected bytes.
 */
async function selectBytes(
  stream: AsyncIterable<Buffer>,
  bytes: number | undefined,
  count: number,
  skip: number,
): Promise<Buffer> {
  return bytes === undefined ? takeLines(stream, count, skip) : collect(stream, bytes);
}

/**
 * Collects a leading range of lines.
 *
 * @param stream - Input stream.
 * @param count - Maximum number of lines.
 * @param skip - Lines to skip first.
 * @returns The selected lines with their terminators.
 */
async function takeLines(stream: AsyncIterable<Buffer>, count: number, skip: number): Promise<Buffer> {
  const output: string[] = [];
  let seen: number = 0;
  let taken: number = 0;
  const lineStream: AsyncIterable<{ text: string; newline: boolean }> = lines(stream);
  for await (const line of lineStream) {
    if (seen++ < skip) continue;
    output.push(line.text + (line.newline ? "\n" : ""));
    taken++;
    if (taken >= count) break;
  }
  return Buffer.from(output.join(""), "utf8");
}
