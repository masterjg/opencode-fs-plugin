import type { BoundedJobResultBounderDependencies } from './bounded-job-result-bounder-dependencies.js';
import type { JobResultBounder } from './job-result-bounder.js';
import type { RenderedResult } from '../contracts/rendered-result.js';
import type { Ro } from '../support/readonly/ro.js';
import { TRUNCATION_MARKER } from './truncation-marker.js';
import { ZERO } from '../support/numbers/zero.js';

/** Bounds job results by byte length and marks truncated metadata. */
export class BoundedJobResultBounder implements JobResultBounder {
  private readonly dependencies: Ro<BoundedJobResultBounderDependencies>;

  public constructor(dependencies: Ro<BoundedJobResultBounderDependencies>) {
    this.dependencies = dependencies;
  }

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
    const limit: number = Math.max(ZERO, this.dependencies.maxResultBytes - markerBytes);
    const content: string = this.dependencies.truncator.truncate(result.content, limit);
    return { content: `${content}${TRUNCATION_MARKER}`, metadata };
  }
}
