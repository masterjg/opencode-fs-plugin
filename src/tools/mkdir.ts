/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import { directoryPaths } from "../core/aliases.js";
import { FsError, fromErrno, isMissing } from "../core/errors.js";
import { parseMode } from "../core/mode.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ path: TOptional<TString>; paths: TOptional<TArray<TString>>; parents: TOptional<TBoolean>; mode: TOptional<TString>; verbose: TOptional<TBoolean>; }> = Type.Object(
  {
    path: Type.Optional(Type.String({ minLength: 1, description: "Directory path, relative to the project or absolute." })),
    paths: Type.Optional(
      Type.Array(Type.String({ minLength: 1 }), {
        minItems: 1,
        description: "Alias for one or more `path` values; do not combine with `path`.",
      }),
    ),
    parents: Type.Optional(
      Type.Boolean({ description: "Create missing parents like `mkdir -p`. Default: false." }),
    ),
    mode: Type.Optional(Type.String({ description: "Permission mode, like `755` or `u=rwx,go=rx`." })),
    verbose: Type.Optional(Type.Boolean({ description: "Report the created directory like `mkdir -v`." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const mkdirTool: ToolSpec<Input> = {
  name: "mkdir",
  description:
    "Create a directory with Linux `mkdir` semantics (`-p`, `-m`, `-v`). " +
    "Targets outside the project, including through symlinks, require external_directory approval.",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: { mode?: string; paths?: string[]; path?: string; verbose?: boolean; parents?: boolean; }): Promise<ToolResult> {
    const directories: string[] = directoryPaths(input);
    const mode: number | undefined = input.mode === undefined ? undefined : parseMode(
      input.mode,
      0o777,
      true,
    );
    const summaries: string[] = [];
    let createdAny: boolean = false;
    for (const requested of directories) {
      const created: boolean = await createOne(
        ctx,
        requested,
        input,
        mode,
        summaries,
      );
      createdAny ||= created;
    }

    return textResult(summaries.join(""), {
      created: createdAny,
      ...(directories.length === 1 ? { path: directories[0] } : {}),
      paths: directories,
      mode: mode ?? null,
    });
  },
};

interface MkdirOptions {
  parents?: boolean;
  verbose?: boolean;
}

interface PathState {
  exists: boolean;
  isDirectory: boolean;
}

/**
 * Create one requested directory.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string} requested - Requested path.
 * @param {MkdirOptions} input - Tool input.
 * @param {number | undefined} mode - Parsed permission mode.
 * @param {string[]} summaries - Collected verbose lines.
 * @returns {Promise<boolean>} True when a directory was created.
 */
async function createOne(
  ctx: RunContext,
  requested: string,
  input: MkdirOptions,
  mode: number | undefined,
  summaries: string[],
): Promise<boolean> {
  const target: ResolvedTarget = await ctx.sandbox.resolveForCreate(requested);
  await ctx.permission.assert([
    {
      target,
      boundary: target.full,
      resource: ctx.sandbox.resource(target.full),
    },
  ]);

  const state: PathState = await pathState(target.full);
  if (state.exists && state.isDirectory) {
    return existingDirectory(
      requested,
      input,
      summaries,
    );
  }
  if (state.exists) throw new FsError(`Already exists and is not a directory: "${requested}"`, "exists");

  await makeDirectory(
    target.full,
    input.parents === true,
    mode,
  );
  if (input.verbose === true) summaries.push(`Directory created: ${requested}\n`);
  return true;
}

/**
 * Handle a destination that already exists as a directory.
 *
 * @param {string} requested - Requested path.
 * @param {MkdirOptions} input - Tool input.
 * @param {string[]} summaries - Collected verbose lines.
 * @returns {boolean} Always false; nothing was created.
 */
function existingDirectory(requested: string, input: MkdirOptions, summaries: string[]): boolean {
  if (input.parents !== true) throw new FsError(`Already exists: "${requested}"`, "exists");
  summaries.push(`Directory already exists (no-op): ${requested}\n`);
  return false;
}

/**
 * Inspect one path without failing on a missing target.
 *
 * @param {string} full - Resolved path.
 * @returns {Promise<PathState>} Existence and directory flag.
 */
async function pathState(full: string): Promise<PathState> {
  try {
    return { exists: true, isDirectory: (await fs.lstat(full)).isDirectory() };
  } catch (error: unknown) {
    /* v8 ignore next */
    if (!isMissing(error)) throw fromErrno(error, "access");
    return { exists: false, isDirectory: false };
  }
}

/**
 * Create the directory, mapping OS errors.
 *
 * @param {string} full - Resolved path.
 * @param {boolean} recursive - Whether to create missing parents.
 * @param {number | undefined} mode - Parsed permission mode.
 * @returns {Promise<void>} Resolves once the directory exists.
 */
async function makeDirectory(full: string, recursive: boolean, mode: number | undefined): Promise<void> {
  try {
    await fs.mkdir(full, {
      recursive,
      ...(mode === undefined ? {} : { mode }),
    });
  } catch (error: unknown) {
    throw fromErrno(error);
  }
}
