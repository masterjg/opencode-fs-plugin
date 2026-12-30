import type * as tar from 'tar-stream';
import type { Plan as ArchivePlan } from '@/core/archive/extraction/plan.js';

/**
 * One planned tar extraction entry with payload and resolved target.
 */
export interface PlannedEntry extends ArchivePlan {
  readonly data: Buffer;
  readonly header: tar.Header;
  readonly name: string;
}
