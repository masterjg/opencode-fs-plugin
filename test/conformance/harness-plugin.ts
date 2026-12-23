import { functionOf } from '../values.js';
import { NO_VALUE } from '../../src/core/absent.js';
import plugin from '../../src/index.js';

/**
 * Starts the plugin with a fixture context without widening the context type.
 *
 * @param context - Fixture plugin context.
 * @returns The awaited setup result.
 */
export const setupPlugin = async function setupPlugin(context: unknown): Promise<unknown> {
  const started: unknown = Reflect.apply(
    plugin.setup,
    NO_VALUE,
    [context],
  );
  return await Promise.resolve(started);
};

/**
 * Runs the plugin cleanup returned by setup when it is callable.
 *
 * @param dispose - Setup result.
 */
export const disposePluginSetup = function disposePluginSetup(dispose: unknown): void {
  if (typeof dispose === 'function') {
    functionOf(dispose)();
  }
};
