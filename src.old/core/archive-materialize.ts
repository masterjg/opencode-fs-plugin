import * as path from 'node:path';
import type { Buf, Ro } from './readonly.js';
import {
  type Ctx,
  textResult,
  type ToolResult,
} from './types.js';
import { type MaterializedEntry, withFsErrors } from './archive-common.js';
import { safeMode, writeOutput } from './safe-output.js';
import { fs } from './runtime.js';
import { OCTAL_666 } from './numbers-base.js';
import { ZERO } from './numbers.js';

type Writer = (
  ctx: Ctx,
  full: string,
  data: Buf,
) => Promise<void>;
type WriterWithMode = (
  ctx: Ctx,
  full: string,
  data: Buf,
  mode: number,
) => Promise<void>;
const makeArchiveDirectory = async (full: string): Promise<void> => {
  await withFsErrors(async (): Promise<unknown> => await fs.mkdir(full, { recursive: true }));
};
export const writeArchiveOutput: Writer = async (ctx, full, data) => {
  await writeOutput(
    full,
    data,
    { mode: OCTAL_666, signal: ctx.signal },
  );
};
export const archiveResult = (archive: string, names: readonly string[], list: boolean = false): ToolResult => {
  const text: string = list ? names.map((name: string): string => `${name}\n`).join('') : '';
  return textResult(text, { archive, members: names });
};
export const writeArchiveFile: WriterWithMode = async (ctx, full, data, mode) => {
  await makeArchiveDirectory(path.dirname(full));
  const permissions: number = safeMode(mode);
  await writeOutput(
    full,
    data,
    { ...{ finalMode: permissions, mode: permissions }, ...{ signal: ctx.signal } },
  );
};
const writeArchiveSymlink = async (full: string, linkname: string): Promise<void> => {
  await makeArchiveDirectory(path.dirname(full));
  await withFsErrors(async (): Promise<void> => {
    await fs.symlink(linkname, full);
  });
};
export const materializeArchiveEntry = async (ctx: Ctx, entry: Ro<MaterializedEntry>): Promise<void> => {
  if (entry.kind === 'directory') {
    await makeArchiveDirectory(entry.target.full);
    return;
  }
  if (entry.kind === 'symlink') {
    await writeArchiveSymlink(entry.target.full, entry.linkname ?? '');
    return;
  }
  await writeArchiveFile(
    ctx,
    entry.target.full,
    entry.data ?? Buffer.alloc(ZERO),
    entry.mode,
  );
};
