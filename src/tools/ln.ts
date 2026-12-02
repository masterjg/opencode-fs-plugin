import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import * as path from "node:path";
import { sourcesFrom } from "../core/aliases.js";
import { FsError, fromErrno, isMissing } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { PermissionEntry } from "../core/permissions.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { closedObject, mutationTool } from "./cp.js";
import {
  optionalFlags,
  pathList,
  permissionEntry,
  reportText,
} from "./rm.js";

type Input = Static<typeof Schema>;

const Schema: TObject<{ sources: TOptional<TArray<TString>>; source: TOptional<TString>; destination: TString; symbolic: TOptional<TBoolean>; force: TOptional<TBoolean>; noDereference: TOptional<TBoolean>; relative: TOptional<TBoolean>; verbose: TOptional<TBoolean>; }> = closedObject({
  sources: Type.Optional(pathList()),
  source: Type.Optional(Type.String({ minLength: 1, description: "Alias for a single element of `sources`." })),
  destination: Type.String({ minLength: 1, description: "Link path, or an existing directory for multiple sources." }),
  ...optionalFlags({ symbolic: "Create symbolic links (`-s`).", force: "Replace existing destinations (`-f`).", noDereference: "Hard-link a symlink itself (`-P`).", relative: "Create relative symbolic links (`-r`).", verbose: "Report created links (`-v`)." }),
});

type LinkOptions = Pick<Input, "symbolic" | "relative" | "force" | "noDereference">;

interface LinkSource {
  text: string;
  entries: PermissionEntry[];
}

export const lnTool: ToolSpec<Input> = mutationTool("ln", "Create hard or symbolic links with Linux `ln` semantics (`-s`, `-f`, `-P`, `-r`, `-v`). " + "Symbolic targets may be dangling; hard-link sources must exist.", Schema, async (ctx: RunContext, input: Input): Promise<ToolResult> => {
  const sourcePaths: string[] = sourcesFrom(input);
  if (sourcePaths.length === 0) throw new FsError("ln needs sources: [...]", "invalid");
  const destTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(input.destination);
  const destIsDirectory: boolean = await isDirectory(destTarget.full);
  if (sourcePaths.length > 1 && !destIsDirectory) {
    throw new FsError("Multiple sources require an existing directory destination.", "not-directory");
  }
  const joinInto: boolean = destIsDirectory || sourcePaths.length > 1;
  const created: string[] = [];
  for (const requested of sourcePaths) {
    created.push(await createLink(
      ctx,
      requested,
      destTarget.full,
      joinInto,
      input,
    ));
  }

  return textResult(reportText(created.map((item: string): string => `'${item}' created`), input.verbose), {
    created,
  });
});

/**
 * Check whether the destination is an existing directory.
 *
 * @param full - Destination path.
 * @returns True for an existing directory.
 */
async function isDirectory(full: string): Promise<boolean> {
  try {
    return (await fs.lstat(full)).isDirectory();
  } catch (error: unknown) {
    if (!isMissing(error)) throw fromErrno(error, "access");
    return false;
  }
}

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
async function createLink(
  ctx: RunContext,
  requested: string,
  destFull: string,
  joinInto: boolean,
  input: LinkOptions,
): Promise<string> {
  const link: string = joinInto
    ? path.join(destFull, path.basename(path.resolve(requested)))
    : destFull;
  const linkTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(link);
  const entries: PermissionEntry[] = [
    permissionEntry(ctx, linkTarget, path.dirname(linkTarget.full)),
  ];
  const source: LinkSource = input.symbolic === true
    ? symbolicSource(
      ctx,
      requested,
      linkTarget.full,
      input,
    )
    : await hardLinkSource(
      ctx,
      requested,
      input,
    );
  entries.push(...source.entries);
  await ctx.permission.assert(entries);

  if (input.force === true) await removeExisting(linkTarget.full);
  await makeLink(
    linkTarget.full,
    source.text,
    input.symbolic === true,
  );
  return link;
}

/**
 * Build the symbolic target text for one source.
 *
 * @param ctx - Run context.
 * @param requested - Requested source path.
 * @param linkFull - Resolved link path.
 * @param input - Tool input.
 * @returns Symbolic target text without extra permission entries.
 */
function symbolicSource(
  ctx: RunContext,
  requested: string,
  linkFull: string,
  input: LinkOptions,
): LinkSource {
  const text: string = input.relative === true
    ? path.relative(path.dirname(linkFull), path.resolve(ctx.sandbox.root, requested))
    : requested;
  return { text, entries: [] };
}

/**
 * Resolve a hard-link source and its permission entry.
 *
 * @param ctx - Run context.
 * @param requested - Requested source path.
 * @param input - Tool input.
 * @returns Source path and permission entry.
 */
async function hardLinkSource(
  ctx: RunContext,
  requested: string,
  input: LinkOptions,
): Promise<LinkSource> {
  const source: ResolvedTarget = input.noDereference === true
    ? await ctx.sandbox.resolveExisting(requested)
    : await ctx.sandbox.resolveFollow(requested);
  return {
    text: source.full,
    entries: [permissionEntry(ctx, source, path.dirname(source.full))],
  };
}

/**
 * Remove an existing link target when forcing.
 *
 * @param full - Link path.
 * @returns Resolves once the path is gone or was already missing.
 */
async function removeExisting(full: string): Promise<void> {
  try {
    await fs.unlink(full);
  } catch (error: unknown) {
    if (!isMissing(error)) throw fromErrno(error);
  }
}

/**
 * Create the symbolic or hard link.
 *
 * @param linkFull - Resolved link path.
 * @param text - Link target text.
 * @param symbolic - Whether to create a symbolic link.
 * @returns Resolves once the link exists.
 */
async function makeLink(
  linkFull: string,
  text: string,
  symbolic: boolean,
): Promise<void> {
  try {
    if (symbolic) {
      await fs.symlink(text, linkFull);
      return;
    }
    await fs.link(text, linkFull);
  } catch (error: unknown) {
    throw fromErrno(error);
  }
}
