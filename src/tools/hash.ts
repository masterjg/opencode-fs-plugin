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
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImFsZ29yaXRobSI6eyJk
  ZXNjcmlwdGlvbiI6Ikhhc2ggYWxnb3JpdGhtLiBEZWZhdWx0OiBzaGEyNTYuIiwiYW55T2YiOlt7ImNvbnN0IjoibWQ1IiwidHlw
  ZSI6InN0cmluZyJ9LHsiY29uc3QiOiJzaGExIiwidHlwZSI6InN0cmluZyJ9LHsiY29uc3QiOiJzaGEyNTYiLCJ0eXBlIjoic3Ry
  aW5nIn0seyJjb25zdCI6InNoYTUxMiIsInR5cGUiOiJzdHJpbmcifV19LCJmaWxlcyI6eyJkZXNjcmlwdGlvbiI6IkZpbGVzIHRv
  IGhhc2guIE9taXQgdG8gaGFzaCBzdGRpbi4iLCJ0eXBlIjoiYXJyYXkiLCJpdGVtcyI6eyJtaW5MZW5ndGgiOjEsInR5cGUiOiJz
  dHJpbmcifX0sInBhdGgiOnsiZGVzY3JpcHRpb24iOiJBbGlhcyBmb3IgYSBzaW5nbGUgZWxlbWVudCBvZiBgZmlsZXNgLiIsIm1p
  bkxlbmd0aCI6MSwidHlwZSI6InN0cmluZyJ9LCJwYXRocyI6eyJkZXNjcmlwdGlvbiI6IkFsaWFzIGZvciBgZmlsZXNgLiIsInR5
  cGUiOiJhcnJheSIsIml0ZW1zIjp7Im1pbkxlbmd0aCI6MSwidHlwZSI6InN0cmluZyJ9fSwidGFnIjp7ImRlc2NyaXB0aW9uIjoi
  VXNlIEJTRC1zdHlsZSB0YWdnZWQgb3V0cHV0IChgLS10YWdgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9fX0=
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
  eyJkZXNjcmlwdGlvbiI6IkNvbXB1dGUgZmlsZSBjaGVja3N1bXMgbGlrZSBgc2hhMjU2c3VtYC9gbWQ1c3VtYCAoYG1kNWAsIGBz
  aGExYCwgYHNoYTI1NmAsIGBzaGE1MTJgKS4gSGFzaGVzIG11bHRpcGxlIGZpbGVzIGluIHBhcmFsbGVsOyBvbWl0IGZpbGVzIHRv
  IGhhc2ggc3RkaW4uIiwibXV0YXRlcyI6ZmFsc2UsIm5hbWUiOiJoYXNoIiwicGlwZWFibGUiOiJzaW5rIn0=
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
