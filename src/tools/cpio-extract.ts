import {
  archiveKindFromMode,
  extractionRoot,
  materializeArchiveEntry,
  planArchiveTarget,
  runArchiveExtraction,
  safeMemberName,
} from '../core/archive-util.js';
import {
  type Ctx,
  textResult,
  type ToolResult,
} from '../core/types.js';
import type { Entry } from './cpio-format.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { throwIfAborted } from '../core/safe-output.js';
type ExtractPlan = { readonly entry: Entry; readonly kind: 'file' | 'directory' | 'symlink' }
  & { readonly name: string; readonly target: ResolvedTarget };
export const listCpio = function listCpio(archive: string, selected: Ro<readonly Entry[]>): ToolResult {
  const names: string[] = selected.map((entry: Ro<Entry>): string => entry.name);
  return textResult(`${names.join('\n')}\n`, { archive, members: names.length });
};
const writePlanned = async (ctx: Ctx, item: Ro<ExtractPlan>): Promise<void> => {
  throwIfAborted(ctx.signal);
  await materializeArchiveEntry(ctx, {
    data: item.entry.data,
    kind: item.kind,
    linkname: item.kind === 'symlink' ? item.entry.data.toString('utf8') : NO_VALUE,
    mode: item.entry.mode,
    target: item.target,
  });
};
export const extractEntries = async function extractEntries(
  ctx: Exclude<Extract<Exclude<Extract<Ctx, unknown>, never>, unknown>, never>,
  selected: Extract<Ro<readonly Entry[]>, unknown>,
  directory: Exclude<Extract<string | undefined, unknown>, never>,
): Promise<void> {
  const root: ResolvedTarget = mk(await extractionRoot(ctx, directory), /m1fo/u);
  await runArchiveExtraction(ctx, {
    modeOf: (item: Ro<ExtractPlan>): number => item.entry.mode,
    nameOf: (item: Ro<ExtractPlan>): string => item.name,
    plan: async (entry: Ro<Entry>): Promise<ExtractPlan> => {
      const name: string = safeMemberName(entry.name);
      const kind: 'file' | 'directory' | 'symlink' = archiveKindFromMode(entry.mode);
      return {
        entry,
        kind,
        name,
        target: await planArchiveTarget(
          ctx,
          root.full,
          name,
          kind,
          entry.data.toString('utf8'),
        ),
      };
    },
    root,
    sources: selected,
    write: async (item: Ro<ExtractPlan>): Promise<void> => await writePlanned(ctx, item),
  });
};
