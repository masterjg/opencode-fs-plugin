import {
  type Ctx,
  type IO,
  textResult,
  type ToolPromise,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { type DdRun, runDd } from './dd-run.js';
import {
  ONE,
  SIXTEEN_MEGABYTES,
  ZERO,
} from '../core/numbers.js';
import {
  schemaBoolean,
  schemaInteger,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { mutatingTool } from '../core/tool-spec.js';
import { outputStdout } from './dd-ops.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    blockSize: schemaOptional(
      schemaInteger(
        {
          description: 'Block size in bytes (`bs=`). Default: 512.',
          maximum: SIXTEEN_MEGABYTES,
          minimum: ONE,
        },
      ),
    ),
    count: schemaOptional(
      schemaInteger({ description: 'Copy at most this many blocks (`count=`).', minimum: ONE }),
    ),
    input: schemaOptional(schemaString({ description: 'Input file. Omit to read stdin (`if=`).' })),
    output: schemaOptional(schemaString({ description: 'Output file. Omit to write stdout (`of=`).' })),
    seek: schemaOptional(
      schemaInteger({ description: 'Seek this many output blocks (`seek=`).', minimum: ZERO }),
    ),
    skip: schemaOptional(
      schemaInteger({ description: 'Skip this many input blocks (`skip=`).', minimum: ZERO }),
    ),
    status: schemaOptional(schemaBoolean({ description: 'Print a transfer summary (`status=progress`).' })),
  },
  { additionalProperties: false },
);
const ddResult = (input: Ro<Input>, run: Ro<DdRun>): ToolResult => {
  const records: number = Math.ceil(run.copied / run.block);
  const metadata: {
    blockSize: number;
    bytes: number;
    records: number;
  } = { ...{ blockSize: run.block, bytes: run.copied }, ...{ records } };
  if (input.status ?? false) {
    return textResult(
      `${String(records)}+0 records in\n${String(records)}+0 records out\n${String(run.copied)} bytes copied\n`,
      metadata,
    );
  }
  return { ...{ exitCode: ZERO, metadata }, ...{ stdout: outputStdout(run.outputPath, run.chunks) } };
};
export const ddTool: ToolSpec<Input> = mutatingTool<Input>(
  'dd',
  'Copy bytes with block size, count, skip and seek (`bs=`, `count=`, `skip=`, `seek=`, `status=`).',
  [
    inputSchema,
    async (ctx: Ctx, input: Ro<Input>, io: Ro<IO>): ToolPromise => ddResult(
      input,
      await runDd(
        ctx,
        input,
        io,
      ),
    ),
  ],
);
