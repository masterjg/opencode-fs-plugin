import { errorMessage, type FsError } from '../core/errors.js';
import {
  ONE,
  TWENTY,
  ZERO,
} from '../core/numbers.js';
import type {
  Static,
  TBoolean,
  TInteger,
  TLiteral,
  TObject,
  TOptional,
  TRecord,
  TString,
  TUnion,
  TUnknown,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import type { RunContext } from '../core/types.js';
import { timeoutMsField } from '../core/schema-fields.js';
import { typebox } from '../core/typebox.js';
const METHODS = <const>[
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
];
export type Method = typeof METHODS[number];
export type Algorithm = 'md5' | 'sha1' | 'sha256' | 'sha512';
export type ErrorMapper = (error: unknown) => FsError;
export const inputSchema: TObject<{
  body: TOptional<TString>;
  checksum: TOptional<TString>;
  failOnError: TOptional<TBoolean>;
  followRedirects: TOptional<TBoolean>;
  headers: TOptional<TRecord<TString, TString>>;
  json: TOptional<TUnknown>;
  maxBytes: TOptional<TInteger>;
  maxRedirects: TOptional<TInteger>;
  method: TOptional<TUnion<TLiteral<Method>[]>>;
  output: TOptional<TString>;
  timeoutMs: TOptional<TInteger>;
  url: TString;
}> = typebox.object(
  {
    body: typebox.optional(typebox.string({ description: 'Raw request body text.' })),
    checksum: typebox.optional(
      typebox.string({ description: 'Expected checksum as `<md5|sha1|sha256|sha512>:<hex>`; bare hex means sha256.' }),
    ),
    failOnError: typebox.optional(typebox.boolean({ description: 'Treat HTTP 4xx/5xx as an error. Default: true.' })),
    followRedirects: typebox.optional(typebox.boolean({ description: 'Follow 3xx redirects. Default: true.' })),
    headers: typebox.optional(typebox.record(
      typebox.string(),
      typebox.string(),
      { description: 'Request headers.' },
    )),
    json: typebox.optional(typebox.unknown({ description: 'JSON request body; sets content-type: application/json.' })),
    maxBytes: typebox.optional(
      typebox.integer({ description: 'Maximum response body bytes. Default: unlimited.', minimum: ONE }),
    ),
    maxRedirects: typebox.optional(
      typebox.integer({
        description: 'Maximum redirects. Default: 10.',
        maximum: TWENTY,
        minimum: ZERO,
      }),
    ),
    method: typebox.optional(
      typebox.union(
        METHODS.map((method: Method): TLiteral<Method> => typebox.literal(method)),
        { description: 'HTTP method. Default: GET.' },
      ),
    ),
    output: typebox.optional(
      typebox.string({ description: 'Download the response body here, streamed to a temp file then renamed.' }),
    ),
    timeoutMs: timeoutMsField('Total request timeout. Default: 30000.'),
    url: typebox.string({ description: 'Absolute http:// or https:// URL.', minLength: ONE }),
  },
  { additionalProperties: false },
);

/** Default total request timeout in milliseconds. */
export const DEFAULT_TIMEOUT_MS: number = 30_000;
export interface Checksum {
  algorithm: Algorithm;
  digest: string;
}
export interface Digests {
  checksum: string | undefined;
  sha256: string;
}
export interface Hashers {
  digests: () => Digests;
  update: (chunk: DeepReadonly<Buffer>) => void;
}
export interface Metadata {
  headers: Record<string, string>;
  method: Method;
  output: string | null;
  status: number;
  statusText: string;
  url: string;
}
export interface PreparedRequest {
  body: string | undefined;
  headers: Record<string, string>;
  method: Method;
}
export interface Collected extends Digests {
  body: Buffer;
}
export interface Downloaded extends Collected {
  bytes: number;
}
export interface WriteHandle {
  write: (
    buffer: DeepReadonly<Buffer>,
    offset: number,
    length: number,
  ) => Promise<{ bytesWritten: number }>;
}
export interface RequestOptions {
  body?: string;
  followRedirects: boolean;
  headers: Record<string, string>;
  mapError: ErrorMapper;
  maxRedirects: number;
  method: string;
  signal: AbortSignal;
}
export interface RequestResult {
  finalUrl: string;
  response: Response;
}
export interface RedirectState {
  body: string | undefined;
  headers: Record<string, string>;
  method: string;
  next: URL;
}
export interface RequestCursor {
  readonly body: string | undefined;
  readonly current: URL;
  readonly headers: Record<string, string>;
  readonly method: string;
  readonly redirects: number;
}
export interface StatusCheck {
  readonly finalUrl: string;
  readonly input: Input;
  readonly mapError: ErrorMapper;
  readonly response: Response;
}
export interface Delivery {
  readonly ctx: RunContext;
  readonly finalUrl: string;
  readonly input: Input;
  readonly mapError: ErrorMapper;
  readonly method: Method;
  readonly response: Response;
}
export interface DownloadPlan {
  readonly checksum: Checksum | undefined;
  readonly full: string;
  readonly reader: BodyReader;
}

/** A response body read with its error mapper and optional byte cap. */
export interface BodyReader {
  readonly mapError: ErrorMapper;
  readonly maxBytes: number | undefined;
  readonly response: Response;
}
export type Input = Static<typeof inputSchema>;

/** Headers that are safe to resend to a different origin on a redirect. */
export const SAFE_CROSS_ORIGIN_HEADERS: ReadonlySet<string> = new Set([
  'accept',
  'accept-language',
  'cache-control',
  'pragma',
  'range',
  'user-agent',
]);

/** Response bytes inspected in an HTTP error message. */
export const SNIPPET_BYTES: number = 4096;

/** A permission assertion failed; the outer mapper rethrows the original. */
export class PermissionDenied extends Error {
  public readonly original: unknown;

  /** @param original - */
  public constructor(original: unknown) {
    super(errorMessage(original));
    this.name = 'PermissionDenied';
    this.original = original;
  }
}

/** Runs one permission assertion, wrapping a denial so the outer fetch/stream error mapper can rethrow the original instead of an ordinary `io` error. @param assert - @returns */
export const guardedPermission = async function guardedPermission(assert: () => Promise<void>): Promise<void> {
  try {
    await assert();
  } catch (error: unknown) {
    throw new PermissionDenied(error);
  }
};
