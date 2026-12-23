import {
  boolField,
  closedObject,
  defineTool,
  intField,
  pathsField,
} from '../core/text-tool.js';
import {
  collect,
  inputStream,
  lines,
  readFiles,
} from '../core/stream.js';
import { type InputTarget, resolveReadTargets } from '../core/targets.js';
import {
  ONE,
  TEN,
  ZERO,
} from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { textResult } from '../core/types.js';

const inputSchema = closedObject({
  bytes: intField('Number of bytes (`-c`).', ONE),
  lines: intField('Number of lines. Default: 10 (`-n`).', ONE),
  paths: pathsField('Files to read. Omit to read stdin.'),
  quiet: boolField('Never print file headers (`-q`).'),
  skip: intField("Skip this many leading lines before output (`sed -n 'a,bp'` ranges).", ZERO),
  verbose: boolField('Always print file headers (`-v`).'),
});

/**
 * Rejects the mutually exclusive head options.
 * @param input - Tool input.
 * @returns Nothing; throws on an invalid option pair.
 */
const assertCountOptions = (
  input: DeepReadonly<{
    bytes?: number;
    lines?: number;
    skip?: number;
  }>,
): void => {
  if (typeof input.lines !== 'undefined' && typeof input.bytes !== 'undefined') {
    throw new FsError('head accepts either lines or bytes, not both.', 'invalid');
  }
  if (typeof input.skip !== 'undefined' && typeof input.bytes !== 'undefined') {
    throw new FsError('head skip applies to lines, not bytes.', 'invalid');
  }
};

/**
 * Decides whether a file header is printed.
 * @param count - Number of targets.
 * @param input - Tool input.
 * @returns True when a header is printed.
 */
const needsHeader = (count: number, input: DeepReadonly<{ quiet?: boolean; verbose?: boolean }>): boolean => {
  if (input.quiet ?? false) {
    return false;
  }
  return count > ONE || (input.verbose ?? false);
};

/**
 * Collects a leading range of lines.
 * @param stream - Input stream.
 * @param count - Maximum number of lines.
 * @param skip - Lines to skip first.
 * @returns The selected lines with their terminators.
 */
const takeLines = async (stream: DeepReadonly<AsyncIterable<Buffer>>, count: number, skip: number): Promise<Buffer> => {
  const output: string[] = [];
  let seen: number = 0;
  let taken: number = 0;
  const lineStream: AsyncIterable<{ newline: boolean; text: string }> = lines(stream);
  for await (const line of lineStream) {
    const lineNumber: number = seen;
    seen += ONE;
    if (lineNumber < skip) {
      continue;
    }
    output.push(line.text + (line.newline ? '\n' : ''));
    taken += ONE;
    if (taken >= count) {
      break;
    }
  }
  return Buffer.from(output.join(''), 'utf8');
};

/**
 * Selects a leading byte count or a line range from one stream.
 * @param stream - Input stream.
 * @param bytes - Byte count when set.
 * @param count - Line count.
 * @param skip - Lines to skip.
 * @returns Selected bytes.
 */
const selectBytes = async (
  stream: DeepReadonly<AsyncIterable<Buffer>>,
  bytes: number | undefined,
  count: number,
  skip: number,
): Promise<Buffer> => {
  if (typeof bytes === 'undefined') {
    return await takeLines(
      stream,
      count,
      skip,
    );
  }
  return await collect(stream, bytes);
};

/**
 * Reads the truncated content of one target.
 *
 * @param target - Resolved target.
 * @param input - Tool input.
 * @param count - Byte or line count.
 * @param skip - Lines to skip.
 * @returns Selected bytes.
 */
const readOne = async (
  target: DeepReadonly<InputTarget>,
  input: DeepReadonly<{ bytes?: number }>,
  count: number,
  skip: number,
): Promise<Buffer> => await selectBytes(
  readFiles([target.full]),
  input.bytes,
  count,
  skip,
);

/**
 * Reads every target, with optional `==> name <==` headers.
 *
 * @param targets - Resolved targets.
 * @param input - Tool input.
 * @param count - Byte or line count.
 * @param skip - Lines to skip.
 * @returns Blocks in input order.
 */
const readTargets = async (
  targets: DeepReadonly<InputTarget[]>,
  input: DeepReadonly<{
    bytes?: number;
    quiet?: boolean;
    verbose?: boolean;
  }>,
  count: number,
  skip: number,
): Promise<Buffer[]> => {
  const output: Buffer[] = [];
  await eachSequential(targets, async (target): Promise<void> => {
    if (needsHeader(targets.length, input)) {
      output.push(Buffer.from(`==> ${target.requested} <==\n`));
    }
    output.push(await readOne(
      target,
      input,
      count,
      skip,
    ));
  });
  return output;
};
export const headTool = defineTool(
  'filter',
  'head',
  'Output the first part of files or stdin with Linux `head` semantics (`-n`, `-c`, `-q`, `-v`). '
  + "`skip` selects a line range such as `sed -n '20,40p'`.",
  inputSchema,
  async (ctx, input, io) => {
    assertCountOptions(input);
    const count: number = input.bytes ?? input.lines ?? TEN;
    const skip: number = input.skip ?? ZERO;
    const paths: readonly string[] = input.paths ?? [];
    const targets: InputTarget[] = await resolveReadTargets(ctx, paths);
    const output: Buffer[]
      = targets.length === ZERO
        ? [await selectBytes(
          inputStream([], io.stdin),
          input.bytes,
          count,
          skip,
        )]
        : await readTargets(
          targets,
          input,
          count,
          skip,
        );
    return textResult(Buffer.concat(output).toString('utf8'), { paths });
  },
);
