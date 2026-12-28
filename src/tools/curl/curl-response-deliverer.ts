import * as path from 'node:path';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CurlBodyReader } from './curl-body-reader.js';
import type { CurlChecksum } from './curl-checksum.js';
import type { CurlCollectedBody } from './curl-collected-body.js';
import type { CurlDeliverer } from './curl-deliverer.js';
import type { CurlDeliveryRequest } from './curl-delivery-request.js';
import type { CurlDownloaded } from './curl-downloaded.js';
import type { CurlDownloader } from './curl-downloader.js';
import { CurlFileDownloader } from './curl-file-downloader.js';
import { CurlPermissionFailure } from './curl-permission-failure.js';
import { CurlResponseBodyReader } from './curl-response-body-reader.js';
import type { CurlResponseMetadata } from './curl-response-metadata.js';
import { CurlResultFormatter } from './curl-result-formatter.js';
import type { CurlResultShaper } from './curl-result-shaper.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { RegexGroups } from '@/core/support/regex/regex-groups.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

const CHECKSUM_PATTERN: RegExp = /^(?:(?<algorithm>md5|sha1|sha256|sha512):)?(?<digest>[0-9a-fA-F]+)$/u;
const MD5 = 'md5';
const SHA1 = 'sha1';
const SHA256 = 'sha256';
const SHA512 = 'sha512';

/** Delivers a final response as buffered stdout or a downloaded file. */
export class CurlResponseDeliverer implements CurlDeliverer {
  private readonly bodyReader: Ro<CurlBodyReader>;

  private readonly downloader: Ro<CurlDownloader>;

  private readonly formatter: Ro<CurlResultShaper> = new CurlResultFormatter();

  private readonly groups: Ro<RegexGroups> = new NamedRegexGroups();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  public constructor(runtime: Ro<Runtime>) {
    this.bodyReader = new CurlResponseBodyReader();
    this.downloader = new CurlFileDownloader(runtime, this.bodyReader);
  }

  private static algorithmFor(value: string): 'md5' | 'sha1' | 'sha256' | 'sha512' {
    if (value === MD5 || value === SHA1 || value === SHA256 || value === SHA512) {
      return value;
    }
    return SHA256;
  }

  public async deliver(ctx: Ro<RunContext>, request: Ro<CurlDeliveryRequest>): Promise<ToolResult> {
    const output: string | undefined = request.input.output;
    const metadata: CurlResponseMetadata = this.formatter.response(
      request.response,
      request.finalUrl,
      request.method,
      output ?? null,
    );
    const checksum: CurlChecksum | undefined = this.checksumFor(request.input.checksum);
    if (typeof output === 'undefined') {
      return await this.bodyResult(
        request,
        metadata,
        checksum,
      );
    }
    return await this.fileResult(
      ctx,
      request,
      metadata,
      checksum,
      output,
    );
  }

  private async bodyResult(
    request: Ro<CurlDeliveryRequest>,
    metadata: Ro<CurlResponseMetadata>,
    checksum: Ro<CurlChecksum | undefined>,
  ): Promise<ToolResult> {
    const collected: CurlCollectedBody = await this.bodyReader.collect({
      checksum,
      errors: request.errors,
      maxBytes: request.input.maxBytes,
      response: request.response,
    });
    return this.results.binary(
      collected.body,
      this.formatter.metadata(
        metadata,
        collected,
        collected.body.length,
      ),
    );
  }

  private checksumFor(value: string | undefined): CurlChecksum | undefined {
    if (typeof value === 'undefined') {
      return NO_VALUE;
    }
    const match: RegExpExecArray | null = CHECKSUM_PATTERN.exec(value.trim());
    if (match === null) {
      throw new FsError(`Invalid checksum: "${value}" (use <algorithm>:<hex>).`, 'invalid');
    }
    const groups: Record<string, string> = this.groups.match(match);
    return {
      algorithm: CurlResponseDeliverer.algorithmFor(this.groups.text(
        groups,
        'algorithm',
        '',
      )),
      digest: this.groups.text(
        groups,
        'digest',
        '',
      ).toLowerCase(),
    };
  }

  private async fileResult(
    ctx: Ro<RunContext>,
    request: Ro<CurlDeliveryRequest>,
    metadata: Ro<CurlResponseMetadata>,
    checksum: Ro<CurlChecksum | undefined>,
    output: string,
  ): Promise<ToolResult> {
    const target: ResolvedTarget = await ctx.sandbox.resolveForCreate(output);
    try {
      await ctx.permissionFor('webfetch').assert([{ boundary: path.dirname(target.full), target }]);
    } catch (error: unknown) {
      throw new CurlPermissionFailure(error);
    }
    const downloaded: CurlDownloaded = await this.downloader.download({
      checksum,
      errors: request.errors,
      full: target.full,
      maxBytes: request.input.maxBytes,
      response: request.response,
    });
    return this.results.text(
      this.formatter.downloaded(output, downloaded.bytes),
      this.formatter.metadata(
        metadata,
        downloaded,
        downloaded.bytes,
      ),
    );
  }
}
