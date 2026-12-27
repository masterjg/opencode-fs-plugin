import type * as tar from 'tar-stream';
import type { ArchivePlan } from '@/tools/shared/archive/archive-plan.js';

/** One planned tar extraction entry with payload and resolved target. */
export interface TarPlannedEntry extends ArchivePlan {
  readonly data: Buffer;
  readonly header: tar.Header;
  readonly name: string;
}
