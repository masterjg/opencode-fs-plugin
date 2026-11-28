/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import { fromErrno } from "../core/errors.js";
import { mapLimit } from "../core/parallel.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; }> = Type.Object(
  {
    paths: Type.Optional(
      Type.Array(Type.String({ minLength: 1 }), { description: "Files or directories to fsync. Default: ['.']." }),
    ),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const syncTool: ToolSpec<Input> = {
  name: "sync",
  description:
    "Flush file or directory data to disk with fsync. Defaults to the project root; Node has no global sync syscall.",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: { paths?: string[]; }) : Promise<ToolResult> {
    const targets: Array<{ requested: string; full: string; target: ResolvedTarget }> = [];
    for (const requested of (((input.paths ?? ["."] as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
      const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
      targets.push({ requested, full: target.full, target });
    }
    await ctx.permission.assert(targets.map(({ target }: { requested: string; full: string; target: ResolvedTarget; }) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
    await mapLimit(
            targets,
            ctx.concurrency,
            async ({ full }: { requested: string; full: string; target: ResolvedTarget; }) : Promise<void> => {
      let handle: Awaited<ReturnType<typeof fs.open>> | undefined;
      try {
        handle = await fs.open(full, "r");
        await handle.sync();
      } catch (error: unknown) {
        /* v8 ignore next -- fsync errors are environment-dependent */
        throw fromErrno(error);
      } finally {
        await handle?.close();
      }
    },
            ctx.signal,
          );
    return textResult("", { synced: targets.length });
  },
};
