import * as tar from 'tar-stream';
import { gunzipAsync, type Input } from './tar-common.js';
import type { RunContext, ToolResult } from '../core/types.js';
import { archiveResult } from '../core/archive-util.js';
import { collect } from '../core/stream.js';
import type { DeepReadonly } from '../core/readonly.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { throwIfAborted } from '../core/safe-output.js';

/**
 * Reads an archive and decompresses it when it is gzip-compressed.
 *
 * @param full - Archive path. @param useGzip - Whether to gunzip the bytes. @returns Archive bytes.
 */
export const readArchive = async function readArchive(full: string, useGzip: boolean): Promise<Buffer> {
  const raw: Buffer = await fs.readFile(full).catch((error: unknown): never => {
    throw fromErrno(error);
  });
  const buffer: Buffer = useGzip
    ? await gunzipAsync(raw).catch((error: unknown): never => {
      throw fromErrno(error);
    })
    : raw;
  return buffer;
};

/**
 * Runs a callback for every archive entry after collecting its bytes.
 *
 * @param ctx - Run context. @param buffer - Archive bytes. @param visit - Per-entry consumer.
 * @returns Resolves after the archive is consumed.
 */
export const eachTarEntry = async function eachTarEntry(
  ctx: DeepReadonly<RunContext>,
  buffer: DeepReadonly<Buffer>,
  visit: (header: DeepReadonly<tar.Header>, data: DeepReadonly<Buffer>) => void | Promise<void>,
): Promise<void> {
  const extract: tar.Extract = tar.extract();
  extract.end(buffer);
  for await (const entry of extract) {
    throwIfAborted(ctx.signal);
    const pending: void | Promise<void> = visit(entry.header, await collect(entry));
    if (typeof pending !== 'undefined') {
      await pending;
    }
  }
};

/**
 * Lists the entry names stored in an archive.
 *
 * @param ctx - Run context. @param input - Validated tar input. @param buffer - Archive bytes.
 * @returns The listing result.
 */
export const listArchive = async function listArchive({
  ctx,
  input,
  buffer,
}: DeepReadonly<{
  readonly buffer: Buffer;
  readonly ctx: RunContext;
  readonly input: Input;
}>): Promise<ToolResult> {
  const names: string[] = [];
  await eachTarEntry(ctx, buffer, (header: DeepReadonly<tar.Header>): void => {
    names.push(header.name);
  });
  return archiveResult(
    input.archive,
    names,
    true,
  );
};
