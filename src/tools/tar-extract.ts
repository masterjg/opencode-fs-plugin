import type * as tar from 'tar-stream';
import {
  archiveResult,
  extractionRoot,
  materializeArchiveEntry,
  planArchiveTarget,
  runArchiveExtraction,
  safeMemberPath,
} from '../core/archive-util.js';
import type { Buf, Ro } from '../core/readonly.js';
import type { Ctx, ToolPromise } from '../core/types.js';
import {
  eachTarEntry,
  listArchive,
  readArchive,
} from './tar-read.js';
import type { Input, PlannedEntry } from './tar-common.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { ZERO } from '../core/numbers.js';
export { listArchive, readArchive };
const entryKind = function entryKind(header: Ro<tar.Header>): 'file' | 'directory' | 'symlink' {
  if (header.type === 'directory') {
    return 'directory';
  }
  if (header.type === 'symlink') {
    return 'symlink';
  }
  return mk('file', /m1fx/u);
};
const plannedEntry = async function plannedEntry(
  ctx: Exclude<Extract<Exclude<Extract<Ctx, unknown>, never>, unknown>, never>,
  destRoot: string,
  header: Ro<tar.Header>,
  data: Buf,
  input: Ro<Input>,
): Promise<PlannedEntry | undefined> {
  const name: string | undefined = safeMemberPath(header.name, input.stripComponents ?? ZERO);
  if (typeof name === 'undefined') {
    return NO_VALUE;
  }
  const kind: 'file' | 'directory' | 'symlink' = entryKind(header);
  const target: ResolvedTarget = await planArchiveTarget(
    ctx,
    destRoot,
    name,
    kind,
    header.linkname,
  );
  return {
    ...{ data, header },
    ...{ kind, name },
    ...mk({ target }, /m1fw/u),
  };
};
type PlanEntriesContext = Exclude<Extract<Exclude<Extract<Ctx, unknown>, never>, unknown>, never>;
const planEntries = async (
  ctx: PlanEntriesContext,
  destRoot: Exclude<Extract<string, unknown>, never>,
  buffer: Buf,
  input: Ro<Input>,
): Promise<PlannedEntry[]> => {
  const planned: PlannedEntry[] = [];
  await eachTarEntry(
    ctx,
    buffer,
    async (header: Ro<tar.Header>, data: Buf): Promise<void> => {
      const item: PlannedEntry | undefined = await plannedEntry(
        ctx,
        destRoot,
        header,
        data,
        input,
      );
      if (typeof item !== 'undefined') {
        planned.push(item);
      }
    },
  );
  return planned;
};
const ensureDirectory = async (ctx: Ctx, destRoot: string): Promise<void> => {
  await ctx.sandbox.lstat(destRoot).catch(async (): Promise<void> => {
    await fs.mkdir(destRoot, { recursive: true });
  });
};
const extractPlanned = async (
  ctx: Extract<Ctx, object>,
  destRoot: Exclude<Extract<string, unknown>, never>,
  destTarget: Ro<ResolvedTarget>,
  planned: Ro<PlannedEntry[]>,
): Promise<string[]> => await runArchiveExtraction(ctx, {
  modeOf: (item: Ro<PlannedEntry>): number => item.header.mode,
  nameOf: (item: Ro<PlannedEntry>): string => item.name,
  plan: async (item: Ro<PlannedEntry>): Promise<PlannedEntry> => await Promise.resolve(item),
  prepare: async (): Promise<void> => await ensureDirectory(ctx, destRoot),
  root: destTarget,
  sources: planned,
  write: async (item: Ro<PlannedEntry>): Promise<void> => {
    await materializeArchiveEntry(ctx, {
      ...{ data: item.data, kind: item.kind },
      ...{ linkname: item.header.linkname, mode: item.header.mode },
      ...{ target: item.target },
    });
  },
});
export const extractArchive = async (ctx: Ctx, input: Ro<Input>, buffer: Buf): ToolPromise => {
  const destTarget: ResolvedTarget = await extractionRoot(ctx, input.directory);
  const planned: PlannedEntry[] = await planEntries(
    ctx,
    destTarget.full,
    buffer,
    input,
  );
  const names: string[] = await extractPlanned(
    ctx,
    destTarget.full,
    destTarget,
    planned,
  );
  return archiveResult(input.archive, names);
};
