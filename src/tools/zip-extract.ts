import type * as yauzl from 'yauzl';
import {
  archiveResult,
  extractionRoot,
  materializeArchiveEntry,
  runArchiveExtraction,
} from '../core/archive-util.js';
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
import type { RunContext, ToolResult } from '../core/types.js';
import { collect } from '../core/stream.js';
import type { DeepReadonly } from '../core/readonly.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import { planEntries } from './zip-plan.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { throwIfAborted } from '../core/safe-output.js';

/**
 * Lists ZIP entry names.
 *
 * @param ctx - Run context.
 * @param input - Validated unzip input.
 * @param entries - Parsed ZIP entries.
 * @returns The listing result.
 */
const listEntries = (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<UnzipInput>,
  entries: DeepReadonly<yauzl.Entry[]>,
): ToolResult => {
  const names: string[] = [];
  for (const entry of entries) {
    throwIfAborted(ctx.signal);
    names.push(entry.fileName);
  }
  return archiveResult(
    input.archive,
    names,
    true,
  );
};

/**
 * Executes one unzip request.
 *
 * @param ctx - Run context.
 * @param zip - Parsed ZIP contents.
 * @param rootTarget - Extraction root.
 * @param planned - Planned entries.
 * @returns Extracted entry names.
 */
const extractZipEntries = async (
  ctx: DeepReadonly<RunContext>,
  zip: DeepReadonly<ZipContents>,
  rootTarget: DeepReadonly<ResolvedTarget>,
  planned: DeepReadonly<PlannedZipEntry[]>,
): Promise<string[]> => {
  const root: string = rootTarget.full;
  return await runArchiveExtraction(ctx, {
    modeOf: (item: DeepReadonly<PlannedZipEntry>): number => item.mode,
    nameOf: (item: DeepReadonly<PlannedZipEntry>): string => item.name,
    plan: async (item: DeepReadonly<PlannedZipEntry>): Promise<PlannedZipEntry> => await Promise.resolve(item),
    prepare: async (): Promise<void> => {
      await fs.mkdir(root, { recursive: true });
    },
    root: rootTarget,
    sources: planned,
    write: async (item: DeepReadonly<PlannedZipEntry>): Promise<void> => {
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

export const runUnzip = async (...[ctx, input]: DeepReadonly<[RunContext, UnzipInput]>): Promise<ToolResult> => {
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
    input,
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
