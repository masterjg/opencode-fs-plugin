import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const HUNDRED = 100;
const MAX_REDIRECTS = 20;
const MAX_TIMEOUT_MS = 600_000;
const DEFAULT_MAX_REDIRECTS = 10;
const DEFAULT_TIMEOUT_MS = 30_000;

/** Schema definition for the `curl` tool. */
export class CurlSchema implements SchemaProvider {
  public readonly schema: TSchema;

  private readonly builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();

  public constructor() {
    this.schema = this.builder.object(
      {
        ...this.contentProperties(),
        ...this.headerProperties(),
        ...this.limitProperties(),
        ...this.requestProperties(),
      },
      { additionalProperties: false },
    );
  }

  private contentProperties(): Record<string, TSchema> {
    return {
      body: this.builder.optional(this.builder.string({ description: 'Raw request body text.' })),
      checksum: this.builder.optional(this.builder.string({
        description: 'Expected checksum as `<md5|sha1|sha256|sha512>:<hex>`; bare hex means sha256.',
      })),
      failOnError: this.builder.optional(this.builder.boolean({
        description: 'Treat HTTP 4xx/5xx as an error. Default: true.',
      })),
      followRedirects: this.builder.optional(this.builder.boolean({
        description: 'Follow 3xx redirects. Default: true.',
      })),
    };
  }

  private headerProperties(): Record<string, TSchema> {
    return {
      headers: this.builder.optional(this.builder.record(
        '^(.*)$',
        this.builder.string(),
        { description: 'Request headers.' },
      )),
      json: this.builder.optional(this.builder.unknown({
        description: 'JSON request body; sets content-type: application/json.',
      })),
    };
  }

  private limitProperties(): Record<string, TSchema> {
    return {
      maxBytes: this.builder.optional(this.builder.integer({
        description: 'Maximum response body bytes. Default: unlimited.',
        minimum: ONE,
      })),
      maxRedirects: this.builder.optional(this.builder.integer({
        description: `Maximum redirects. Default: ${String(DEFAULT_MAX_REDIRECTS)}.`,
        maximum: MAX_REDIRECTS,
        minimum: ZERO,
      })),
      method: this.builder.optional(this.builder.union(
        [
          this.builder.literal('GET'),
          this.builder.literal('POST'),
          this.builder.literal('PUT'),
          this.builder.literal('PATCH'),
          this.builder.literal('DELETE'),
          this.builder.literal('HEAD'),
        ],
        { description: 'HTTP method. Default: GET.' },
      )),
    };
  }

  private requestProperties(): Record<string, TSchema> {
    return {
      output: this.builder.optional(this.builder.string({
        description: 'Download the response body here, streamed to a temp file then renamed.',
      })),
      timeoutMs: this.builder.optional(this.builder.integer({
        description: `Total request timeout. Default: ${String(DEFAULT_TIMEOUT_MS)}.`,
        maximum: MAX_TIMEOUT_MS,
        minimum: HUNDRED,
      })),
      url: this.builder.string({
        description: 'Absolute http:// or https:// URL.',
        minLength: ONE,
      }),
    };
  }
}
