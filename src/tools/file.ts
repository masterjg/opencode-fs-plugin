/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import { fromErrno } from "../core/errors.js";
import { detectFileType } from "../core/magic.js";
import { mapLimit } from "../core/parallel.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { FileType } from "../core/magic.js";

const Schema: TObject<{ paths: TArray<TString>; mime: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Array(Type.String({ minLength: 1 }), {
      minItems: 1,
      description: "Files to inspect.",
    }),
    mime: Type.Optional(Type.Boolean({ description: "Print MIME types instead of descriptions." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const fileTool: ToolSpec<Input> = {
  name: "file",
  description:
    "Identify file types by content magic (ELF, images, archives, compression, SQLite, wasm, text, data).",
  schema: Schema,
  pipeable: false,
  mutates: false,
  async run(ctx: RunContext, input: { mime?: boolean; paths: string[]; }) : Promise<ToolResult> {
    const targets: Array<{ requested: string; full: string; target: ResolvedTarget }> = [];
    for (const requested of (((input.paths as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
      const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
      targets.push({ requested, full: target.full, target });
    }
    await ctx.permission.assert(targets.map(({ target }: { requested: string; full: string; target: ResolvedTarget; }) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));

    const lines: string[] = await mapLimit(
                                    targets,
                                    ctx.concurrency,
                                    async ({ requested, full }: { requested: string; full: string; target: ResolvedTarget; }) : Promise<string> => {
      const sample: Buffer<ArrayBufferLike> = await readSample(full);
      const type: FileType = detectFileType(sample);
      return `${requested}: ${input.mime === true ? type.mime : type.description}`;
    },
                                    ctx.signal,
                                  );
    return textResult(`${lines.join("\n")}\n`, { files: lines.length });
  },
};

async function readSample(full: string): Promise<Buffer> {
  let handle: Awaited<ReturnType<typeof fs.open>> | undefined;
  try {
    handle = await fs.open(full, "r");
    const buffer: Buffer<ArrayBuffer> = Buffer.alloc(1024);
    const { bytesRead }: fs.FileReadResult<Buffer<ArrayBuffer>> = await handle.read(
                                                                          buffer,
                                                                          0,
                                                                          buffer.length,
                                                                          0,
                                                                        );
    return buffer.subarray(0, bytesRead);
  } catch (error: unknown) {
    throw fromErrno(error);
  } finally {
    await handle?.close();
  }
}
