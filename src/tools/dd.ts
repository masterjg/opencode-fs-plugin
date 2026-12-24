import {
  type Ctx,
  type IO,
  textResult,
  type ToolPromise,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { type DdRun, runDd } from './dd-run.js';
import { decodeSchema } from '../core/json-schema.js';
import { outputStdout } from './dd-ops.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { ZERO } from '../core/numbers.js';
type Input = InputSchemaInput;
type InputSchemaSpec = `
blockSize:i?
count:i?
input:s?
output:s?
seek:i?
skip:i?
status:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"blockSize":{"description":"Block size in \
bytes (\`bs=\`). Default: 512.","maximum":16777216,"minimum":1,"type":"integer"},\
"count":{"description":"Copy at most this many blocks (\`count=\`).","minimum":1,"type":"integer"},\
"input":{"description":"Input file. Omit to read stdin (\`if=\`).","type":"string"},\
"output":{"description":"Output file. Omit to write stdout (\`of=\`).","type":"string"},\
"seek":{"description":"Seek this many output blocks (\`seek=\`).","minimum":0,"type":"integer"},\
"skip":{"description":"Skip this many input blocks (\`skip=\`).","minimum":0,"type":"integer"},\
"status":{"description":"Print a transfer summary (\`status=progress\`).","type":"boolean"}}}
`);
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
const DD_META: string = `
{"description":"Copy bytes with block size, count, skip and seek (\`bs=\`, \`count=\`, \`skip=\`, \
\`seek=\`, \`status=\`).","mutates":true,"name":"dd","pipeable":false}
`;
export const ddTool: ToolSpec<Input> = toolSpec<Input>(DD_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>, io: Ro<IO>): ToolPromise => ddResult(
    input,
    await runDd(
      ctx,
      input,
      io,
    ),
  ),
]);
