import {
  closedObject,
  flagField,
  intField,
  mutationTool,
  stringField,
} from './cp.js';
import { type DdRun, runDd } from './dd-run.js';
import {
  type IO,
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import {
  NUMBER_16777216,
  ONE,
  ZERO,
} from '../core/numbers.js';
import type {
  Static,
  TBoolean,
  TInteger,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { outputStdout } from './dd-ops.js';

type Input = Static<typeof inputSchema>;

const inputSchema: TObject<{
  blockSize: TOptional<TInteger>;
  count: TOptional<TInteger>;
  input: TOptional<TString>;
  output: TOptional<TString>;
  seek: TOptional<TInteger>;
  skip: TOptional<TInteger>;
  status: TOptional<TBoolean>;
}> = closedObject({
  blockSize: intField(
    'Block size in bytes (`bs=`). Default: 512.',
    ONE,
    NUMBER_16777216,
  ),
  count: intField('Copy at most this many blocks (`count=`).', ONE),
  input: stringField('Input file. Omit to read stdin (`if=`).'),
  output: stringField('Output file. Omit to write stdout (`of=`).'),
  seek: intField('Seek this many output blocks (`seek=`).', ZERO),
  skip: intField('Skip this many input blocks (`skip=`).', ZERO),
  status: flagField('Print a transfer summary (`status=progress`).'),
});

/**
 * Builds the dd tool result.
 *
 * @param input - Validated dd input.
 * @param run - Completed copy state.
 * @returns The tool result.
 */
const ddResult = (input: DeepReadonly<Input>, run: DeepReadonly<DdRun>): ToolResult => {
  const records: number = Math.ceil(run.copied / run.block);
  const metadata: {
    blockSize: number;
    bytes: number;
    records: number;
  } = {
    blockSize: run.block,
    bytes: run.copied,
    records,
  };
  if (input.status ?? false) {
    return textResult(
      `${String(records)}+0 records in\n${String(records)}+0 records out\n${String(run.copied)} bytes copied\n`,
      metadata,
    );
  }
  return {
    exitCode: ZERO,
    metadata,
    stdout: outputStdout(run.outputPath, run.chunks),
  };
};
export const ddTool: ToolSpec<Input> = mutationTool(
  'dd',
  'Copy bytes with block size, count, skip and seek (`bs=`, `count=`, `skip=`, `seek=`, `status=`).',
  inputSchema,
  async (
    ctx: DeepReadonly<RunContext>,
    input: DeepReadonly<Input>,
    io: DeepReadonly<IO>,
  ): Promise<ToolResult> => ddResult(
    input,
    await runDd(
      ctx,
      input,
      io,
    ),
  ),
);
