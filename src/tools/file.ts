import { Type } from "@sinclair/typebox";
import type { Static, TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import { detectFileType } from "../core/magic.js";
import { mapLimit } from "../core/parallel.js";
import { fs } from "../core/runtime.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { FileType } from "../core/magic.js";
import { closedObject, flagField, readTool } from "./cp.js";
import { fsFailure } from "./df.js";
import { checkPaths, type CheckedPath } from "./mountpoint.js";

type Input = Static<typeof Schema>;

const Schema: TObject<{ paths: TArray<TString>; mime: TOptional<TBoolean>; }> = closedObject({ paths: Type.Array(Type.String({ minLength: 1 }), { minItems: 1, description: "Files to inspect." }), mime: flagField("Print MIME types instead of descriptions.") });
export const fileTool: ToolSpec<Input> = readTool<Input>("file", "Identify file types by content magic (ELF, images, archives, compression, SQLite, wasm, text, data).", Schema, async (ctx: RunContext, input: Input): Promise<ToolResult> => {
  const lines: string[] = await mapLimit(
    await checkPaths(ctx, input.paths, true),
    ctx.concurrency,
    async ({ requested, full }: CheckedPath): Promise<string> => {
      const detected: FileType = detectFileType(await readSample(full));
      return `${requested}: ${input.mime === true ? detected.mime : detected.description}`;
    },
    ctx.signal,
  );
  return textResult(`${lines.join("\n")}\n`, { files: lines.length });
});

/** Bytes read from the head of each inspected file. */
const SAMPLE_BYTES: number = 1024;

/**
 * Reads the leading sample bytes from an open file handle.
 *
 * @param handle - Open file handle.
 * @returns The sampled bytes.
 */
const readHead = async (handle: Awaited<ReturnType<typeof fs.open>>): Promise<Buffer> => {
  const buffer: Buffer<ArrayBuffer> = Buffer.alloc(SAMPLE_BYTES);
  const { bytesRead }: { bytesRead: number } = await handle.read(buffer).catch(fsFailure);
  return buffer.subarray(0, bytesRead);
};

/**
 * Opens a file for reading and maps a failure to a stable error code.
 *
 * @param full - Resolved absolute path.
 * @returns The open file handle.
 */
const openForRead = async (full: string): Promise<Awaited<ReturnType<typeof fs.open>>> =>
  fs.open(full, "r").catch(fsFailure);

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
