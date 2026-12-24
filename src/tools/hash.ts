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
import { asBufferChunk } from '../core/stream.js';
import { decodeSchema } from '../core/json-schema.js';
import { filesFrom } from '../core/aliases.js';
import { FsError } from '../core/errors.js';
import { fsFailure } from './df.js';
import { mapLimit } from '../core/parallel.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { ZERO } from '../core/numbers.js';
type Input = InputSchemaInput;
type InputSchemaSpec = `
algorithm:l(md5|sha1|sha256|sha512)?
files:s[]?
path:s?
paths:s[]?
tag:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"algorithm":{"description":"Hash algorithm. \
Default: sha256.","anyOf":[{"const":"md5","type":"string"},{"const":"sha1","type":"string"},\
{"const":"sha256","type":"string"},{"const":"sha512","type":"string"}]},"files":{"description":"Files to \
hash. Omit to hash stdin.","type":"array","items":{"minLength":1,"type":"string"}},\
"path":{"description":"Alias for a single element of \`files\`.","minLength":1,"type":"string"},\
"paths":{"description":"Alias for \`files\`.","type":"array","items":{"minLength":1,"type":"string"}},\
"tag":{"description":"Use BSD-style tagged output (\`--tag\`).","type":"boolean"}}}
`);
type Algorithm = 'md5' | 'sha1' | 'sha256' | 'sha512';
const hashFile = async (algorithm: Algorithm, file: string): Promise<string> => {
  const hash: Hash = createHash(algorithm);
  const stream: fs.ReadStream = fs.createReadStream(file);
  for await (const chunk of stream) {
    hash.update(asBufferChunk(chunk));
  }
  return mk(hash.digest('hex'), /ms4/u);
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
const HASH_META: string = `
{"description":"Compute file checksums like \`sha256sum\`/\`md5sum\` (\`md5\`, \`sha1\`, \`sha256\`, \
\`sha512\`). Hashes multiple files in parallel; omit files to hash stdin.","mutates":false,"name":"hash",\
"pipeable":"sink"}
`;
export const hashTool: ToolSpec<Input> = toolSpec<Input>(HASH_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>, io: Ro<IO>): ToolPromise => {
    const algorithm: Algorithm = input.algorithm ?? 'sha256';
    const files: string[] | undefined = filesFrom(input);
    if (typeof files === 'undefined' || files.length === ZERO) {
      if (typeof io.stdin === 'undefined') {
        throw mk(new FsError('hash needs files: [...] or stdin.', 'invalid'), /m11z/u);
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
]);
