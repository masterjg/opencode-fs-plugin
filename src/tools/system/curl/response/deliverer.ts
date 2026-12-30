import * as path from 'node:path';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { Checksum as CurlChecksum } from '@/tools/system/curl/checksum/checksum.js';
import type { CollectedBody as CurlCollectedBody } from '@/tools/system/curl/collected-body.js';
import type { DeliveryRequest as CurlDeliveryRequest } from '@/tools/system/curl/transfer/delivery-request.js';
import type { Downloaded as CurlDownloaded } from '@/tools/system/curl/transfer/downloaded.js';
import { FileDownloader as CurlFileDownloader } from '@/tools/system/curl/transfer/file-downloader.js';
import { PermissionFailure as CurlPermissionFailure } from '@/tools/system/curl/transfer/permission-failure.js';
import { BodyReader as CurlResponseBodyReader } from '@/tools/system/curl/response/body-reader.js';
import type { Metadata as CurlResponseMetadata } from '@/tools/system/curl/response/metadata.js';
import { ResultFormatter as CurlResultFormatter } from '@/tools/system/curl/result-formatter.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const CHECKSUM_PATTERN: RegExp = /^(?:(?<algorithm>md5|sha1|sha256|sha512):)?(?<digest>[0-9a-fA-F]+)$/u;

const MD5 = 'md5';

const SHA1 = 'sha1';

const SHA256 = 'sha256';

const SHA512 = 'sha512';

/**
 * Delivers a final response as buffered stdout or a downloaded file.
 */
export class Deliverer {
  private readonly bodyReader: CurlResponseBodyReader;

  private readonly downloader: CurlFileDownloader;

  private readonly formatter: CurlResultFormatter = new CurlResultFormatter();

  private readonly groups: NamedRegexGroups = new NamedRegexGroups();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Creates the deliverer instance.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    this.bodyReader = new CurlResponseBodyReader();
    this.downloader = new CurlFileDownloader(runtime);
  }

  /**
   * Handles the algorithm for operation.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private static algorithmFor(value: string): 'md5' | 'sha1' | 'sha256' | 'sha512' {
    if (value === MD5 || value === SHA1 || value === SHA256 || value === SHA512) {
      return value;
    }
    return SHA256;
  }

  /**
   * Handles the deliver operation.
   *
   * @param ctx The ctx input.
   * @param request The request input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the body result operation.
   *
   * @param request The request input.
   * @param metadata The metadata input.
   * @param checksum The checksum input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the checksum for operation.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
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
      algorithm: Deliverer.algorithmFor(this.groups.text(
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

  /**
   * Handles the file result operation.
   *
   * @param ctx The ctx input.
   * @param request The request input.
   * @param metadata The metadata input.
   * @param checksum The checksum input.
   * @param output The output input.
   * @returns The resulting value.
   */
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
