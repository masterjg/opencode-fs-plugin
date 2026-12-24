import { type CheckedPath, checkPaths } from './mountpoint.js';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { detectFileType, type FileType } from '../core/magic.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  schemaArray,
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { fs } from '../core/runtime.js';
import { fsFailure } from './df.js';
import { mapLimit } from '../core/parallel.js';
import { readOnlyTool } from '../core/tool-spec.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    mime: schemaOptional(schemaBoolean({ description: 'Print MIME types instead of descriptions.' })),
    paths: schemaArray(schemaString({ minLength: ONE }), { description: 'Files to inspect.', minItems: ONE }),
  },
  { additionalProperties: false },
);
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
export const fileTool: ToolSpec<Input> = readOnlyTool<Input>(
  'file',
  'Identify file types by content magic (ELF, images, archives, compression, SQLite, wasm, text, '
  + 'data).',
  [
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
  ],
);
