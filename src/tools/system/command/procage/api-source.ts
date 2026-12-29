import type { ProcageModule } from './module.js';

/** Lazily supplies the procage module API. */
export interface ProcageApiSource {
  readonly load: () => Promise<ProcageModule>;
}
