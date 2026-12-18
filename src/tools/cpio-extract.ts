import { archiveKindFromMode, extractionRoot, materializeArchiveEntry, planArchiveTarget, runArchiveExtraction, safeMemberName } from "../core/archive-util.js";
import { type RunContext, textResult, type ToolResult } from "../core/types.js";
import type { DeepReadonly } from "../core/readonly.js";
import type { Entry } from "./cpio-format.js";
import { NO_VALUE } from "../core/absent.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { throwIfAborted } from "../core/safe-output.js";

interface ExtractPlan {
  readonly entry: Entry;
  readonly kind: "file" | "directory" | "symlink";
  readonly name: string;
  readonly target: ResolvedTarget;
}
/**
 * Renders the cpio member listing.
 *
 * @param archive - Archive path passed through.
 * @param selected - Selected members.
 * @returns The listing result.
 */
export const listCpio = function listCpio(archive: (((string))), selected: (((DeepReadonly<readonly Entry[]>)))): ToolResult {
  const names: string[] = selected.map(((entry: (((DeepReadonly<Entry>)))) : string => entry.name));
  return textResult((`${names.join(("\n"))}\n`), ({ archive, members: names.length }));
};
/** Materializes one planned cpio member.
 *
 * @param ctx - Run context.
 * @param item - Planned member.
 * @returns Nothing.
 */
const writePlanned = async (ctx: (((DeepReadonly<RunContext>))), item: (((DeepReadonly<ExtractPlan>)))): Promise<void> => {
  throwIfAborted((ctx.signal));
  await materializeArchiveEntry((ctx), ({
    data: item.entry.data,
    kind: item.kind,
    linkname: item.kind === "symlink" ? item.entry.data.toString(("utf8")) : NO_VALUE,
    mode: item.entry.mode,
    target: item.target,
  }));
};
/** Extracts selected cpio members under the requested directory.
 *
 * @param ctx - Run context.
 * @param selected - Members to extract.
 * @param directory - Destination directory, or undefined for the current one.
 * @returns Nothing.
 */
export const extractEntries = async (ctx: (((DeepReadonly<RunContext>))), selected: (((DeepReadonly<readonly Entry[]>))), directory: (((string | undefined)))): Promise<void> => {
  const root: ResolvedTarget = await extractionRoot((ctx), (directory));
  await runArchiveExtraction((ctx), ({
    modeOf: (item: (((DeepReadonly<ExtractPlan>)))) : number => item.entry.mode,
    nameOf: (item: (((DeepReadonly<ExtractPlan>)))) : string => item.name,
    plan: async (entry: (((DeepReadonly<Entry>)))) : Promise<ExtractPlan> => {
      const name: string = safeMemberName((entry.name));
      const kind: "file" | "directory" | "symlink" = archiveKindFromMode((entry.mode));
      return {
        entry,
        kind,
        name,
        target: await planArchiveTarget((ctx), (root.full), (name), (kind), (entry.data.toString(("utf8")))),
      };
    },
    root,
    sources: selected,
    write: async (item: (((DeepReadonly<ExtractPlan>)))) : Promise<void> => await writePlanned((ctx), (item)),
  }));
};
