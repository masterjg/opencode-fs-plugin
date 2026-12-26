import * as fs from 'node:fs';
import { type CheckedPath, checkPaths } from './mountpoint.js';
import { createHash, type Hash } from 'node:crypto';
import {
  type Ctx,
  type IO,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  schemaArray,
  schemaBoolean,
  schemaLiteral,
  schemaObject,
  schemaOptional,
  schemaString,
  schemaUnion,
} from '../core/schema-builder.js';
import { asBufferChunk } from '../core/stream.js';
import { filesFrom } from '../core/aliases.js';
import { FsError } from '../core/errors.js';
import { fsFailure } from './df.js';
import { mapLimit } from '../core/parallel.js';
import type { Ro } from '../core/readonly.js';
import { sinkTool } from '../core/tool-spec.js';
import type { Static } from '@sinclair/typebox';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    algorithm: schemaOptional(
      schemaUnion(
        [
          schemaLiteral('md5'),
          schemaLiteral('sha1'),
          schemaLiteral('sha256'),
          schemaLiteral('sha512'),
        ],
        { description: 'Hash algorithm. Default: sha256.' },
      ),
    ),
    files: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Files to hash. Omit to hash stdin.' }),
    ),
    path: schemaOptional(
      schemaString({ description: 'Alias for a single element of `files`.', minLength: ONE }),
    ),
    paths: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Alias for `files`.' }),
    ),
    tag: schemaOptional(schemaBoolean({ description: 'Use BSD-style tagged output (`--tag`).' })),
  },
  { additionalProperties: false },
);
type Algorithm = 'md5' | 'sha1' | 'sha256' | 'sha512';
const hashFile = async (algorithm: Algorithm, file: string): Promise<string> => {
  const hash: Hash = createHash(algorithm);
  const stream: fs.ReadStream = fs.createReadStream(file);
  for await (const chunk of stream) {
    hash.update(asBufferChunk(chunk));
  }
  return hash.digest('hex');
};
const checksumLine = async (algorithm: Algorithm, entry: Ro<CheckedPath>, tag: boolean): Promise<string> => {
  const digest: string = await hashFile(algorithm, entry.target.full);
  return tag ? `${algorithm.toUpperCase()} (${entry.requested}) = ${digest}` : `${digest}  ${entry.requested}`;
};
const hashStream = async (algorithm: Algorithm, stream: Ro<AsyncIterable<Buffer>>): Promise<string> => {
  const hash: Hash = createHash(algorithm);
  for await (const chunk of stream) {
    hash.update(chunk);
  }
  return hash.digest('hex');
};
export const hashTool: ToolSpec<Input> = sinkTool<Input>(
  'hash',
  'Compute file checksums like `sha256sum`/`md5sum` (`md5`, `sha1`, `sha256`, `sha512`). Hashes '
  + 'multiple files in parallel; omit files to hash stdin.',
  [
    inputSchema,
    async (ctx: Ctx, input: Ro<Input>, io: Ro<IO>): ToolPromise => {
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
        async (entry: Ro<CheckedPath>): Promise<string> => await checksumLine(
          algorithm,
          entry,
          input.tag ?? false,
        ).catch(fsFailure),
        ctx.signal,
      );
      return textResult(`${results.join('\n')}\n`, { algorithm, files });
    },
  ],
);
