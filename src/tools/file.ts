import { type CheckedPath, checkPaths } from './mountpoint.js';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { detectFileType, type FileType } from '../core/magic.js';
import { decodeSchema } from '../core/json-schema.js';
import { fs } from '../core/runtime.js';
import { fsFailure } from './df.js';
import { mapLimit } from '../core/parallel.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { ZERO } from '../core/numbers.js';
type Input = InputSchemaInput;
type InputSchemaSpec = `
mime:b?
paths:s[]
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","required":["paths"],\
"properties":{"mime":{"description":"Print MIME types instead of descriptions.","type":"boolean"},\
"paths":{"description":"Files to inspect.","minItems":1,"type":"array","items":{"minLength":1,\
"type":"string"}}}}
`);
const SAMPLE_BYTES: number = 1024;
const readHead = async (handle: Ro<Awaited<ReturnType<typeof fs.open>>>): Promise<Buffer> => {
  const buffer: Buffer<ArrayBuffer> = Buffer.alloc(SAMPLE_BYTES);
  const { bytesRead }: { bytesRead: number } = await handle.read(buffer).catch(fsFailure);
  return buffer.subarray(ZERO, bytesRead);
};
const openForRead = async (full: string): Promise<Awaited<ReturnType<typeof fs.open>>> => await fs.open(
  full,
  'r',
).catch(fsFailure);
const readSample = async (full: string): Promise<Buffer> => {
  const handle: Awaited<ReturnType<typeof fs.open>> = await openForRead(full);
  try {
    return await readHead(handle);
  } finally {
    await handle.close();
  }
};
const FILE_META: string = `
{"description":"Identify file types by content magic (ELF, images, archives, compression, SQLite, wasm, \
text, data).","mutates":false,"name":"file","pipeable":false}
`;
export const fileTool: ToolSpec<Input> = toolSpec<Input>(FILE_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
    const lines: string[] = await mapLimit(
      await checkPaths(
        ctx,
        input.paths,
        true,
      ),
      ctx.concurrency,
      async ({ requested, full }: Ro<CheckedPath>): Promise<string> => {
        const detected: FileType = detectFileType(await readSample(full));
        return `${requested}: ${input.mime ?? false ? detected.mime : detected.description}`;
      },
      ctx.signal,
    );
    return textResult(`${lines.join('\n')}\n`, { files: lines.length });
  },
]);
