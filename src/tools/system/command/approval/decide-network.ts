import type * as Procage from 'procage';
import type { Decider as NetworkDecider } from '../network/decider.js';
import type { DeciderFactory as NetworkDeciderFactory } from '../network/decider-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const ALLOW: boolean = true;

/** Decides proxied flows by asserting each host through a permission callback. */
export class DecideNetwork implements NetworkDeciderFactory {
  private readonly allow: boolean = ALLOW;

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
