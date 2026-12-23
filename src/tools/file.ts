import { type CheckedPath, checkPaths } from './mountpoint.js';
import {
  closedObject,
  flagField,
  readTool,
} from './cp.js';
import { detectFileType, type FileType } from '../core/magic.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TArray,
  TBoolean,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { fs } from '../core/runtime.js';
import { fsFailure } from './df.js';
import { mapLimit } from '../core/parallel.js';
import { typebox } from '../core/typebox.js';
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{ mime: TOptional<TBoolean>; paths: TArray<TString> }> = closedObject({
  mime: flagField('Print MIME types instead of descriptions.'),
  paths: typebox.array(typebox.string({ minLength: ONE }), { description: 'Files to inspect.', minItems: ONE }),
});

/** Bytes read from the head of each inspected file. */
const SAMPLE_BYTES: number = 1024;

/**
 * Reads the leading sample bytes from an open file handle.
 *
 * @param handle - Open file handle.
 * @returns The sampled bytes.
 */
const readHead = async (handle: DeepReadonly<Awaited<ReturnType<typeof fs.open>>>): Promise<Buffer> => {
  const buffer: Buffer<ArrayBuffer> = Buffer.alloc(SAMPLE_BYTES);
  const { bytesRead }: { bytesRead: number } = await handle.read(buffer).catch(fsFailure);
  return buffer.subarray(ZERO, bytesRead);
};

/**
 * Opens a file for reading and maps a failure to a stable error code.
 *
 * @param full - Resolved absolute path.
 * @returns The open file handle.
 */
const openForRead = async (full: string): Promise<Awaited<ReturnType<typeof fs.open>>> => await fs.open(
  full,
  'r',
).catch(fsFailure);

/**
 * Reads the leading bytes of one file.
 *
 * @param full - Resolved absolute path.
 * @returns The sampled bytes.
 */
const readSample = async (full: string): Promise<Buffer> => {
  const handle: Awaited<ReturnType<typeof fs.open>> = await openForRead(full);
  try {
    return await readHead(handle);
  } finally {
    await handle.close();
  }
};
export const fileTool: ToolSpec<Input> = readTool<Input>(
  'file',
  'Identify file types by content magic (ELF, images, archives, compression, SQLite, wasm, text, data).',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
    const lines: string[] = await mapLimit(
      await checkPaths(
        ctx,
        input.paths,
        true,
      ),
      ctx.concurrency,
      async ({ requested, full }: DeepReadonly<CheckedPath>): Promise<string> => {
        const detected: FileType = detectFileType(await readSample(full));
        return `${requested}: ${input.mime ?? false ? detected.mime : detected.description}`;
      },
      ctx.signal,
    );
    return textResult(`${lines.join('\n')}\n`, { files: lines.length });
  },
);
