import { errorMessage, type FsError } from '../core/errors.js';
import {
  HUNDRED,
  NUMBER_600000,
  ONE,
  TWENTY,
  ZERO,
} from '../core/numbers.js';
import {
  schemaBoolean,
  schemaInteger,
  schemaLiteral,
  schemaObject,
  schemaOptional,
  schemaRecord,
  schemaString,
  schemaUnion,
  schemaUnknown,
} from '../core/schema-builder.js';
import type { Static } from '@sinclair/typebox';

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD';
export type Algorithm = 'md5' | 'sha1' | 'sha256' | 'sha512';
export type ErrorMapper = (error: unknown) => FsError;
export type Input = Static<typeof inputSchema>;
export const inputSchema = schemaObject(
  {
    body: schemaOptional(schemaString({ description: 'Raw request body text.' })),
    checksum: schemaOptional(
      schemaString(
        { description: 'Expected checksum as `<md5|sha1|sha256|sha512>:<hex>`; bare hex means sha256.' },
      ),
    ),
    failOnError: schemaOptional(
      schemaBoolean({ description: 'Treat HTTP 4xx/5xx as an error. Default: true.' }),
    ),
    followRedirects: schemaOptional(schemaBoolean({ description: 'Follow 3xx redirects. Default: true.' })),
    headers: schemaOptional(schemaRecord(
      '^(.*)$',
      schemaString(),
      { description: 'Request headers.' },
    )),
    json: schemaOptional(
      schemaUnknown({ description: 'JSON request body; sets content-type: application/json.' }),
    ),
    maxBytes: schemaOptional(
      schemaInteger({ description: 'Maximum response body bytes. Default: unlimited.', minimum: ONE }),
    ),
    maxRedirects: schemaOptional(
      schemaInteger(
        {
          description: 'Maximum redirects. Default: 10.',
          maximum: TWENTY,
          minimum: ZERO,
        },
      ),
    ),
    method: schemaOptional(
      schemaUnion(
        [
          schemaLiteral('GET'),
          schemaLiteral('POST'),
          schemaLiteral('PUT'),
          schemaLiteral('PATCH'),
          schemaLiteral('DELETE'),
          schemaLiteral('HEAD'),
        ],
        { description: 'HTTP method. Default: GET.' },
      ),
    ),
    output: schemaOptional(
      schemaString({ description: 'Download the response body here, streamed to a temp file then renamed.' }),
    ),
    timeoutMs: schemaOptional(
      schemaInteger(
        {
          description: 'Total request timeout. Default: 30000.',
          maximum: NUMBER_600000,
          minimum: HUNDRED,
        },
      ),
    ),
    url: schemaString({ description: 'Absolute http:// or https:// URL.', minLength: ONE }),
  },
  { additionalProperties: false },
);
export const DEFAULT_TIMEOUT_MS: number = 30_000;
export type * from './curl-types-exports-0.js';
export type * from './curl-types-exports-1.js';

export const SAFE_CROSS_ORIGIN_HEADERS: ReadonlySet<string> = new Set([
  'accept',
  'accept-language',
  'cache-control',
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
    this.original = original;
  }
}
export const guardedPermission = async function guardedPermission(assert: () => Promise<void>): Promise<void> {
  try {
    await assert();
  } catch (error: unknown) {
    throw new PermissionDenied(error);
  }
};
