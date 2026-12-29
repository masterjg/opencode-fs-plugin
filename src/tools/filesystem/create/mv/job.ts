import type { MvSource } from './source.js';

/** One planned mv source and destination pair. */
export interface MvJob extends MvSource {
  readonly destination: string;
}
