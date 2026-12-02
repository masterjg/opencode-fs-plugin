import { Type } from "@sinclair/typebox";
import type { Static, TArray, TBoolean, TLiteral, TObject, TOptional, TString, TUnion } from "@sinclair/typebox";
import * as fs from "node:fs";
import { createHash } from "node:crypto";
import type { Hash } from "node:crypto";
import { filesFrom } from "../core/aliases.js";
import { FsError } from "../core/errors.js";
import { mapLimit } from "../core/parallel.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import { closedObject, flagField, readTool } from "./cp.js";
import { fsFailure, literalOf } from "./df.js";
import { checkPaths, type CheckedPath } from "./mountpoint.js";

type Input = Static<typeof Schema>;

const Schema: TObject<{ files: TOptional<TArray<TString>>; paths: TOptional<TArray<TString>>; path: TOptional<TString>; algorithm: TOptional<TUnion<[TLiteral<"md5">, TLiteral<"sha1">, TLiteral<"sha256">, TLiteral<"sha512">]>>; tag: TOptional<TBoolean>; }> = closedObject({ files: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to hash. Omit to hash stdin." })), paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Alias for `files`." })), path: Type.Optional(Type.String({ minLength: 1, description: "Alias for a single element of `files`." })), algorithm: Type.Optional(Type.Union([literalOf("md5"), literalOf("sha1"), literalOf("sha256"), literalOf("sha512")], { description: "Hash algorithm. Default: sha256." })), tag: flagField("Use BSD-style tagged output (`--tag`).") });
export const hashTool: ToolSpec<Input> = { ...readTool<Input>("hash", "Compute file checksums like `sha256sum`/`md5sum` (`md5`, `sha1`, `sha256`, `sha512`). Hashes multiple files in parallel; omit files to hash stdin.", Schema, async (ctx: RunContext, input: Input, io: IO): Promise<ToolResult> => {
  const algorithm: Algorithm = input.algorithm ?? "sha256";
  const files: string[] | undefined = filesFrom(input);
  if (files === undefined || files.length === 0) {
    if (io.stdin === undefined) throw new FsError("hash needs files: [...] or stdin.", "invalid");
    const digest: string = await hashStream(algorithm, io.stdin);
    return textResult(`${digest}  -\n`, { algorithm, stdin: true });
  }

  const targets: CheckedPath[] = await checkPaths(ctx, files, true);
  const results: string[] = await mapLimit(
    targets,
    ctx.concurrency,
    async (entry: CheckedPath): Promise<string> => await checksumLine(algorithm, entry, input.tag === true).catch(fsFailure),
    ctx.signal,
  );
  return textResult(`${results.join("\n")}\n`, { algorithm, files });
}), pipeable: "sink" };

/** Accepted checksum algorithms. */
type Algorithm = "md5" | "sha1" | "sha256" | "sha512";

/**
 * Hashes one resolved file and renders its checksum line.
 *
 * @param algorithm - Checksum algorithm.
 * @param entry - Resolved file.
 * @param tag - Whether to use BSD-style tagged output.
 * @returns The rendered checksum line.
 */
const checksumLine = async (algorithm: Algorithm, entry: CheckedPath, tag: boolean): Promise<string> => {
  const digest: string = await hashFile(algorithm, entry.target.full);
  return tag ? `${algorithm.toUpperCase()} (${entry.requested}) = ${digest}` : `${digest}  ${entry.requested}`;
};

/**
 * Hashes one file as a stream.
 *
 * @param algorithm - Checksum algorithm.
 * @param file - Resolved absolute path.
 * @returns The lower-case hex digest.
 */
const hashFile = async (algorithm: Algorithm, file: string): Promise<string> => {
  const hash: Hash = createHash(algorithm);
  const stream: fs.ReadStream = fs.createReadStream(file);
  for await (const chunk of stream) hash.update(chunk as Buffer);
  return hash.digest("hex");
};

/**
 * Hashes a byte stream.
 *
 * @param algorithm - Checksum algorithm.
 * @param stream - Bytes to hash.
 * @returns The lower-case hex digest.
 */
const hashStream = async (algorithm: Algorithm, stream: AsyncIterable<Buffer>): Promise<string> => {
  const hash: Hash = createHash(algorithm);
  for await (const chunk of stream) hash.update(chunk);
  return hash.digest("hex");
};
