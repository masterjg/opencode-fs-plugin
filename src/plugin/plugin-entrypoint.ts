import type { Disposable } from '@/core/contracts/disposable.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { SetupContext } from '@/plugin/setup-context.js';

/**
 * Entrypoint contract implemented by the plugin class.
 */
export interface PluginEntrypoint {
  readonly id: string;
  readonly setup: (context: Ro<SetupContext>) => Promise<Disposable>;
}
