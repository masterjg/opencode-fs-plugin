import type * as Procage from 'procage';
import type { Decider as NetworkDecider } from '@/tools/system/command/network/decider.js';
import type { DeciderFactory as NetworkDeciderFactory } from '@/tools/system/command/network/decider-factory.js';
import type { Ro } from '@/core/readonly/ro.js';

const ALLOW: boolean = true;

/**
 * Decides proxied flows by asserting each host through a permission callback.
 */
export class DecideNetwork implements NetworkDeciderFactory {
  private readonly allow: boolean = ALLOW;

  /**
   * Creates the configured value.
   *
   * @param assertNetwork The assert network input.
   * @returns The resulting value.
   */
  public create(assertNetwork: (resource: string) => Promise<void>): NetworkDecider {
    const allowed: boolean = this.allow;
    return async (flow: Ro<Procage.Flow>): Promise<boolean> => {
      try {
        await assertNetwork(flow.host);
        return allowed;
      } catch {
        return !allowed;
      }
    };
  }
}
