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

export const lnTool: ToolSpec<Input> = {
  name: "ln",
  description:
    "Create hard or symbolic links with Linux `ln` semantics (`-s`, `-f`, `-P`, `-r`, `-v`). " +
    "Symbolic targets may be dangling; hard-link sources must exist.",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: { force?: boolean; noDereference?: boolean; verbose?: boolean; sources?: string[]; source?: string; symbolic?: boolean; relative?: boolean; destination: string; }) : Promise<ToolResult> {
    const sourcePaths: string[] = sourcesFrom(input);
    if (sourcePaths.length === 0) throw new FsError("ln needs sources: [...]", "invalid");
    const destTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(input.destination);
    let destIsDirectory: boolean = false;
    try {
      destIsDirectory = (await fs.lstat(destTarget.full)).isDirectory();
    } catch (error: unknown) {
      /* v8 ignore next 2 */
      if (!isMissing(error)) throw fromErrno(error, "access");
    }
    if (sourcePaths.length > 1 && !destIsDirectory) {
      throw new FsError("Multiple sources require an existing directory destination.", "not-directory");
    }

    const created: string[] = [];
    for (const requested of (((sourcePaths as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
      const link: string = destIsDirectory || sourcePaths.length > 1
        ? path.join(destTarget.full, path.basename(path.resolve(requested)))
        : destTarget.full;
      const linkTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(link);
      const entries: { target: ResolvedTarget; boundary: string; }[] = [{ target: linkTarget, boundary: path.dirname(linkTarget.full) }];

      let sourceFull: string | undefined;
      let targetText: string = requested;
      if (input.symbolic === true) {
        if (input.relative === true) {
          const sourceAbs: string = path.resolve(ctx.sandbox.root, requested);
          targetText = path.relative(path.dirname(linkTarget.full), sourceAbs);
        }
      } else {
        const source: ResolvedTarget = input.noDereference === true
          ? await ctx.sandbox.resolveExisting(requested)
          : await ctx.sandbox.resolveFollow(requested);
        sourceFull = source.full;
        targetText = source.full;
        entries.push({ target: source, boundary: path.dirname(source.full) });
      }
      await ctx.permission.assert(entries);

      if (input.force === true) {
        try {
          await fs.unlink(linkTarget.full);
        } catch (error: unknown) {
          /* v8 ignore next 2 */
          if (!isMissing(error)) throw fromErrno(error);
        }
      }
      try {
        if (input.symbolic === true) {
          await fs.symlink(targetText, linkTarget.full);
        } else {
          await fs.link(sourceFull as string, linkTarget.full);
        }
      } catch (error: unknown) {
        throw fromErrno(error);
      }
      created.push(link);
    }

    return textResult(
      input.verbose === true ? created.map((item: string) : string => `'${item}' created`).join("\n") : "",
      { created },
    );
  },
};
