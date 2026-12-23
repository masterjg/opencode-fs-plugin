import * as fs from 'node:fs';
import { type CheckedPath, checkPaths } from './mountpoint.js';
import {
  closedObject,
  flagField,
  readTool,
} from './cp.js';
import { createHash, type Hash } from 'node:crypto';
import { fsFailure, literalOf } from './df.js';
import {
  type IO,
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { ONE, ZERO } from '../core/numbers.js';
import type {
  Static,
  TArray,
  TBoolean,
  TLiteral,
  TObject,
  TOptional,
  TString,
  TUnion,
} from '@sinclair/typebox';
import { asBufferChunk } from '../core/stream.js';
import type { DeepReadonly } from '../core/readonly.js';
import { filesFrom } from '../core/aliases.js';
import { FsError } from '../core/errors.js';
import { mapLimit } from '../core/parallel.js';
import { typebox } from '../core/typebox.js';
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{
  algorithm: TOptional<TUnion<[
    TLiteral<'md5'>,
    TLiteral<'sha1'>,
    TLiteral<'sha256'>,
    TLiteral<'sha512'>,
  ]>>;
  files: TOptional<TArray<TString>>;
  path: TOptional<TString>;
  paths: TOptional<TArray<TString>>;
  tag: TOptional<TBoolean>;
}> = closedObject({
  algorithm: typebox.optional(
    typebox.union([
      literalOf('md5'),
      literalOf('sha1'),
      literalOf('sha256'),
      literalOf('sha512'),
    ], {
      description: 'Hash algorithm. Default: sha256.',
    }),
  ),
  files: typebox.optional(
    typebox.array(typebox.string({ minLength: ONE }), { description: 'Files to hash. Omit to hash stdin.' }),
  ),
  path: typebox.optional(typebox.string({ description: 'Alias for a single element of `files`.', minLength: ONE })),
  paths: typebox.optional(typebox.array(typebox.string({ minLength: ONE }), { description: 'Alias for `files`.' })),
  tag: flagField('Use BSD-style tagged output (`--tag`).'),
});

/** Accepted checksum algorithms. */
type Algorithm = 'md5' | 'sha1' | 'sha256' | 'sha512';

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
  for await (const chunk of stream) {
    hash.update(asBufferChunk(chunk));
  }
  return hash.digest('hex');
};

/**
 * Hashes one resolved file and renders its checksum line.
 *
 * @param algorithm - Checksum algorithm.
 * @param entry - Resolved file.
 * @param tag - Whether to use BSD-style tagged output.
 * @returns The rendered checksum line.
 */
const checksumLine = async (algorithm: Algorithm, entry: DeepReadonly<CheckedPath>, tag: boolean): Promise<string> => {
  const digest: string = await hashFile(algorithm, entry.target.full);
  return tag ? `${algorithm.toUpperCase()} (${entry.requested}) = ${digest}` : `${digest}  ${entry.requested}`;
};

/**
 * Hashes a byte stream.
 *
 * @param algorithm - Checksum algorithm.
 * @param stream - Bytes to hash.
 * @returns The lower-case hex digest.
 */
const hashStream = async (algorithm: Algorithm, stream: DeepReadonly<AsyncIterable<Buffer>>): Promise<string> => {
  const hash: Hash = createHash(algorithm);
  for await (const chunk of stream) {
    hash.update(chunk);
  }
  return hash.digest('hex');
};
export const hashTool: ToolSpec<Input> = {
  ...readTool<Input>(
    'hash',
    'Compute file checksums like `sha256sum`/`md5sum` (`md5`, `sha1`, `sha256`, `sha512`). Hashes multiple files in parallel; omit files to hash stdin.',
    inputSchema,
    async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>, io: DeepReadonly<IO>): Promise<ToolResult> => {
      const algorithm: Algorithm = input.algorithm ?? 'sha256';
      const files: string[] | undefined = filesFrom(input);
      if (typeof files === 'undefined' || files.length === ZERO) {
        if (typeof io.stdin === 'undefined') {
          throw new FsError('hash needs files: [...] or stdin.', 'invalid');
        }
        const digest: string = await hashStream(algorithm, io.stdin);
        return textResult(`${digest}  -\n`, { algorithm, stdin: true });
      }
      const targets: CheckedPath[] = await checkPaths(
        ctx,
        files,
        true,
      );
      const results: string[] = await mapLimit(
        targets,
        ctx.concurrency,
        async (entry: DeepReadonly<CheckedPath>): Promise<string> =>
          await checksumLine(
            algorithm,
            entry,
            input.tag ?? false,
          ).catch(fsFailure),
        ctx.signal,
      );
      return textResult(`${results.join('\n')}\n`, { algorithm, files });
    },
  ),
  pipeable: 'sink',
};
