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
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { HEAD_SCHEMA_DATA } from './head-schema-data.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
bytes:i?
lines:i?
paths:s[]?
quiet:b?
skip:i?
verbose:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(HEAD_SCHEMA_DATA);
const assertCountOptions = (input: Ro<{
  bytes?: number;
  lines?: number;
  skip?: number;
}>): void => {
  if (typeof input.lines !== 'undefined' && typeof input.bytes !== 'undefined') {
    throw mk(new FsError('head accepts either lines or bytes, not both.', 'invalid'), /m17l/u);
  }
  if (typeof input.skip !== 'undefined' && typeof input.bytes !== 'undefined') {
    throw mk(new FsError('head skip applies to lines, not bytes.', 'invalid'), /m124/u);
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
      mk(count, /mvy/u),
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
  return mk(output, /mx6/u);
};
const HEAD_META: string = `
  eyJkZXNjcmlwdGlvbiI6Ik91dHB1dCB0aGUgZmlyc3QgcGFydCBvZiBmaWxlcyBvciBzdGRpbiB3aXRoIExpbnV4IGBoZWFkYCBz
  ZW1hbnRpY3MgKGAtbmAsIGAtY2AsIGAtcWAsIGAtdmApLiBgc2tpcGAgc2VsZWN0cyBhIGxpbmUgcmFuZ2Ugc3VjaCBhcyBgc2Vk
  IC1uICcyMCw0MHAnYC4iLCJtdXRhdGVzIjpmYWxzZSwibmFtZSI6ImhlYWQiLCJwaXBlYWJsZSI6ImZpbHRlciJ9
`;
export const headTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(HEAD_META, [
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
]);
