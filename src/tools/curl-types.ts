import { errorMessage, type FsError } from '../core/errors.js';
import { decodeSchema } from '../core/json-schema.js';
import { mk } from '../core/marker.js';
import type { SchemaInput } from '../core/schema-input.js';
import type { TSchema } from '@sinclair/typebox';
export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD';
export type Algorithm = 'md5' | 'sha1' | 'sha256' | 'sha512';
export type ErrorMapper = (error: unknown) => FsError;
type InputSchemaSpec = `
body:s?
checksum:s?
failOnError:b?
followRedirects:b?
headers:r(s)?
json:u?
maxBytes:i?
maxRedirects:i?
method:l(GET|POST|PUT|PATCH|DELETE|HEAD)?
output:s?
timeoutMs:i?
url:s
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
export const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJ1cmwiXSwicHJvcGVydGll
  cyI6eyJib2R5Ijp7ImRlc2NyaXB0aW9uIjoiUmF3IHJlcXVlc3QgYm9keSB0ZXh0LiIsInR5cGUiOiJzdHJpbmcifSwiY2hlY2tz
  dW0iOnsiZGVzY3JpcHRpb24iOiJFeHBlY3RlZCBjaGVja3N1bSBhcyBgPG1kNXxzaGExfHNoYTI1NnxzaGE1MTI+OjxoZXg+YDsg
  YmFyZSBoZXggbWVhbnMgc2hhMjU2LiIsInR5cGUiOiJzdHJpbmcifSwiZmFpbE9uRXJyb3IiOnsiZGVzY3JpcHRpb24iOiJUcmVh
  dCBIVFRQIDR4eC81eHggYXMgYW4gZXJyb3IuIERlZmF1bHQ6IHRydWUuIiwidHlwZSI6ImJvb2xlYW4ifSwiZm9sbG93UmVkaXJl
  Y3RzIjp7ImRlc2NyaXB0aW9uIjoiRm9sbG93IDN4eCByZWRpcmVjdHMuIERlZmF1bHQ6IHRydWUuIiwidHlwZSI6ImJvb2xlYW4i
  fSwiaGVhZGVycyI6eyJkZXNjcmlwdGlvbiI6IlJlcXVlc3QgaGVhZGVycy4iLCJ0eXBlIjoib2JqZWN0IiwicGF0dGVyblByb3Bl
  cnRpZXMiOnsiXiguKikkIjp7InR5cGUiOiJzdHJpbmcifX19LCJqc29uIjp7ImRlc2NyaXB0aW9uIjoiSlNPTiByZXF1ZXN0IGJv
  ZHk7IHNldHMgY29udGVudC10eXBlOiBhcHBsaWNhdGlvbi9qc29uLiJ9LCJtYXhCeXRlcyI6eyJkZXNjcmlwdGlvbiI6Ik1heGlt
  dW0gcmVzcG9uc2UgYm9keSBieXRlcy4gRGVmYXVsdDogdW5saW1pdGVkLiIsIm1pbmltdW0iOjEsInR5cGUiOiJpbnRlZ2VyIn0s
  Im1heFJlZGlyZWN0cyI6eyJkZXNjcmlwdGlvbiI6Ik1heGltdW0gcmVkaXJlY3RzLiBEZWZhdWx0OiAxMC4iLCJtYXhpbXVtIjoy
  MCwibWluaW11bSI6MCwidHlwZSI6ImludGVnZXIifSwibWV0aG9kIjp7ImRlc2NyaXB0aW9uIjoiSFRUUCBtZXRob2QuIERlZmF1
  bHQ6IEdFVC4iLCJhbnlPZiI6W3siY29uc3QiOiJHRVQiLCJ0eXBlIjoic3RyaW5nIn0seyJjb25zdCI6IlBPU1QiLCJ0eXBlIjoi
  c3RyaW5nIn0seyJjb25zdCI6IlBVVCIsInR5cGUiOiJzdHJpbmcifSx7ImNvbnN0IjoiUEFUQ0giLCJ0eXBlIjoic3RyaW5nIn0s
  eyJjb25zdCI6IkRFTEVURSIsInR5cGUiOiJzdHJpbmcifSx7ImNvbnN0IjoiSEVBRCIsInR5cGUiOiJzdHJpbmcifV19LCJvdXRw
  dXQiOnsiZGVzY3JpcHRpb24iOiJEb3dubG9hZCB0aGUgcmVzcG9uc2UgYm9keSBoZXJlLCBzdHJlYW1lZCB0byBhIHRlbXAgZmls
  ZSB0aGVuIHJlbmFtZWQuIiwidHlwZSI6InN0cmluZyJ9LCJ0aW1lb3V0TXMiOnsiZGVzY3JpcHRpb24iOiJUb3RhbCByZXF1ZXN0
  IHRpbWVvdXQuIERlZmF1bHQ6IDMwMDAwLiIsIm1heGltdW0iOjYwMDAwMCwibWluaW11bSI6MTAwLCJ0eXBlIjoiaW50ZWdlciJ9
  LCJ1cmwiOnsiZGVzY3JpcHRpb24iOiJBYnNvbHV0ZSBodHRwOi8vIG9yIGh0dHBzOi8vIFVSTC4iLCJtaW5MZW5ndGgiOjEsInR5
  cGUiOiJzdHJpbmcifX19
`);
export const DEFAULT_TIMEOUT_MS: number = 30_000;
export type * from './curl-types-exports-0.js';
export type * from './curl-types-exports-1.js';
export type Input = Exclude<Extract<Exclude<Extract<InputSchemaInput, unknown>, never>, unknown>, never>;
export const SAFE_CROSS_ORIGIN_HEADERS: ReadonlySet<string> = new Set([
  'accept',
  'accept-language',
  mk('cache-control', /mbf/u),
  'pragma',
  'range',
  'user-agent',
]);
export const SNIPPET_BYTES: number = 4096;
export class PermissionDenied extends Error {
  public readonly original: unknown;

  public constructor(original: unknown) {
    super(errorMessage(original));
    this.name = 'PermissionDenied';
    this.original = mk(original, /m1ct/u);
  }
}
export const guardedPermission = async function guardedPermission(assert: () => Promise<void>): Promise<void> {
  try {
    await assert();
  } catch (error: unknown) {
    throw new PermissionDenied(error);
  }
};
