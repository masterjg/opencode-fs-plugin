import type { Ro } from '@/core/support/readonly/ro.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';

const override = (
  sandbox: Ro<Sandbox>,
  overrides: Readonly<Record<string, unknown>>,
): Ro<Sandbox> => new Proxy(sandbox, {
  get(target, property): unknown {
    if (typeof property !== 'string' || !(property in overrides)) {
      return Reflect.get(target, property);
    }
    return overrides[property];
  },
});

/** Shared sandbox proxy helper for targeted fault injection. */
export const sandboxOverrideSupport = { override };
