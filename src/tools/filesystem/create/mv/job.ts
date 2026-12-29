import type { Source as MvSource } from './source.js';

/** One planned mv source and destination pair. */
export interface Job extends MvSource {
  readonly destination: string;
}
