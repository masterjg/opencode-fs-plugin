import * as tar from 'tar-stream';
import type { Buf, Ro } from '../core/readonly.js';
import type {
  Ctx,
  RunContext,
  ToolPromise,
} from '../core/types.js';
import { gunzipAsync, type Input } from './tar-common.js';
import { archiveResult } from '../core/archive-util.js';
import { collect } from '../core/stream.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { throwIfAborted } from '../core/safe-output.js';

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
export const eachTarEntry = async function eachTarEntry(
  ctx: Ctx,
  buffer: Buf,
  visit: (header: Ro<tar.Header>, data: Buf) => void | Promise<void>,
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
export const listArchive = async function listArchive(request: Ro<{
  readonly buffer: Buffer;
  readonly ctx: RunContext;
  readonly input: Input;
}>): ToolPromise {
  const { ctx, input } = request;
  const { buffer } = request;
  const names: string[] = [];
  await eachTarEntry(ctx, buffer, (header: Ro<tar.Header>): void => {
    names.push(header.name);
  });
  return archiveResult(
    input.archive,
    names,
    true,
  );
};
