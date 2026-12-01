/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { sourcesFrom } from "../core/aliases.js";
import { FsError, fromErrno, isMissing } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ sources: TOptional<TArray<TString>>; source: TOptional<TString>; destination: TString; symbolic: TOptional<TBoolean>; force: TOptional<TBoolean>; noDereference: TOptional<TBoolean>; relative: TOptional<TBoolean>; verbose: TOptional<TBoolean>; }> = Type.Object(
  {
    sources: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { minItems: 1 })),
    source: Type.Optional(Type.String({ minLength: 1, description: "Alias for a single element of `sources`." })),
    destination: Type.String({ minLength: 1, description: "Link path, or an existing directory for multiple sources." }),
    symbolic: Type.Optional(Type.Boolean({ description: "Create symbolic links (`-s`)." })),
    force: Type.Optional(Type.Boolean({ description: "Replace existing destinations (`-f`)." })),
    noDereference: Type.Optional(Type.Boolean({ description: "Hard-link a symlink itself (`-P`)." })),
    relative: Type.Optional(Type.Boolean({ description: "Create relative symbolic links (`-r`)." })),
    verbose: Type.Optional(Type.Boolean({ description: "Report created links (`-v`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface LinkOptions {
  symbolic?: boolean;
  relative?: boolean;
  force?: boolean;
  noDereference?: boolean;
}

interface LinkSource {
  text: string;
  entries: { target: ResolvedTarget; boundary: string; }[];
}

export const lnTool: ToolSpec<Input> = {
  name: "ln",
  description:
    "Create hard or symbolic links with Linux `ln` semantics (`-s`, `-f`, `-P`, `-r`, `-v`). " +
    "Symbolic targets may be dangling; hard-link sources must exist.",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: { force?: boolean; noDereference?: boolean; verbose?: boolean; sources?: string[]; source?: string; symbolic?: boolean; relative?: boolean; destination: string; }): Promise<ToolResult> {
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

    return textResult(
      input.verbose === true ? created.map((item: string): string => `'${item}' created`).join("\n") : "",
      { created },
    );
  },
};

/**
 * Check whether the destination is an existing directory.
 *
 * @param {string} full - Destination path.
 * @returns {Promise<boolean>} True for an existing directory.
 */
async function isDirectory(full: string): Promise<boolean> {
  try {
    return (await fs.lstat(full)).isDirectory();
  } catch (error: unknown) {
    /* v8 ignore next 2 */
    if (!isMissing(error)) throw fromErrno(error, "access");
    return false;
  }
}

/**
 * Create one link and return its path.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string} requested - Requested source path.
 * @param {string} destFull - Resolved destination path.
 * @param {boolean} joinInto - Whether the destination is a directory to join.
 * @param {LinkOptions} input - Tool input.
 * @returns {Promise<string>} Created link path.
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
  const entries: { target: ResolvedTarget; boundary: string; }[] = [{ target: linkTarget, boundary: path.dirname(linkTarget.full) }];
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
      input.noDereference === true,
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
 * @param {RunContext} ctx - Run context.
 * @param {string} requested - Requested source path.
 * @param {string} linkFull - Resolved link path.
 * @param {LinkOptions} input - Tool input.
 * @returns {LinkSource} Symbolic target text without extra permission entries.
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
 * @param {RunContext} ctx - Run context.
 * @param {string} requested - Requested source path.
 * @param {boolean} noDereference - Whether a symlink is linked itself.
 * @returns {Promise<LinkSource>} Source path and permission entry.
 */
async function hardLinkSource(
  ctx: RunContext,
  requested: string,
  noDereference: boolean,
): Promise<LinkSource> {
  const source: ResolvedTarget = noDereference
    ? await ctx.sandbox.resolveExisting(requested)
    : await ctx.sandbox.resolveFollow(requested);
  return {
    text: source.full,
    entries: [{ target: source, boundary: path.dirname(source.full) }],
  };
}

/**
 * Remove an existing link target when forcing.
 *
 * @param {string} full - Link path.
 * @returns {Promise<void>} Resolves once the path is gone or was already missing.
 */
async function removeExisting(full: string): Promise<void> {
  try {
    await fs.unlink(full);
  } catch (error: unknown) {
    /* v8 ignore next 2 */
    if (!isMissing(error)) throw fromErrno(error);
  }
}

/**
 * Create the symbolic or hard link.
 *
 * @param {string} linkFull - Resolved link path.
 * @param {string} text - Link target text.
 * @param {boolean} symbolic - Whether to create a symbolic link.
 * @returns {Promise<void>} Resolves once the link exists.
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
