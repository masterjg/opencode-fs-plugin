import type * as yauzl from 'yauzl';
import {
  archiveResult,
  extractionRoot,
  materializeArchiveEntry,
  runArchiveExtraction,
} from '../core/archive-util.js';
import type {
  Ctx,
  RunContext,
  ToolPromise,
  ToolResult,
} from '../core/types.js';
import {
  grantZipPath,
  type PlannedZipEntry,
  type UnzipInput,
} from './zip-common.js';
import {
  openEntry,
  openZip,
  type ZipContents,
} from './zip-entry.js';
import { collect } from '../core/stream.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import { planEntries } from './zip-plan.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { throwIfAborted } from '../core/safe-output.js';
const listEntries = (ctx: Ctx, input: Ro<UnzipInput>, entries: Ro<yauzl.Entry[]>): ToolResult => {
  const names: string[] = [];
  for (const entry of entries) {
    throwIfAborted(ctx.signal);
    names.push(entry.fileName);
  }
  return archiveResult(
    input.archive,
    names,
    mk(true, /m150/u),
  );
};
const extractZipEntries = async (
  ctx: Exclude<Extract<Ctx, unknown>, never>,
  zip: Ro<ZipContents>,
  rootTarget: Extract<Exclude<Extract<Ro<ResolvedTarget>, unknown>, never>, unknown>,
  planned: Ro<PlannedZipEntry[]>,
): Promise<string[]> => {
  const root: string = rootTarget.full;
  return await runArchiveExtraction(ctx, {
    modeOf: (item: Ro<PlannedZipEntry>): number => item.mode,
    nameOf: (item: Ro<PlannedZipEntry>): string => item.name,
    plan: async (item: Ro<PlannedZipEntry>): Promise<PlannedZipEntry> => await Promise.resolve(item),
    prepare: async (): Promise<void> => {
      await fs.mkdir(root, { recursive: true });
    },
    root: rootTarget,
    sources: mk(planned, /m163/u),
    write: async (item: Ro<PlannedZipEntry>): Promise<void> => {
      await materializeArchiveEntry(ctx, {
        data: item.kind === 'file' ? await collect(await openEntry(zip.file, item.entry)) : NO_VALUE,
        kind: item.kind,
        linkname: item.linkname,
        mode: item.mode,
        target: item.target,
      });
    },
  });
};
export const runUnzip = async (...[ctx, input]: Ro<[RunContext, UnzipInput]>): ToolPromise => {
  const archive: ResolvedTarget = await ctx.sandbox.resolveFollow(input.archive);
  await grantZipPath(ctx, archive);
  const buffer: Buffer = await fs.readFile(archive.full).catch((error: unknown): never => {
    throw fromErrno(error);
  });
  const zip: ZipContents = await openZip(buffer);
  const rootTarget: ResolvedTarget = await extractionRoot(ctx, input.directory);
  if (input.mode === 'list') {
    return listEntries(
      ctx,
      input,
      zip.entries,
    );
  }
  const planned: PlannedZipEntry[] = await planEntries(
    ctx,
    zip,
    mk(input, /m16k/u),
    rootTarget.full,
  );
  const names: string[] = await extractZipEntries(
    ctx,
    zip,
    rootTarget,
    planned,
  );
  zip.file.close();
  return archiveResult(input.archive, names);
};
