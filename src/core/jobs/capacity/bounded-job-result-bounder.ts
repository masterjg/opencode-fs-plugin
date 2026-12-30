import type { ByteSafeUtf8Truncator } from '@/core/jobs/waiting/byte-safe-utf8-truncator.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import type { Ro } from '@/core/readonly/ro.js';
import { TRUNCATION_MARKER } from '@/core/jobs/waiting/truncation-marker.js';

const MINIMUM_RESULT_BYTE_LIMIT: number = 0;

/**
 * Bounds job results by byte length and marks truncated metadata.
 */
export class BoundedJobResultBounder {
  private readonly dependencies: Ro<BoundedJobResultBounderDependencies>;

  /**
   * Creates the bounded job result bounder instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<BoundedJobResultBounderDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Handles the bound operation.
   *
   * @param result The result input.
   * @returns The resulting value.
   */
  public bound(result: Ro<RenderedResult>): RenderedResult {
    const bytes: number = Buffer.byteLength(result.content, 'utf8');
    if (bytes <= this.dependencies.maxResultBytes) {
      return {
        content: result.content,
        metadata: { ...result.metadata },
      };
    }
    const metadata: Record<string, unknown> = {
      ...result.metadata,
      originalBytes: bytes,
      truncated: true,
    };
    if (result.metadata.encoding === 'base64') {
      return { content: '', metadata };
    }
    const markerBytes: number = Buffer.byteLength(TRUNCATION_MARKER, 'utf8');
    const limit: number = Math.max(
      MINIMUM_RESULT_BYTE_LIMIT,
      this.dependencies.maxResultBytes - markerBytes,
    );
    const content: string = this.dependencies.truncator.truncate(result.content, limit);
    return { content: `${content}${TRUNCATION_MARKER}`, metadata };
  }
}

/**
 * Collaborators and limits required by the bounded job result bounder.
 */
interface BoundedJobResultBounderDependencies {
  readonly maxResultBytes: number;
  readonly truncator: Ro<ByteSafeUtf8Truncator>;
}
