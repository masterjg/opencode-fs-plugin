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
{"additionalProperties":false,"type":"object","required":["url"],"properties":{"body":{"description":"Raw \
request body text.","type":"string"},"checksum":{"description":"Expected checksum as \
\`<md5|sha1|sha256|sha512>:<hex>\`; bare hex means sha256.","type":"string"},\
"failOnError":{"description":"Treat HTTP 4xx/5xx as an error. Default: true.","type":"boolean"},\
"followRedirects":{"description":"Follow 3xx redirects. Default: true.","type":"boolean"},\
"headers":{"description":"Request headers.","type":"object",\
"patternProperties":{"^(.*)$":{"type":"string"}}},"json":{"description":"JSON request body; sets \
content-type: application/json."},"maxBytes":{"description":"Maximum response body bytes. Default: \
unlimited.","minimum":1,"type":"integer"},"maxRedirects":{"description":"Maximum redirects. Default: 10.",\
"maximum":20,"minimum":0,"type":"integer"},"method":{"description":"HTTP method. Default: GET.",\
"anyOf":[{"const":"GET","type":"string"},{"const":"POST","type":"string"},{"const":"PUT","type":"string"},\
{"const":"PATCH","type":"string"},{"const":"DELETE","type":"string"},{"const":"HEAD","type":"string"}]},\
"output":{"description":"Download the response body here, streamed to a temp file then renamed.",\
"type":"string"},"timeoutMs":{"description":"Total request timeout. Default: 30000.","maximum":600000,\
"minimum":100,"type":"integer"},"url":{"description":"Absolute http:// or https:// URL.","minLength":1,\
"type":"string"}}}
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
