/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { Stats } from "node:fs";
import { fromErrno } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TArray<TString>; quiet: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Array(Type.String({ minLength: 1 }), { minItems: 1, description: "Paths to test." }),
    quiet: Type.Optional(Type.Boolean({ description: "Print nothing; use the exit code (`-q`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const mountpointTool: ToolSpec<Input> = {
  name: "mountpoint",
  description:
    "Report whether paths are mount points by comparing device ids with their parent (`-q`).",
  schema: Schema,
  pipeable: false,
  mutates: false,
  async run(ctx: RunContext, input: { quiet?: boolean; paths: string[]; }) : Promise<ToolResult> {
    const targets: Array<{ requested: string; full: string; target: ResolvedTarget }> = [];
    for (const requested of (((input.paths as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
      const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
      targets.push({ requested, full: target.full, target });
    }
    await ctx.permission.assert(targets.map(({ target }: { requested: string; full: string; target: ResolvedTarget; }) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));

    const lines: string[] = [];
    let allMounted: boolean = true;
    for (const { requested, full } of (((targets as unknown as Iterable<{ requested: string; full: string; target: ResolvedTarget; }>) as unknown as Iterable<{ requested: string; full: string; target: ResolvedTarget; }>) as unknown as Iterable<{ requested: string; full: string; target: ResolvedTarget; }>)) {
      const mounted: boolean = await isMountPoint(full);
      allMounted &&= mounted;
      if (input.quiet !== true) lines.push(`${requested} is ${mounted ? "a" : "not a"} mountpoint`);
    }
    return textResult(
             lines.length > 0 ? `${lines.join("\n")}\n` : "",
             { mountpoints: allMounted },
             allMounted ? 0 : 1,
           );
  },
};

async function isMountPoint(full: string): Promise<boolean> {
  if (full === path.parse(full).root) return true;
  try {
    const [stats, parent]: [Stats, Stats] = await Promise.all([fs.stat(full), fs.stat(path.dirname(full))]);
    return stats.dev !== parent.dev;
  } catch (error: unknown) {
    /* v8 ignore next -- stat errors after resolution are rare */
    throw fromErrno(error);
  }
}
