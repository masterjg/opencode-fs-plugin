import type { Source as MvSource } from '@/tools/filesystem/create/mv/source.js';

/**
 * One planned mv source and destination pair.
 */
export interface Job extends MvSource {
  readonly destination: string;
}
