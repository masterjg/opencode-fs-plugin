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
import {
  QUIET_HEADERS_FIELD,
  READ_PATHS_FIELD,
  VERBOSE_HEADERS_FIELD,
} from '../core/schema-fields.js';
import {
  schemaInteger,
  schemaObject,
  schemaOptional,
} from '../core/schema-builder.js';
import {
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { eachSequential } from '../core/sequential.js';
import { filterTool } from '../core/tool-spec.js';
import { FsError } from '../core/errors.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    bytes: schemaOptional(schemaInteger({ description: 'Number of bytes (`-c`).', minimum: ONE })),
    lines: schemaOptional(
      schemaInteger({ description: 'Number of lines. Default: 10 (`-n`).', minimum: ONE }),
    ),
    paths: READ_PATHS_FIELD,
    quiet: QUIET_HEADERS_FIELD,
    skip: schemaOptional(
      schemaInteger(
        {
          description: 'Skip this many leading lines before output (`sed -n \'a,bp\'` ranges).',
          minimum: ZERO,
        },
      ),
    ),
    verbose: VERBOSE_HEADERS_FIELD,
  },
  { additionalProperties: false },
);
const assertCountOptions = (input: Ro<{
  bytes?: number;
  lines?: number;
  skip?: number;
}>): void => {
  if (typeof input.lines !== 'undefined' && typeof input.bytes !== 'undefined') {
    throw new FsError('head accepts either lines or bytes, not both.', 'invalid');
  }
  if (typeof input.skip !== 'undefined' && typeof input.bytes !== 'undefined') {
    throw new FsError('head skip applies to lines, not bytes.', 'invalid');
  }
};
const needsHeader = (count: number, input: Ro<{ quiet?: boolean; verbose?: boolean }>): boolean => {
  if (input.quiet ?? false) {
    return false;
  }
  return count > ONE || (input.verbose ?? false);
};
const takeLines = async (stream: Ro<AsyncIterable<Buffer>>, count: number, skip: number): Promise<Buffer> => {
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
const selectBytes = async (
  stream: Ro<AsyncIterable<Buffer>>,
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
const readOne = async (
  target: Ro<InputTarget>,
  input: Ro<{ bytes?: number }>,
  count: number,
  skip: number,
): Promise<Buffer> => await selectBytes(
  readFiles([target.full]),
  input.bytes,
  count,
  skip,
);
const readTargets = async (
  targets: Ro<InputTarget[]>,
  input: Ro<{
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
      const header: string = `==> ${target.requested} <==\n`;
      output.push(Buffer.from(header));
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
export const headTool: ToolSpec<InputSchemaInput> = filterTool<InputSchemaInput>(
  'head',
  'Output the first part of files or stdin with Linux `head` semantics (`-n`, `-c`, `-q`, `-v`). '
  + '`skip` selects a line range such as `sed -n \'20,40p\'`.',
  [
    inputSchema,
    async (ctx, input, io): ToolPromise => {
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
  ],
);
