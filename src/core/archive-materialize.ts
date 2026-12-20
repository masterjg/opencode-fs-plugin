import * as path from "node:path";
import { type MaterializedEntry, withFsErrors } from "./archive-common.js";
import { type RunContext, textResult, type ToolResult } from "./types.js";
import { safeMode, writeOutput } from "./safe-output.js";
import type { DeepReadonly } from "./readonly.js";
import { fs } from "./runtime.js";
import { OCTAL_666 } from "./numbers-base.js";
import { ZERO } from "./numbers.js";
type Writer = (ctx: DeepReadonly<RunContext>, full: string, data: DeepReadonly<Buffer>) => Promise<void>;
type WriterWithMode = (ctx: DeepReadonly<RunContext>, full: string, data: DeepReadonly<Buffer>, mode: number) => Promise<void>;

/**
 * Creates a directory and maps OS failures to stable codes.
 *
 * @param full - Directory path.
 * @returns Nothing.
 */
const makeArchiveDirectory = ((async (full: ((string))): Promise<void> => {
  await withFsErrors(async () : Promise<unknown> => await fs.mkdir(full, { recursive: true }));
}));
/**
 * Persists encoded archive bytes at the resolved archive path.
 *
 * @param ctx - Run context whose signal cancels the write.
 * @param full - Archive path.
 * @param data - Encoded archive bytes.
 * @returns Nothing.
 */
export const writeArchiveOutput: Writer = async (ctx, full, data) => {
  await writeOutput(full, data, { mode: OCTAL_666, signal: ctx.signal });
};
/**
 * Builds the standard archive member listing result.
 *
 * @param archive - Archive path echoed to the caller.
 * @param names - Processed member names.
 * @param list - Whether to include the newline-separated listing text.
 * @returns The tool result.
 */
export const archiveResult = (((
  archive: ((string)),
  names: ((readonly string[])),
  list: ((boolean)) = false,
): ToolResult => {
  const text: string = list ? names.map((name: ((string))) : string => `${name}\n`).join("") : "";
  return textResult(text, { archive, members: names });
}));
/**
 * Materializes one extracted file, including its parent and permission bits.
 *
 * @param ctx - Run context.
 * @param full - Destination path.
 * @param data - File bytes.
 * @param mode - Entry mode.
 * @returns Nothing.
 */
export const writeArchiveFile: WriterWithMode = async (ctx, full, data, mode) => {
  await makeArchiveDirectory(path.dirname(full));
  const permissions: number = safeMode(mode);
  await writeOutput(full, data, { finalMode: permissions, mode: permissions, signal: ctx.signal });
};
/**
 * Creates an archive symlink after creating its parent directory.
 *
 * @param full - Destination path.
 * @param linkname - Symlink target.
 * @returns Nothing.
 */
const writeArchiveSymlink = ((async (full: ((string)), linkname: ((string))): Promise<void> => {
  await makeArchiveDirectory(path.dirname(full));
  await withFsErrors(async () : Promise<void> => {
    await fs.symlink(linkname, full);
  });
}));
/**
 * Writes one resolved extraction entry.
 *
 * @param ctx - Run context.
 * @param entry - Entry target, kind, mode, and payload.
 * @returns Nothing.
 */
export const materializeArchiveEntry = ((async (
  ctx: ((DeepReadonly<RunContext>)),
  entry: ((DeepReadonly<MaterializedEntry>)),
): Promise<void> => {
  if (entry.kind === "directory") {
    await makeArchiveDirectory(entry.target.full);
    return;
  }
  if (entry.kind === "symlink") {
    await writeArchiveSymlink(entry.target.full, entry.linkname ?? "");
    return;
  }
  await writeArchiveFile(
    ctx,
    entry.target.full,
    entry.data ?? Buffer.alloc(ZERO),
    entry.mode,
  );
}));
