import * as path from "node:path";
import { closedObject, flagField, mutationTool } from "./cp.js";
import { fromErrno, FsError, isMissing } from "../core/errors.js";
import { ONE, ZERO } from "../core/numbers.js";
import { pathList, permissionEntry, reportText } from "./rm-shared.js";
import { type RunContext, textResult, type ToolResult, type ToolSpec } from "../core/types.js";
import type { Static, TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import type { DeepReadonly } from "../core/readonly.js";
import { eachSequential } from "../core/sequential.js";
import { fs } from "../core/runtime.js";
import type { PermissionEntry } from "../core/permissions.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { sourcesFrom } from "../core/aliases.js";
import { typebox } from "../core/typebox.js";
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{ destination: TString; force: TOptional<TBoolean>; noDereference: TOptional<TBoolean>; relative: TOptional<TBoolean>; source: TOptional<TString>; sources: TOptional<TArray<TString>>; symbolic: TOptional<TBoolean>; verbose: TOptional<TBoolean>; }> = closedObject(({
  destination: typebox.string(({ description: "Link path, or an existing directory for multiple sources.", minLength: ONE })),
  force: flagField(("Replace existing destinations (`-f`).")),
  noDereference: flagField(("Hard-link a symlink itself (`-P`).")),
  relative: flagField(("Create relative symbolic links (`-r`).")),
  source: typebox.optional((typebox.string(({ description: "Alias for a single element of `sources`.", minLength: ONE })))),
  sources: typebox.optional((pathList())),
  symbolic: flagField(("Create symbolic links (`-s`).")),
  verbose: flagField(("Report created links (`-v`).")),
}));
type LinkOptions = Pick<Input, "symbolic" | "relative" | "force" | "noDereference">;
interface LinkSource {
  entries: PermissionEntry[];
  text: string;
}
/**
 * Check whether the destination is an existing directory.
 *
 * @param full - Destination path.
 * @returns True for an existing directory.
 */
const isDirectory = async (full: (((string)))): Promise<boolean> => {
  try {
    return (await fs.lstat((full))).isDirectory();
  } catch (error: unknown) {
    if (!isMissing((error))) {throw fromErrno((error), ("access"));}
    return false;
  }
};
/**
 * Build the symbolic target text for one source.
 *
 * @param ctx - Run context.
 * @param requested - Requested source path.
 * @param linkFull - Resolved link path.
 * @param input - Tool input.
 * @returns Symbolic target text without extra permission entries.
 */
const symbolicSource = (
  ctx: (((DeepReadonly<RunContext>))),
  requested: (((string))),
  linkFull: (((string))),
  input: (((DeepReadonly<LinkOptions>))),
): LinkSource => {
  const text: string = (input.relative ?? false)
    ? path.relative((path.dirname((linkFull))), (path.resolve((ctx.sandbox.root), (requested))))
    : requested;
  return { entries: [], text };
};
/**
 * Resolve a hard-link source and its permission entry.
 *
 * @param ctx - Run context.
 * @param requested - Requested source path.
 * @param input - Tool input.
 * @returns Source path and permission entry.
 */
const hardLinkSource = async (
  ctx: (((DeepReadonly<RunContext>))),
  requested: (((string))),
  input: (((DeepReadonly<LinkOptions>))),
): Promise<LinkSource> => {
  const source: ResolvedTarget = (input.noDereference ?? false)
    ? await ctx.sandbox.resolveExisting((requested))
    : await ctx.sandbox.resolveFollow((requested));
  return {
    entries: [permissionEntry((ctx), (source), (path.dirname((source.full))))],
    text: source.full,
  };
};
/**
 * Remove an existing link target when forcing.
 *
 * @param full - Link path.
 * @returns Resolves once the path is gone or was already missing.
 */
const removeExisting = async (full: (((string)))): Promise<void> => {
  try {
    await fs.unlink((full));
  } catch (error: unknown) {
    if (!isMissing((error))) {throw fromErrno((error));}
  }
};
/**
 * Create the symbolic or hard link.
 *
 * @param linkFull - Resolved link path.
 * @param text - Link target text.
 * @param symbolic - Whether to create a symbolic link.
 * @returns Resolves once the link exists.
 */
const makeLink = async (
  linkFull: (((string))),
  text: (((string))),
  symbolic: (((boolean))),
): Promise<void> => {
  try {
    if (symbolic) {
      await fs.symlink((text), (linkFull));
      return;
    }
    await fs.link((text), (linkFull));
  } catch (error: unknown) {
    throw fromErrno((error));
  }
};
/**
 * Create one link and return its path.
 *
 * @param ctx - Run context.
 * @param requested - Requested source path.
 * @param destFull - Resolved destination path.
 * @param joinInto - Whether the destination is a directory to join.
 * @param input - Tool input.
 * @returns Created link path.
 */
const linkPathFor = (requested: (((string))), destFull: (((string))), joinInto: (((boolean)))): string => joinInto ? path.join((destFull), (path.basename((path.resolve((requested)))))) : destFull;

/**
 * Resolves the link target and permission entries for one source.
 *
 * @param ctx - Run context.
 * @param requested - Requested source path.
 * @param linkFull - Resolved link path.
 * @param input - Tool input.
 * @returns The link source.
 */
const linkSourceFor = async (
  ctx: (((DeepReadonly<RunContext>))),
  requested: (((string))),
  linkFull: (((string))),
  input: (((DeepReadonly<LinkOptions>))),
): Promise<LinkSource> => (input.symbolic ?? false)
    ? symbolicSource((ctx), (requested), (linkFull), (input))
    : await hardLinkSource((ctx), (requested), (input));

const createLink = async (
  ctx: (((DeepReadonly<RunContext>))),
  requested: (((string))),
  destFull: (((string))),
  joinInto: (((boolean))),
  input: (((DeepReadonly<LinkOptions>))),
): Promise<string> => {
  const link: string = linkPathFor((requested), (destFull), (joinInto));
  const linkTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate((link));
  const entries: PermissionEntry[] = [permissionEntry((ctx), (linkTarget), (path.dirname((linkTarget.full))))];
  const source: LinkSource = await linkSourceFor((ctx), (requested), (linkTarget.full), (input));
  entries.push(...source.entries);
  await ctx.permission.assert((entries));
  if ((input.force ?? false)) {await removeExisting((linkTarget.full));}
  await makeLink((linkTarget.full), (source.text), (input.symbolic ?? false));
  return link;
};
export const lnTool: ToolSpec<Input> = mutationTool(("ln"), ("Create hard or symbolic links with Linux `ln` semantics (`-s`, `-f`, `-P`, `-r`, `-v`). Symbolic targets may be dangling; hard-link sources must exist."), (inputSchema), (async (ctx: (((DeepReadonly<RunContext>))), input: (((DeepReadonly<Input>)))): Promise<ToolResult> => {
  const sourcePaths: string[] = sourcesFrom((input));
  if (sourcePaths.length === ZERO) {throw new FsError(("ln needs sources: [...]"), ("invalid"));}
  const destTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate((input.destination));
  const destIsDirectory: boolean = await isDirectory((destTarget.full));
  if (sourcePaths.length > ONE && !destIsDirectory) {
    throw new FsError(("Multiple sources require an existing directory destination."), ("not-directory"));
  }
  const joinInto: boolean = destIsDirectory || sourcePaths.length > ONE;
  const created: string[] = [];
  await eachSequential((sourcePaths), (async (requested): Promise<void> => {
    created.push((await createLink(
      (ctx),
      (requested),
      (destTarget.full),
      (joinInto),
      (input),
    )));
  }));
  return textResult((reportText((created.map(((item: (((string)))): string => `'${item}' created`))), (input.verbose))), ({
    created,
  }));
}));