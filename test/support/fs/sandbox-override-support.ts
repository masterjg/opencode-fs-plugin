import type { Ro } from '@/core/readonly/ro.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';

/**
 * Handles the override operation.
 *
 * @param sandbox The sandbox input.
 * @param overrides The overrides input.
 * @returns The resulting value.
 */
const override = (
  sandbox: Ro<Sandbox>,
  overrides: Readonly<Record<string, unknown>>,
): Ro<Sandbox> => new Proxy(sandbox, {
  /**
   * Gets the configured value.
   *
   * @param target The target input.
   * @param property The property input.
   * @returns The resulting value.
   */
  get(target, property): unknown {
    if (typeof property !== 'string' || !(property in overrides)) {
      return Reflect.get(target, property);
    }
    return overrides[property];
  },
});

/**
 * Shared sandbox proxy helper for targeted fault injection.
 */
export const sandboxOverrideSupport = { override };
