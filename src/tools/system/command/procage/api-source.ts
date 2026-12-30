import type { Module as ProcageModule } from '@/tools/system/command/procage/module.js';

/**
 * Lazily supplies the procage module API.
 */
export interface ApiSource {
  readonly load: () => Promise<ProcageModule>;
}
