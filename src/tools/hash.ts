/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TLiteral, TObject, TOptional, TString, TUnion } from "@sinclair/typebox";
import * as fs from "node:fs";
import { createHash } from "node:crypto";
import type { Hash } from "node:crypto";
import { filesFrom } from "../core/aliases.js";
import { FsError, fromErrno } from "../core/errors.js";
import { mapLimit } from "../core/parallel.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ files: TOptional<TArray<TString>>; paths: TOptional<TArray<TString>>; path: TOptional<TString>; algorithm: TOptional<TUnion<[TLiteral<"md5">, TLiteral<"sha1">, TLiteral<"sha256">, TLiteral<"sha512">]>>; tag: TOptional<TBoolean>; }> = Type.Object(
  {
    files: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to hash. Omit to hash stdin." })),
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Alias for `files`." })),
    path: Type.Optional(Type.String({ minLength: 1, description: "Alias for a single element of `files`." })),
    algorithm: Type.Optional(
      Type.Union(
        [
          Type.Literal("md5"),
          Type.Literal("sha1"),
          Type.Literal("sha256"),
          Type.Literal("sha512"),
        ],
        { description: "Hash algorithm. Default: sha256." },
      ),
    ),
    tag: Type.Optional(Type.Boolean({ description: "Use BSD-style tagged output (`--tag`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const hashTool: ToolSpec<Input> = {
  name: "hash",
  description:
    "Compute file checksums like `sha256sum`/`md5sum` (`md5`, `sha1`, `sha256`, `sha512`). " +
    "Hashes multiple files in parallel; omit files to hash stdin.",
  schema: Schema,
  pipeable: "sink",
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; path?: string; algorithm?: "sha256" | "md5" | "sha1" | "sha512"; files?: string[]; tag?: boolean; }, io: IO) : Promise<ToolResult> {
    const algorithm: "md5" | "sha1" | "sha256" | "sha512" = input.algorithm ?? "sha256";
    const files: string[] | undefined = filesFrom(input);
    if (files === undefined || files.length === 0) {
      if (io.stdin === undefined) throw new FsError("hash needs files: [...] or stdin.", "invalid");
      const hash: string = await hashStream(algorithm, io.stdin);
      return textResult(`${hash}  -\n`, { algorithm, stdin: true });
    }

    const targets: Array<{ requested: string; target: ResolvedTarget }> = [];
    for (const requested of (((files as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
      const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
      targets.push({ requested, target });
    }
    await ctx.permission.assert(targets.map(({ target }: { requested: string; target: ResolvedTarget; }) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));

    const results: string[] = await mapLimit(
      targets,
      ctx.concurrency,
      async ({ requested, target }: { requested: string; target: ResolvedTarget; }) : Promise<string> => {
        try {
          const hash: string = await hashFile(algorithm, target.full);
          return input.tag === true
            ? `${algorithm.toUpperCase()} (${requested}) = ${hash}`
            : `${hash}  ${requested}`;
        } catch (error: unknown) {
          throw fromErrno(error);
        }
      },
      ctx.signal,
    );
    return textResult(results.join("\n") + "\n", { algorithm, files });
  },
};

async function hashFile(algorithm: string, file: string): Promise<string> {
  const hash: Hash = createHash(algorithm);
  const stream: fs.ReadStream = fs.createReadStream(file);
  for await (const chunk of stream) hash.update(chunk as Buffer);
  return hash.digest("hex");
}

async function hashStream(algorithm: string, stream: AsyncIterable<Buffer>): Promise<string> {
  const hash: Hash = createHash(algorithm);
  for await (const chunk of (((stream as unknown as AsyncIterable<Buffer<ArrayBufferLike>>) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>)) hash.update(chunk);
  return hash.digest("hex");
}
